/**
 * Retorna true SOMENTE quando SINGLE_USER_MODE === 'true' (comportamento fail-closed).
 * Qualquer outro valor (indefinido, 'false', '1', 'TRUE', vazio) retorna false.
 */
export function isSingleUserMode(): boolean {
  return process.env.SINGLE_USER_MODE === 'true';
}
