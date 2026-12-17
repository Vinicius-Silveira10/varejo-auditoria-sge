import { Prisma } from '@prisma/client';
import { roundKg } from '../../../../core/domain/utils/quantity.util';

export { roundKg };

export function toKgNumber(
  value: Prisma.Decimal | number | string | null | undefined,
): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return roundKg(value);
  if (typeof value === 'string') return roundKg(Number(value));
  return roundKg(value.toNumber());
}

export function toOptionalKgNumber(
  value: Prisma.Decimal | number | string | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  return toKgNumber(value);
}

export function toKgDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(roundKg(value).toFixed(3));
}
