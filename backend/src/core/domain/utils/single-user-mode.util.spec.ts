import { isSingleUserMode } from './single-user-mode.util';

describe('isSingleUserMode (fail-closed T-028)', () => {
  const originalEnv = process.env.SINGLE_USER_MODE;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.SINGLE_USER_MODE;
    } else {
      process.env.SINGLE_USER_MODE = originalEnv;
    }
  });

  it('deve retornar false quando SINGLE_USER_MODE estiver indefinida', () => {
    delete process.env.SINGLE_USER_MODE;
    expect(isSingleUserMode()).toBe(false);
  });

  it.each(['false', 'FALSE', 'TRUE', '1', 'yes', '', ' true '])(
    'deve retornar false para valor nao estrito "%s" (fail-closed)',
    (value) => {
      process.env.SINGLE_USER_MODE = value;
      expect(isSingleUserMode()).toBe(false);
    },
  );

  it('deve retornar true apenas quando SINGLE_USER_MODE === "true"', () => {
    process.env.SINGLE_USER_MODE = 'true';
    expect(isSingleUserMode()).toBe(true);
  });
});
