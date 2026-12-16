import { randomUUID } from 'node:crypto';
import {
  computeBalances,
  type Split,
  type SplitPart,
  type SplitType,
  settle,
  splitAmount,
} from '@oweafriend/core';
import { type Db, transaction } from './db';
import type {
  CreateExpenseBody,
  CreateGroupBody,
  CreatePaymentBody,
  Expense,
  GroupBalances,
  GroupDetail,
  GroupSummary,
  Member,
  Payment,
} from './types';

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

function cleanName(name: string, what: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) throw new ValidationError(`El nombre ${what} no puede estar vacío.`);
  return trimmed;
}

function checkDate(date: string | undefined): string {
  if (date === undefined) return today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    throw new ValidationError(`Fecha no válida: ${date}. Usa el formato AAAA-MM-DD.`);
  }
  return date;
}

interface ExpenseRow {
  id: string;
  description: string;
  amount_cents: number;
  paid_by: string;
  split_type: SplitType;
  split_parts: string;
  date: string;
  created_at: string;
}

interface PaymentRow {
  id: string;
  from_id: string;
  to_id: string;
  amount_cents: number;
  date: string;
  created_at: string;
}

function toExpense(row: ExpenseRow): Expense {
  const split: Split = { type: row.split_type, parts: JSON.parse(row.split_parts) as SplitPart[] };
  return {
    id: row.id,
    description: row.description,
    amountCents: row.amount_cents,
    paidBy: row.paid_by,
    split,
    shares: splitAmount(row.amount_cents, split),
    date: row.date,
    createdAt: row.created_at,
  };
}

function toPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    fromId: row.from_id,
    toId: row.to_id,
    amountCents: row.amount_cents,
    date: row.date,
    createdAt: row.created_at,
  };
}

