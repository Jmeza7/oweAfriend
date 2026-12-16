import { describe, expect, it } from 'vitest';
import { allocate } from './allocate';
import { type Share, type Split, SplitError, splitAmount } from './split';

const sum = (shares: Share[]) => shares.reduce((a, s) => a + s.amountCents, 0);
const amounts = (shares: Share[]) => shares.map((s) => s.amountCents);

describe('allocate (resto mayor)', () => {
  it('reparte exacto cuando es divisible', () => {
    expect(allocate(900, [1n, 1n, 1n])).toEqual([300, 300, 300]);
  });

  it('asigna los céntimos sobrantes por orden en caso de empate', () => {
    expect(allocate(1000, [1n, 1n, 1n])).toEqual([334, 333, 333]);
    expect(allocate(1001, [1n, 1n, 1n])).toEqual([334, 334, 333]);
  });

  it('da el céntimo sobrante a quien tiene mayor resto', () => {
    // 100 × 1/6 = 16.67, 100 × 5/6 = 83.33 → el resto mayor es el primero
    expect(allocate(100, [1n, 5n])).toEqual([17, 83]);
  });

  it('admite pesos 0', () => {
    expect(allocate(100, [0n, 1n, 1n])).toEqual([0, 50, 50]);
  });

  it('rechaza entradas inválidas', () => {
    expect(() => allocate(100, [])).toThrow();
    expect(() => allocate(100, [0n, 0n])).toThrow();
    expect(() => allocate(-1, [1n])).toThrow();
    expect(() => allocate(1.5, [1n])).toThrow();
  });

  it('siempre suma el total (propiedad, 2000 casos aleatorios)', () => {
    let seed = 42;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let i = 0; i < 2000; i++) {
      const total = rand(1_000_000);
      const weights: bigint[] = Array.from({ length: 1 + rand(9) }, () => BigInt(rand(1000)));
      if (!weights.some((w) => w > 0n)) weights[0] = 1n;
      const result = allocate(total, weights);
      expect(result.reduce((a, b) => a + b, 0)).toBe(total);
      expect(result.every((r) => r >= 0 && Number.isInteger(r))).toBe(true);
    }
  });
});

