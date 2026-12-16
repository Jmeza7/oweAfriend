import { assertPositiveCents, type Cents } from './money';
import { type MemberId, type Split, splitAmount } from './split';

export interface ExpenseInput {
  paidBy: MemberId;
  amountCents: Cents;
  split: Split;
}

/** Un pago para saldar deudas: `fromId` le da `amountCents` a `toId`. */
export interface PaymentInput {
  fromId: MemberId;
  toId: MemberId;
  amountCents: Cents;
}

export interface MemberBalance {
  memberId: MemberId;
  /** Lo que ha adelantado pagando gastos del grupo. */
  paidCents: Cents;
  /** Lo que le corresponde de los gastos (su consumo). */
  shareCents: Cents;
  /** Pagos de liquidación que ha hecho a otras personas. */
  sentCents: Cents;
  /** Pagos de liquidación que ha recibido. */
  receivedCents: Cents;
  /**
   * Saldo neto. Positivo: el grupo le debe dinero. Negativo: debe dinero.
   * = pagado − cuota + enviado − recibido. La suma de todos es siempre 0.
   */
  balanceCents: Cents;
}

export class BalanceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BalanceError';
  }
}

export function computeBalances(
  memberIds: readonly MemberId[],
  expenses: readonly ExpenseInput[],
  payments: readonly PaymentInput[] = [],
): MemberBalance[] {
  const byId = new Map<MemberId, MemberBalance>();
  for (const memberId of memberIds) {
    if (byId.has(memberId)) throw new BalanceError(`Miembro duplicado: ${memberId}.`);
    byId.set(memberId, {
      memberId,
      paidCents: 0,
      shareCents: 0,
      sentCents: 0,
      receivedCents: 0,
      balanceCents: 0,
    });
  }
  const get = (id: MemberId): MemberBalance => {
    const b = byId.get(id);
    if (!b) throw new BalanceError(`${id} no pertenece al grupo.`);
    return b;
  };

  for (const e of expenses) {
    get(e.paidBy).paidCents += e.amountCents;
    for (const share of splitAmount(e.amountCents, e.split)) {
      get(share.memberId).shareCents += share.amountCents;
    }
  }

  for (const p of payments) {
    assertPositiveCents(p.amountCents, 'importe del pago');
    if (p.fromId === p.toId) throw new BalanceError('Un pago no puede ir de una persona a sí misma.');
    get(p.fromId).sentCents += p.amountCents;
    get(p.toId).receivedCents += p.amountCents;
  }

  const result = [...byId.values()];
  for (const b of result) {
    b.balanceCents = b.paidCents - b.shareCents + b.sentCents - b.receivedCents;
  }
  return result;
}
