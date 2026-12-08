import { ServiceUnavailableException } from '@nestjs/common';
import { HEALTH_DB_TIMEOUT_MS, HealthController } from './health.controller';
import type { PrismaService } from '../../database/prisma/prisma.service';

describe('HealthController', () => {
  let controller: HealthController;
  let queryRawMock: jest.Mock;

  beforeEach(() => {
    queryRawMock = jest.fn();
    const prismaMock = {
      $queryRaw: queryRawMock,
    } as unknown as PrismaService;
    controller = new HealthController(prismaMock);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('deve retornar status ok (HTTP 200) quando o banco responder', async () => {
    queryRawMock.mockResolvedValue([{ '?column?': 1 }]);

    const result = await controller.check();

    expect(result.status).toBe('ok');
    expect(result.checks.database).toBe('up');
    expect(typeof result.uptime).toBe('number');
    expect(typeof result.timestamp).toBe('string');
  });

  it('deve lançar ServiceUnavailableException (HTTP 503) quando o banco falhar', async () => {
    queryRawMock.mockRejectedValue(new Error('Connection refused'));

    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('deve lançar ServiceUnavailableException (HTTP 503) quando o SELECT 1 exceder o timeout', async () => {
    jest.useFakeTimers();
    queryRawMock.mockImplementation(() => new Promise<never>(() => undefined));

    const checkPromise = controller.check();
    const assertion = expect(checkPromise).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    await jest.advanceTimersByTimeAsync(HEALTH_DB_TIMEOUT_MS + 10);
    await assertion;
  });
});