export function createRepo(db: Db) {
  const memberIdsOf = (groupId: string): Set<string> =>
    new Set(
      (db.prepare('SELECT id FROM members WHERE group_id = ?').all(groupId) as { id: string }[]).map((r) => r.id),
    );

  const requireGroup = (groupId: string) => {
    const row = db.prepare('SELECT id FROM groups WHERE id = ?').get(groupId);
    if (!row) throw new NotFoundError(`No existe el grupo ${groupId}.`);
  };

  const requireMember = (members: Set<string>, id: string, role: string) => {
    if (!members.has(id)) throw new ValidationError(`${role} (${id}) no es miembro del grupo.`);
  };

  const repo = {
    listGroups(): GroupSummary[] {
      const rows = db
        .prepare(
          `SELECT g.id, g.name, g.created_at,
                  (SELECT COUNT(*) FROM members m WHERE m.group_id = g.id) AS member_count,
                  (SELECT COUNT(*) FROM expenses e WHERE e.group_id = g.id) AS expense_count,
                  (SELECT COALESCE(SUM(amount_cents), 0) FROM expenses e WHERE e.group_id = g.id) AS total
             FROM groups g
            ORDER BY g.created_at DESC, g.name`,
        )
        .all() as { id: string; name: string; created_at: string; member_count: number; expense_count: number; total: number }[];
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        createdAt: r.created_at,
        memberCount: r.member_count,
        expenseCount: r.expense_count,
        totalSpentCents: r.total,
      }));
    },

    createGroup(body: CreateGroupBody): GroupDetail {
      const name = cleanName(body.name, 'del grupo');
      const names = body.members.map((m) => cleanName(m, 'del miembro'));
      if (names.length === 0) throw new ValidationError('Un grupo necesita al menos un miembro.');
      const lower = names.map((n) => n.toLocaleLowerCase());
      if (new Set(lower).size !== lower.length) throw new ValidationError('Hay nombres de miembros repetidos.');

      const id = randomUUID();
      transaction(db, () => {
        db.prepare('INSERT INTO groups (id, name, created_at) VALUES (?, ?, ?)').run(id, name, now());
        const insert = db.prepare('INSERT INTO members (id, group_id, name, created_at) VALUES (?, ?, ?, ?)');
        for (const n of names) insert.run(randomUUID(), id, n, now());
      });
      return repo.getGroup(id);
    },

    getGroup(groupId: string): GroupDetail {
      const group = db.prepare('SELECT id, name, created_at FROM groups WHERE id = ?').get(groupId) as
        | { id: string; name: string; created_at: string }
        | undefined;
      if (!group) throw new NotFoundError(`No existe el grupo ${groupId}.`);

      const members = db
        .prepare('SELECT id, name FROM members WHERE group_id = ? ORDER BY created_at, rowid')
        .all(groupId) as unknown as Member[];
      const expenses = (
        db
          .prepare('SELECT * FROM expenses WHERE group_id = ? ORDER BY date DESC, created_at DESC, rowid DESC')
          .all(groupId) as unknown as ExpenseRow[]
      ).map(toExpense);
      const payments = (
        db
          .prepare('SELECT * FROM payments WHERE group_id = ? ORDER BY date DESC, created_at DESC, rowid DESC')
          .all(groupId) as unknown as PaymentRow[]
      ).map(toPayment);

      return { id: group.id, name: group.name, createdAt: group.created_at, members, expenses, payments };
    },

    deleteGroup(groupId: string): void {
      requireGroup(groupId);
      transaction(db, () => {
        db.prepare('DELETE FROM payments WHERE group_id = ?').run(groupId);
        db.prepare('DELETE FROM expenses WHERE group_id = ?').run(groupId);
        db.prepare('DELETE FROM members WHERE group_id = ?').run(groupId);
        db.prepare('DELETE FROM groups WHERE id = ?').run(groupId);
      });
    },

    addMember(groupId: string, rawName: string): Member {
      requireGroup(groupId);
      const name = cleanName(rawName, 'del miembro');
      const clash = db
        .prepare('SELECT 1 FROM members WHERE group_id = ? AND lower(name) = lower(?)')
        .get(groupId, name);
      if (clash) throw new ValidationError(`Ya hay alguien llamado ${name} en el grupo.`);
      const id = randomUUID();
      db.prepare('INSERT INTO members (id, group_id, name, created_at) VALUES (?, ?, ?, ?)').run(id, groupId, name, now());
      return { id, name };
    },

    addExpense(groupId: string, body: CreateExpenseBody): Expense {
      requireGroup(groupId);
      const members = memberIdsOf(groupId);
      const description = cleanName(body.description, 'del gasto');
      requireMember(members, body.paidBy, 'Quien paga');
      for (const p of body.split.parts) requireMember(members, p.memberId, 'Un participante');
      const date = checkDate(body.date);

      // Valida el reparto con el core antes de guardar (lanza SplitError si no cuadra).
      splitAmount(body.amountCents, body.split);
      const parts: SplitPart[] = body.split.parts.map((p) =>
        body.split.type === 'equal' ? { memberId: p.memberId } : { memberId: p.memberId, value: p.value },
      );

      const id = randomUUID();
      db.prepare(
        `INSERT INTO expenses (id, group_id, description, amount_cents, paid_by, split_type, split_parts, date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, groupId, description, body.amountCents, body.paidBy, body.split.type, JSON.stringify(parts), date, now());

      return toExpense(db.prepare('SELECT * FROM expenses WHERE id = ?').get(id) as unknown as ExpenseRow);
    },

    deleteExpense(groupId: string, expenseId: string): void {
      const r = db.prepare('DELETE FROM expenses WHERE id = ? AND group_id = ?').run(expenseId, groupId);
      if (r.changes === 0) throw new NotFoundError(`No existe el gasto ${expenseId} en este grupo.`);
    },

    addPayment(groupId: string, body: CreatePaymentBody): Payment {
      requireGroup(groupId);
      const members = memberIdsOf(groupId);
      requireMember(members, body.fromId, 'Quien paga');
      requireMember(members, body.toId, 'Quien recibe');
      if (body.fromId === body.toId) throw new ValidationError('Un pago no puede ir de una persona a sí misma.');
      if (!Number.isSafeInteger(body.amountCents) || body.amountCents <= 0) {
        throw new ValidationError('El importe del pago debe ser un número de céntimos mayor que 0.');
      }
      const date = checkDate(body.date);

      const id = randomUUID();
      db.prepare(
        `INSERT INTO payments (id, group_id, from_id, to_id, amount_cents, date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, groupId, body.fromId, body.toId, body.amountCents, date, now());
      return toPayment(db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as unknown as PaymentRow);
    },

    deletePayment(groupId: string, paymentId: string): void {
      const r = db.prepare('DELETE FROM payments WHERE id = ? AND group_id = ?').run(paymentId, groupId);
      if (r.changes === 0) throw new NotFoundError(`No existe el pago ${paymentId} en este grupo.`);
    },

    getBalances(groupId: string): GroupBalances {
      const group = repo.getGroup(groupId);
      const balances = computeBalances(
        group.members.map((m) => m.id),
        group.expenses,
        group.payments,
      );
      return {
        totalSpentCents: group.expenses.reduce((s, e) => s + e.amountCents, 0),
        balances,
        settlements: settle(balances),
      };
    },
  };
  return repo;
}

export type Repo = ReturnType<typeof createRepo>;
