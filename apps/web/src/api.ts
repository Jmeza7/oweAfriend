import type {
  ApiError,
  CreateExpenseBody,
  CreateGroupBody,
  CreatePaymentBody,
  Expense,
  GroupBalances,
  GroupDetail,
  GroupSummary,
  Member,
  Payment,
} from '@oweafriend/server/types';

export type { Expense, GroupBalances, GroupDetail, GroupSummary, Member, Payment };

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `Error ${res.status}`;
    try {
      message = ((await res.json()) as ApiError).message ?? message;
    } catch {
      /* respuesta sin JSON */
    }
    throw new Error(message);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  listGroups: () => request<GroupSummary[]>('GET', '/api/groups'),
  createGroup: (body: CreateGroupBody) => request<GroupDetail>('POST', '/api/groups', body),
  getGroup: (id: string) => request<GroupDetail>('GET', `/api/groups/${id}`),
  deleteGroup: (id: string) => request<void>('DELETE', `/api/groups/${id}`),
  addMember: (groupId: string, name: string) => request<Member>('POST', `/api/groups/${groupId}/members`, { name }),
  addExpense: (groupId: string, body: CreateExpenseBody) =>
    request<Expense>('POST', `/api/groups/${groupId}/expenses`, body),
  deleteExpense: (groupId: string, id: string) => request<void>('DELETE', `/api/groups/${groupId}/expenses/${id}`),
  addPayment: (groupId: string, body: CreatePaymentBody) =>
    request<Payment>('POST', `/api/groups/${groupId}/payments`, body),
  deletePayment: (groupId: string, id: string) => request<void>('DELETE', `/api/groups/${groupId}/payments/${id}`),
  getBalances: (groupId: string) => request<GroupBalances>('GET', `/api/groups/${groupId}/balances`),
};
