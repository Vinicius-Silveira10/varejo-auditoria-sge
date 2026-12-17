/**
 * Arredonda quantidades em kg para exatamente 3 casas decimais,
 * evitando imprecisões de ponto flutuante IEEE-754 (ex.: 0.1 + 0.2 = 0.30000000000000004).
 */
export function roundKg(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}
