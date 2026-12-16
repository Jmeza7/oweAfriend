/**
 * Todo el dinero se maneja como un número entero de céntimos.
 * Nunca se suman ni se reparten importes en coma flotante.
 */
export type Cents = number;

export const CURRENCY = 'EUR';

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

export function isCents(value: unknown): value is Cents {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function assertCents(value: unknown, label = 'importe'): asserts value is Cents {
  if (!isCents(value)) {
    throw new MoneyError(`El ${label} debe ser un número entero de céntimos (recibido: ${String(value)}).`);
  }
}

export function assertPositiveCents(value: unknown, label = 'importe'): asserts value is Cents {
  assertCents(value, label);
  if (value <= 0) {
    throw new MoneyError(`El ${label} debe ser mayor que 0.`);
  }
}

/**
 * Convierte un texto escrito por una persona ("12", "12,5", "1.234,56", "12.50")
 * en céntimos. Admite como mucho dos decimales.
 */
export function parseAmount(input: string): Cents {
  const raw = input.trim().replace(/\s|€/g, '');
  if (raw === '') throw new MoneyError('Introduce un importe.');

  let normalized = raw;
  const lastComma = raw.lastIndexOf(',');
  const lastDot = raw.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    // El último separador es el decimal; el otro, de miles.
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    normalized = raw.split(thousandsSep).join('').replace(decimalSep, '.');
  } else if (lastComma !== -1) {
    normalized = raw.replace(',', '.');
  }

  const match = /^(-?)(\d+)(?:\.(\d{0,2}))?$/.exec(normalized);
  if (!match) throw new MoneyError(`"${input}" no es un importe válido (máximo dos decimales).`);

  const [, sign, intPart, decPart = ''] = match;
  const cents = Number(intPart) * 100 + Number(decPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new MoneyError('El importe es demasiado grande.');
  return sign === '-' ? -cents : cents;
}

/** Formatea céntimos como moneda, p. ej. 123456 → "1234,56 €" (según locale). */
export function formatCents(cents: Cents, locale = 'es-ES', currency = CURRENCY): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}

/** Céntimos → texto editable sin símbolo de moneda, p. ej. 1250 → "12,50". */
export function centsToInput(cents: Cents): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}
