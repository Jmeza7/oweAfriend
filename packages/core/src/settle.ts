import type { Cents } from './money';
import type { MemberId } from './split';

export interface Transfer {
  fromId: MemberId;
  toId: MemberId;
  amountCents: Cents;
}

export class SettleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettleError';
  }
}

interface Entry {
  memberId: MemberId;
  amount: Cents;
  order: number;
}

const byAmountDesc = (a: Entry, b: Entry) => b.amount - a.amount || a.order - b.order;

/**
 * Propone cómo saldar las deudas con pocos pagos (algoritmo voraz):
 * en cada paso, quien más debe le paga a quien más tiene que recibir
 * la cantidad máxima posible. Termina en como mucho n − 1 pagos.
 *
 * No siempre da el mínimo absoluto (eso es NP-difícil), pero es simple,
 * determinista y en la práctica se acerca mucho.
 */
export function settle(balances: readonly { memberId: MemberId; balanceCents: Cents }[]): Transfer[] {
  const total = balances.reduce((sum, b) => sum + b.balanceCents, 0);
  if (total !== 0) {
    throw new SettleError(`Los balances no cuadran: suman ${total} céntimos en lugar de 0.`);
  }

  const creditors: Entry[] = [];
  const debtors: Entry[] = [];
  balances.forEach((b, order) => {
    if (b.balanceCents > 0) creditors.push({ memberId: b.memberId, amount: b.balanceCents, order });
    if (b.balanceCents < 0) debtors.push({ memberId: b.memberId, amount: -b.balanceCents, order });
  });

  const transfers: Transfer[] = [];
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byAmountDesc);
    debtors.sort(byAmountDesc);
    const creditor = creditors[0]!;
    const debtor = debtors[0]!;
    const amount = Math.min(creditor.amount, debtor.amount);

    transfers.push({ fromId: debtor.memberId, toId: creditor.memberId, amountCents: amount });
    creditor.amount -= amount;
    debtor.amount -= amount;
    if (creditor.amount === 0) creditors.shift();
    if (debtor.amount === 0) debtors.shift();
  }
  return transfers;
}
