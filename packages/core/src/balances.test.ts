import { describe, expect, it } from 'vitest';
import { computeBalances, type ExpenseInput } from './balances';
import { settle } from './settle';

const members = ['ana', 'luis', 'eva'];
const equal = (ids: string[]) => ({ type: 'equal' as const, parts: ids.map((memberId) => ({ memberId })) });

const net = (balances: ReturnType<typeof computeBalances>) =>
  Object.fromEntries(balances.map((b) => [b.memberId, b.balanceCents]));

describe('computeBalances', () => {
  it('sin gastos todos están a 0', () => {
    expect(net(computeBalances(members, []))).toEqual({ ana: 0, luis: 0, eva: 0 });
  });

  it('quien paga queda a favor y el resto en contra', () => {
    const balances = computeBalances(members, [{ paidBy: 'ana', amountCents: 3000, split: equal(members) }]);
    expect(net(balances)).toEqual({ ana: 2000, luis: -1000, eva: -1000 });
    expect(balances[0]).toMatchObject({ paidCents: 3000, shareCents: 1000 });
  });

  it('el saldo total siempre cuadra a 0, incluso con céntimos sueltos', () => {
    const expenses: ExpenseInput[] = [
      { paidBy: 'ana', amountCents: 1000, split: equal(members) },
      { paidBy: 'luis', amountCents: 2001, split: equal(['luis', 'eva']) },
      {
        paidBy: 'eva',
        amountCents: 777,
        split: { type: 'percent', parts: [{ memberId: 'ana', value: 33.3333 }, { memberId: 'luis', value: 66.6667 }] },
      },
    ];
    const balances = computeBalances(members, expenses);
    expect(balances.reduce((s, b) => s + b.balanceCents, 0)).toBe(0);
  });

  it('los pagos de liquidación mueven el saldo', () => {
    const balances = computeBalances(
      members,
      [{ paidBy: 'ana', amountCents: 3000, split: equal(members) }],
      [{ fromId: 'luis', toId: 'ana', amountCents: 1000 }],
    );
    expect(net(balances)).toEqual({ ana: 1000, luis: 0, eva: -1000 });
    expect(balances[1]).toMatchObject({ sentCents: 1000, receivedCents: 0 });
  });

  it('rechaza miembros desconocidos o pagos a uno mismo', () => {
    expect(() => computeBalances(members, [{ paidBy: 'zoe', amountCents: 100, split: equal(['ana']) }])).toThrow(
      /no pertenece/,
    );
    expect(() => computeBalances(members, [], [{ fromId: 'ana', toId: 'ana', amountCents: 100 }])).toThrow(
      /sí misma/,
    );
    expect(() => computeBalances(members, [], [{ fromId: 'ana', toId: 'luis', amountCents: 0 }])).toThrow();
  });
});

describe('settle', () => {
  it('no propone pagos si todo está saldado', () => {
    expect(settle([{ memberId: 'a', balanceCents: 0 }])).toEqual([]);
  });

  it('caso simple: una persona pagó por todos', () => {
    expect(
      settle([
        { memberId: 'ana', balanceCents: 2000 },
        { memberId: 'luis', balanceCents: -1000 },
        { memberId: 'eva', balanceCents: -1000 },
      ]),
    ).toEqual([
      { fromId: 'luis', toId: 'ana', amountCents: 1000 },
      { fromId: 'eva', toId: 'ana', amountCents: 1000 },
    ]);
  });

  it('empareja al mayor deudor con el mayor acreedor', () => {
    const transfers = settle([
      { memberId: 'a', balanceCents: 5000 },
      { memberId: 'b', balanceCents: 1000 },
      { memberId: 'c', balanceCents: -4000 },
      { memberId: 'd', balanceCents: -2000 },
    ]);
    expect(transfers).toEqual([
      { fromId: 'c', toId: 'a', amountCents: 4000 },
      { fromId: 'd', toId: 'a', amountCents: 1000 },
      { fromId: 'd', toId: 'b', amountCents: 1000 },
    ]);
  });

  it('rechaza balances que no suman 0', () => {
    expect(() => settle([{ memberId: 'a', balanceCents: 1 }])).toThrow(/no cuadran/);
  });

  it('tras aplicar las transferencias todos quedan a 0 y hay como mucho n−1 pagos', () => {
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let round = 0; round < 500; round++) {
      const n = 2 + rand(8);
      const ids = Array.from({ length: n }, (_, i) => `m${i}`);
      const expenses: ExpenseInput[] = Array.from({ length: 1 + rand(10) }, () => ({
        paidBy: ids[rand(n)]!,
        amountCents: 1 + rand(100_000),
        split: equal(ids.filter(() => rand(3) > 0).concat(ids[0]!).filter((v, i, a) => a.indexOf(v) === i)),
      }));
      const balances = computeBalances(ids, expenses);
      const transfers = settle(balances);
      expect(transfers.length).toBeLessThanOrEqual(n - 1);

      const after = computeBalances(ids, expenses, transfers);
      expect(after.every((b) => b.balanceCents === 0)).toBe(true);
    }
  });
});
