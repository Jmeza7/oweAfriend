import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { seed } from './seed';
import type { Expense, GroupBalances, GroupDetail, GroupSummary, Payment } from './types';

let app: FastifyInstance;

beforeEach(() => {
  ({ app } = buildApp({ dbPath: ':memory:' }));
});

afterEach(async () => {
  await app.close();
});

async function createGroup(name = 'Cena', members = ['Ana', 'Luis', 'Eva']): Promise<GroupDetail> {
  const res = await app.inject({ method: 'POST', url: '/api/groups', payload: { name, members } });
  expect(res.statusCode).toBe(201);
  return res.json<GroupDetail>();
}

describe('grupos y miembros', () => {
  it('crea un grupo con miembros y lo lista', async () => {
    const group = await createGroup();
    expect(group.members.map((m) => m.name)).toEqual(['Ana', 'Luis', 'Eva']);

    const list = (await app.inject('/api/groups')).json<GroupSummary[]>();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Cena', memberCount: 3, totalSpentCents: 0 });
  });

  it('rechaza grupos sin miembros o con nombres repetidos', async () => {
    const empty = await app.inject({ method: 'POST', url: '/api/groups', payload: { name: 'X', members: [] } });
    expect(empty.statusCode).toBe(400);
    const dup = await app.inject({ method: 'POST', url: '/api/groups', payload: { name: 'X', members: ['Ana', 'ana'] } });
    expect(dup.statusCode).toBe(400);
    expect(dup.json().message).toMatch(/repetidos/);
  });

  it('añade miembros y evita duplicados', async () => {
    const group = await createGroup();
    const ok = await app.inject({ method: 'POST', url: `/api/groups/${group.id}/members`, payload: { name: 'Zoe' } });
    expect(ok.statusCode).toBe(201);
    const dup = await app.inject({ method: 'POST', url: `/api/groups/${group.id}/members`, payload: { name: 'zoe' } });
    expect(dup.statusCode).toBe(400);
  });

  it('devuelve 404 para grupos inexistentes', async () => {
    expect((await app.inject('/api/groups/nope')).statusCode).toBe(404);
    expect((await app.inject('/api/groups/nope/balances')).statusCode).toBe(404);
  });

  it('borra un grupo con todo su contenido', async () => {
    const group = await createGroup();
    const [ana, luis] = group.members;
    await app.inject({
      method: 'POST',
      url: `/api/groups/${group.id}/expenses`,
      payload: { description: 'X', amountCents: 100, paidBy: ana!.id, split: { type: 'equal', parts: [{ memberId: luis!.id }] } },
    });
    expect((await app.inject({ method: 'DELETE', url: `/api/groups/${group.id}` })).statusCode).toBe(204);
    expect((await app.inject('/api/groups')).json()).toEqual([]);
  });
});

