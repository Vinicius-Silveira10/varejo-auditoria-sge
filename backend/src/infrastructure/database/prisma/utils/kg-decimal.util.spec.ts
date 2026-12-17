import { Prisma } from '@prisma/client';
import {
  roundKg,
  toKgDecimal,
  toKgNumber,
  toOptionalKgNumber,
} from './kg-decimal.util';

describe('kg-decimal.util (T-027)', () => {
  it('deve arredondar quantidades em kg para 3 casas decimais evitando ruido IEEE-754', () => {
    expect(roundKg(0.1 + 0.2)).toBe(0.3);
    expect(roundKg(12.5)).toBe(12.5);
    expect(roundKg(0.25)).toBe(0.25);
    expect(roundKg(1.375)).toBe(1.375);
    expect(roundKg(1.3754)).toBe(1.375);
    expect(roundKg(1.3756)).toBe(1.376);
    expect(roundKg(-0)).toBe(0);
    expect(roundKg(12.5 - 11.125)).toBe(1.375);
  });

  it('deve converter Prisma.Decimal, string, number e null/undefined via toKgNumber', () => {
    expect(toKgNumber(new Prisma.Decimal('12.500'))).toBe(12.5);
    expect(toKgNumber(new Prisma.Decimal('0.250'))).toBe(0.25);
    expect(toKgNumber(new Prisma.Decimal('1.375'))).toBe(1.375);
    expect(toKgNumber('1.375')).toBe(1.375);
    expect(toKgNumber(null)).toBe(0);
    expect(toKgNumber(undefined)).toBe(0);
  });

  it('deve preservar null em toOptionalKgNumber e converter valores presentes', () => {
    expect(toOptionalKgNumber(null)).toBeNull();
    expect(toOptionalKgNumber(undefined)).toBeNull();
    expect(toOptionalKgNumber(new Prisma.Decimal('0.250'))).toBe(0.25);
    expect(toOptionalKgNumber(12.5)).toBe(12.5);
  });

  it('deve criar Prisma.Decimal arredondado em 3 casas decimais via toKgDecimal', () => {
    expect(toKgDecimal(12.5).toString()).toBe('12.5');
    expect(toKgDecimal(0.25).toString()).toBe('0.25');
    expect(toKgDecimal(1.375).toString()).toBe('1.375');
    expect(toKgDecimal(0.1 + 0.2).toString()).toBe('0.3');
    expect(toKgDecimal(-1.375).toString()).toBe('-1.375');
  });
});