describe('splitAmount', () => {
  describe('a partes iguales', () => {
    const split: Split = { type: 'equal', parts: [{ memberId: 'ana' }, { memberId: 'luis' }, { memberId: 'eva' }] };

    it('reparte 10 € entre 3 cuadrando a céntimos', () => {
      const shares = splitAmount(1000, split);
      expect(shares).toEqual([
        { memberId: 'ana', amountCents: 334 },
        { memberId: 'luis', amountCents: 333 },
        { memberId: 'eva', amountCents: 333 },
      ]);
      expect(sum(shares)).toBe(1000);
    });

    it('ignora `value` en reparto igual', () => {
      const shares = splitAmount(600, {
        type: 'equal',
        parts: [{ memberId: 'a', value: 99 }, { memberId: 'b' }],
      });
      expect(amounts(shares)).toEqual([300, 300]);
    });
  });

  describe('importes exactos', () => {
    it('acepta importes que suman el total', () => {
      const shares = splitAmount(5000, {
        type: 'exact',
        parts: [
          { memberId: 'ana', value: 1250 },
          { memberId: 'luis', value: 3750 },
          { memberId: 'eva', value: 0 },
        ],
      });
      expect(amounts(shares)).toEqual([1250, 3750, 0]);
    });

    it('rechaza si no suman el total', () => {
      expect(() =>
        splitAmount(5000, {
          type: 'exact',
          parts: [
            { memberId: 'ana', value: 1000 },
            { memberId: 'luis', value: 3000 },
          ],
        }),
      ).toThrow(/faltan/);
    });

    it('rechaza importes con decimales o negativos', () => {
      expect(() =>
        splitAmount(100, { type: 'exact', parts: [{ memberId: 'a', value: 50.5 }, { memberId: 'b', value: 49.5 }] }),
      ).toThrow(SplitError);
      expect(() =>
        splitAmount(100, { type: 'exact', parts: [{ memberId: 'a', value: 150 }, { memberId: 'b', value: -50 }] }),
      ).toThrow(SplitError);
    });

    it('exige un importe por persona', () => {
      expect(() => splitAmount(100, { type: 'exact', parts: [{ memberId: 'a' }] })).toThrow(/Falta/);
    });
  });

  describe('porcentajes', () => {
    it('reparte según porcentajes', () => {
      const shares = splitAmount(20000, {
        type: 'percent',
        parts: [
          { memberId: 'ana', value: 50 },
          { memberId: 'luis', value: 30 },
          { memberId: 'eva', value: 20 },
        ],
      });
      expect(amounts(shares)).toEqual([10000, 6000, 4000]);
    });

    it('admite porcentajes con decimales y cuadra a céntimos', () => {
      const shares = splitAmount(100, {
        type: 'percent',
        parts: [
          { memberId: 'a', value: 33.33 },
          { memberId: 'b', value: 33.33 },
          { memberId: 'c', value: 33.34 },
        ],
      });
      expect(sum(shares)).toBe(100);
      expect(amounts(shares)).toEqual([33, 33, 34]);
    });

    it('rechaza si no suman 100', () => {
      expect(() =>
        splitAmount(100, {
          type: 'percent',
          parts: [
            { memberId: 'a', value: 50 },
            { memberId: 'b', value: 40 },
          ],
        }),
      ).toThrow(/100 %/);
    });

    it('rechaza porcentajes negativos', () => {
      expect(() =>
        splitAmount(100, {
          type: 'percent',
          parts: [
            { memberId: 'a', value: 120 },
            { memberId: 'b', value: -20 },
          ],
        }),
      ).toThrow(SplitError);
    });
  });

  describe('participaciones', () => {
    it('reparte proporcionalmente a las participaciones', () => {
      // Cena: Ana y Luis vienen con pareja (2), Eva sola (1) → 5 partes de 12 €
      const shares = splitAmount(6000, {
        type: 'shares',
        parts: [
          { memberId: 'ana', value: 2 },
          { memberId: 'luis', value: 2 },
          { memberId: 'eva', value: 1 },
        ],
      });
      expect(amounts(shares)).toEqual([2400, 2400, 1200]);
    });

    it('admite participaciones decimales y 0', () => {
      const shares = splitAmount(1000, {
        type: 'shares',
        parts: [
          { memberId: 'a', value: 1.5 },
          { memberId: 'b', value: 1 },
          { memberId: 'c', value: 0 },
        ],
      });
      expect(amounts(shares)).toEqual([600, 400, 0]);
    });

    it('rechaza si todas son 0', () => {
      expect(() =>
        splitAmount(1000, { type: 'shares', parts: [{ memberId: 'a', value: 0 }] }),
      ).toThrow(/participaciones/);
    });
  });

  describe('validaciones comunes', () => {
    it('rechaza importes no positivos o con decimales', () => {
      const split: Split = { type: 'equal', parts: [{ memberId: 'a' }] };
      expect(() => splitAmount(0, split)).toThrow();
      expect(() => splitAmount(-100, split)).toThrow();
      expect(() => splitAmount(10.5, split)).toThrow();
    });

    it('rechaza repartos sin participantes o con duplicados', () => {
      expect(() => splitAmount(100, { type: 'equal', parts: [] })).toThrow(SplitError);
      expect(() =>
        splitAmount(100, { type: 'equal', parts: [{ memberId: 'a' }, { memberId: 'a' }] }),
      ).toThrow(/dos veces/);
    });

    it('rechaza tipos desconocidos', () => {
      expect(() => splitAmount(100, { type: 'magic' as never, parts: [{ memberId: 'a' }] })).toThrow(
        /desconocido/,
      );
    });
  });
});
