import { describe, expect, it } from 'vitest';
import { centsToInput, formatCents, parseAmount } from './money';

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12.50', 1250],
    ['0,01', 1],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    [' 7 € ', 700],
    ['-3,10', -310],
  ])('"%s" → %i céntimos', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['', 'abc', '12,345', '--1'])('rechaza "%s"', (input) => {
    expect(() => parseAmount(input)).toThrow();
  });
});

describe('formatCents', () => {
  it('formatea en euros con locale español', () => {
    // Intl usa espacios no separables; los normalizamos para comparar.
    expect(formatCents(123456).replace(/\s/g, ' ')).toBe('1234,56 €');
    expect(formatCents(-5).replace(/\s/g, ' ')).toBe('-0,05 €');
  });
});

describe('centsToInput', () => {
  it('devuelve un texto editable', () => {
    expect(centsToInput(1250)).toBe('12,50');
    expect(centsToInput(7)).toBe('0,07');
    expect(centsToInput(-310)).toBe('-3,10');
  });

  it('hace ida y vuelta con parseAmount', () => {
    for (const c of [0, 1, 99, 100, 12345, -42]) {
      expect(parseAmount(centsToInput(c))).toBe(c);
    }
  });
});
