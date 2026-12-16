import { assertCents, type Cents, MoneyError } from './money';

/** Decimales que se admiten en porcentajes y participaciones (p. ej. 33.3333 %). */
export const WEIGHT_DECIMALS = 6;
const WEIGHT_SCALE = 10 ** WEIGHT_DECIMALS;

/**
 * Convierte un peso decimal (porcentaje o participación) en un entero exacto
 * escalado, para poder repartir sin errores de coma flotante.
 */
export function toScaledWeight(weight: number): bigint {
  if (!Number.isFinite(weight) || weight < 0) {
    throw new MoneyError(`Peso no válido: ${weight}. Debe ser un número mayor o igual que 0.`);
  }
  return BigInt(Math.round(weight * WEIGHT_SCALE));
}

/**
 * Reparte `total` céntimos proporcionalmente a `weights` usando el método del
 * resto mayor (Hamilton): cada parte recibe su cociente entero y los céntimos
 * sobrantes se asignan uno a uno a quienes tengan mayor resto. Los empates se
 * resuelven por el orden de entrada, así el resultado es determinista.
 *
 * Garantía: la suma del resultado es exactamente `total`.
 */
export function allocate(total: Cents, weights: readonly bigint[]): Cents[] {
  assertCents(total, 'total');
  if (total < 0) throw new MoneyError('No se pueden repartir importes negativos.');
  if (weights.length === 0) throw new MoneyError('No hay nadie entre quien repartir.');
  if (weights.some((w) => w < 0n)) throw new MoneyError('Los pesos no pueden ser negativos.');

  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) throw new MoneyError('La suma de los pesos debe ser mayor que 0.');

  const big = BigInt(total);
  const quotients = weights.map((w) => (big * w) / sum);
  const remainders = weights.map((w) => (big * w) % sum);

  let leftover = Number(big - quotients.reduce((a, b) => a + b, 0n));
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => {
      const ra = remainders[a]!;
      const rb = remainders[b]!;
      if (ra !== rb) return ra > rb ? -1 : 1;
      return a - b;
    });

  const result = quotients.map(Number);
  for (const i of order) {
    if (leftover === 0) break;
    result[i]! += 1;
    leftover -= 1;
  }
  return result;
}
