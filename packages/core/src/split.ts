import { allocate, toScaledWeight } from './allocate';
import { assertPositiveCents, type Cents, formatCents, isCents } from './money';

export type MemberId = string;

export type SplitType = 'equal' | 'exact' | 'percent' | 'shares';

export const SPLIT_TYPES: readonly SplitType[] = ['equal', 'exact', 'percent', 'shares'];

export const SPLIT_LABELS: Record<SplitType, string> = {
  equal: 'A partes iguales',
  exact: 'Importes exactos',
  percent: 'Porcentajes',
  shares: 'Participaciones',
};

/**
 * Una parte del reparto. El significado de `value` depende del tipo:
 * - equal:   se ignora (cada participante pesa lo mismo).
 * - exact:   céntimos que le tocan a esa persona.
 * - percent: porcentaje (0–100, admite decimales).
 * - shares:  participaciones (p. ej. 2 para quien cuenta doble).
 */
export interface SplitPart {
  memberId: MemberId;
  value?: number;
}

export interface Split {
  type: SplitType;
  parts: SplitPart[];
}

export interface Share {
  memberId: MemberId;
  amountCents: Cents;
}

export class SplitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SplitError';
  }
}

function requireValue(part: SplitPart, what: string): number {
  if (typeof part.value !== 'number' || !Number.isFinite(part.value)) {
    throw new SplitError(`Falta ${what} para ${part.memberId}.`);
  }
  return part.value;
}

/**
 * Calcula cuánto le corresponde pagar a cada participante de un gasto.
 * La suma de las cuotas devueltas es siempre exactamente `amountCents`.
 */
export function splitAmount(amountCents: Cents, split: Split): Share[] {
  assertPositiveCents(amountCents);
  if (!SPLIT_TYPES.includes(split.type)) {
    throw new SplitError(`Tipo de reparto desconocido: ${String(split.type)}.`);
  }
  const { parts } = split;
  if (parts.length === 0) throw new SplitError('El reparto necesita al menos un participante.');

  const seen = new Set<MemberId>();
  for (const p of parts) {
    if (seen.has(p.memberId)) throw new SplitError(`${p.memberId} aparece dos veces en el reparto.`);
    seen.add(p.memberId);
  }

  const ids = parts.map((p) => p.memberId);
  const withAmounts = (amounts: Cents[]): Share[] =>
    ids.map((memberId, i) => ({ memberId, amountCents: amounts[i]! }));

  switch (split.type) {
    case 'equal':
      return withAmounts(allocate(amountCents, parts.map(() => 1n)));

    case 'exact': {
      const amounts = parts.map((p) => {
        const v = requireValue(p, 'el importe');
        if (!isCents(v) || v < 0) {
          throw new SplitError(`El importe de ${p.memberId} debe ser un número de céntimos ≥ 0.`);
        }
        return v;
      });
      const sum = amounts.reduce((a, b) => a + b, 0);
      if (sum !== amountCents) {
        const diff = amountCents - sum;
        throw new SplitError(
          `Los importes suman ${formatCents(sum)} pero el gasto es de ${formatCents(amountCents)} ` +
            `(${diff > 0 ? 'faltan' : 'sobran'} ${formatCents(Math.abs(diff))}).`,
        );
      }
      return withAmounts(amounts);
    }

    case 'percent': {
      const weights = parts.map((p) => {
        try {
          return toScaledWeight(requireValue(p, 'el porcentaje'));
        } catch (e) {
          throw e instanceof SplitError ? e : new SplitError(`Porcentaje no válido para ${p.memberId}.`);
        }
      });
      const sum = weights.reduce((a, b) => a + b, 0n);
      if (sum !== toScaledWeight(100)) {
        const total = (Number(sum) / Number(toScaledWeight(1))).toLocaleString('es-ES', { maximumFractionDigits: 4 });
        throw new SplitError(`Los porcentajes deben sumar 100 % (ahora suman ${total} %).`);
      }
      return withAmounts(allocate(amountCents, weights));
    }

    case 'shares': {
      const weights = parts.map((p) => {
        try {
          return toScaledWeight(requireValue(p, 'las participaciones'));
        } catch (e) {
          throw e instanceof SplitError ? e : new SplitError(`Participaciones no válidas para ${p.memberId}.`);
        }
      });
      if (weights.every((w) => w === 0n)) {
        throw new SplitError('Al menos una persona debe tener participaciones.');
      }
      return withAmounts(allocate(amountCents, weights));
    }
  }
}
