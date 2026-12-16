/**
 * Tipos de la API REST. El frontend los importa (solo tipos) para no
 * duplicarlos: `import type { GroupDetail } from '@oweafriend/server/types'`.
 */
import type { MemberBalance, Share, Split, Transfer } from '@oweafriend/core';

export interface GroupSummary {
  id: string;
  name: string;
  createdAt: string;
  memberCount: number;
  expenseCount: number;
  totalSpentCents: number;
}

export interface Member {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  description: string;
  amountCents: number;
  paidBy: string;
  split: Split;
  /** Cuotas calculadas a partir de `split`; siempre suman `amountCents`. */
  shares: Share[];
  /** Fecha del gasto, formato YYYY-MM-DD. */
  date: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  fromId: string;
  toId: string;
  amountCents: number;
  date: string;
  createdAt: string;
}

export interface GroupDetail {
  id: string;
  name: string;
  createdAt: string;
  members: Member[];
  expenses: Expense[];
  payments: Payment[];
}

export interface GroupBalances {
  totalSpentCents: number;
  balances: MemberBalance[];
  /** Propuesta de liquidación: pagos para dejar a todo el mundo a 0. */
  settlements: Transfer[];
}

export interface CreateGroupBody {
  name: string;
  members: string[];
}

export interface CreateExpenseBody {
  description: string;
  amountCents: number;
  paidBy: string;
  split: Split;
  date?: string;
}

export interface CreatePaymentBody {
  fromId: string;
  toId: string;
  amountCents: number;
  date?: string;
}

export interface ApiError {
  error: string;
  message: string;
}