describe('gastos, pagos y balances', () => {
  it('flujo completo: gasto → balances → liquidación → pago → todo a 0', async () => {
    const group = await createGroup();
    const [ana, luis, eva] = group.members.map((m) => m.id) as [string, string, string];

    const expenseRes = await app.inject({
      method: 'POST',
      url: `/api/groups/${group.id}/expenses`,
      payload: {
        description: 'Cena',
        amountCents: 1000,
        paidBy: ana,
        date: '2026-12-01',
        split: { type: 'equal', parts: [{ memberId: ana }, { memberId: luis }, { memberId: eva }] },
      },
    });
    expect(expenseRes.statusCode).toBe(201);
    const expense = expenseRes.json<Expense>();
    expect(expense.shares.map((s) => s.amountCents)).toEqual([334, 333, 333]);

    let balances = (await app.inject(`/api/groups/${group.id}/balances`)).json<GroupBalances>();
    expect(balances.totalSpentCents).toBe(1000);
    expect(balances.balances.map((b) => b.balanceCents)).toEqual([666, -333, -333]);
    expect(balances.settlements).toEqual([
      { fromId: luis, toId: ana, amountCents: 333 },
      { fromId: eva, toId: ana, amountCents: 333 },
    ]);

    for (const s of balances.settlements) {
      const res = await app.inject({ method: 'POST', url: `/api/groups/${group.id}/payments`, payload: s });
      expect(res.statusCode).toBe(201);
    }

    balances = (await app.inject(`/api/groups/${group.id}/balances`)).json<GroupBalances>();
    expect(balances.balances.every((b) => b.balanceCents === 0)).toBe(true);
    expect(balances.settlements).toEqual([]);
  });

  it('valida el reparto con el core (porcentajes que no suman 100)', async () => {
    const group = await createGroup();
    const [ana, luis] = group.members.map((m) => m.id) as [string, string];
    const res = await app.inject({
      method: 'POST',
      url: `/api/groups/${group.id}/expenses`,
      payload: {
        description: 'Taxi',
        amountCents: 2000,
        paidBy: ana,
        split: { type: 'percent', parts: [{ memberId: ana, value: 50 }, { memberId: luis, value: 30 }] },
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/100 %/);
  });

  it('rechaza importes con decimales y miembros de otro grupo', async () => {
    const g1 = await createGroup('A');
    const g2 = await createGroup('B', ['Zoe']);
    const ana = g1.members[0]!.id;
    const zoe = g2.members[0]!.id;

    const decimals = await app.inject({
      method: 'POST',
      url: `/api/groups/${g1.id}/expenses`,
      payload: { description: 'X', amountCents: 10.5, paidBy: ana, split: { type: 'equal', parts: [{ memberId: ana }] } },
    });
    expect(decimals.statusCode).toBe(400);

    const foreign = await app.inject({
      method: 'POST',
      url: `/api/groups/${g1.id}/expenses`,
      payload: { description: 'X', amountCents: 100, paidBy: zoe, split: { type: 'equal', parts: [{ memberId: ana }] } },
    });
    expect(foreign.statusCode).toBe(400);
    expect(foreign.json().message).toMatch(/no es miembro/);
  });

  it('rechaza pagos a uno mismo y borra gastos y pagos', async () => {
    const group = await createGroup();
    const [ana, luis] = group.members.map((m) => m.id) as [string, string];

    const self = await app.inject({
      method: 'POST',
      url: `/api/groups/${group.id}/payments`,
      payload: { fromId: ana, toId: ana, amountCents: 100 },
    });
    expect(self.statusCode).toBe(400);

    const payment = (
      await app.inject({
        method: 'POST',
        url: `/api/groups/${group.id}/payments`,
        payload: { fromId: ana, toId: luis, amountCents: 2000 },
      })
    ).json<Payment>();
    const del = await app.inject({ method: 'DELETE', url: `/api/groups/${group.id}/payments/${payment.id}` });
    expect(del.statusCode).toBe(204);
    const again = await app.inject({ method: 'DELETE', url: `/api/groups/${group.id}/payments/${payment.id}` });
    expect(again.statusCode).toBe(404);
  });
});

describe('datos de ejemplo', () => {
  it('el seed crea 3 grupos y todos cuadran a 0', async () => {
    const { app: seeded, repo } = buildApp({ dbPath: ':memory:' });
    seed(repo);
    const groups = repo.listGroups();
    expect(groups).toHaveLength(3);
    for (const g of groups) {
      const { balances, settlements } = repo.getBalances(g.id);
      expect(balances.reduce((s, b) => s + b.balanceCents, 0)).toBe(0);
      expect(settlements.length).toBeLessThan(balances.length);
    }
    const types = new Set(groups.flatMap((g) => repo.getGroup(g.id).expenses.map((e) => e.split.type)));
    expect([...types].sort()).toEqual(['equal', 'exact', 'percent', 'shares']);
    await seeded.close();
  });
});
