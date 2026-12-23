import { PrismaLogCustoRepository } from './prisma-log-custo.repository';
import { HashService } from '../../../security/hash.service';
import { PrismaService } from '../prisma.service';

describe('PrismaLogCustoRepository (T-039 — gênese atômica ChainPointer)', () => {
  it('deve executar INSERT ON CONFLICT DO NOTHING antes do SELECT FOR UPDATE e atualizar ChainPointer', async () => {
    const callOrder: string[] = [];
    const mockTx = {
      $executeRawUnsafe: jest.fn().mockImplementation((sql: string) => {
        callOrder.push(`execute:${sql.slice(0, 11)}`);
        return Promise.resolve(1);
      }),
      $queryRawUnsafe: jest.fn().mockImplementation((sql: string) => {
        callOrder.push(`query:${sql.slice(0, 6)}`);
        return Promise.resolve([{ lastHash: null }]);
      }),
      chainPointer: {
        update: jest.fn().mockResolvedValue({}),
        upsert: jest.fn().mockResolvedValue({}),
      },
      logCusto: {
        create: jest.fn().mockResolvedValue({
          id: 1,
          produtoId: 10,
          custoAnterior: 10,
          custoNovo: 12,
          quantidadeAnterior: 5,
          quantidadeNova: 10.5,
          motivo: 'Recebimento',
          hash: 'abc',
          previousHash: null,
          criadoEm: new Date(),
        }),
      },
    };

    const mockPrisma = {
      $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb(mockTx)),
    } as unknown as PrismaService;

    const hashService = new HashService();
    const repo = new PrismaLogCustoRepository(mockPrisma, hashService);

    await repo.create({
      produtoId: 10,
      custoAnterior: 10,
      custoNovo: 12,
      quantidadeAnterior: 5,
      quantidadeNova: 10.5,
      motivo: 'Recebimento',
    });

    expect(mockTx.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT ("tabela") DO NOTHING'),
      'LogCusto',
    );
    expect(mockTx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('FOR UPDATE'),
      'LogCusto',
    );
    expect(callOrder).toEqual(['execute:INSERT INTO', 'query:SELECT']);
    expect(mockTx.chainPointer.update).toHaveBeenCalledTimes(1);
    const updateArg = (
      mockTx.chainPointer.update.mock.calls[0] as [
        { where: { tabela: string }; data: { lastHash: string } },
      ]
    )[0];
    expect(updateArg.where).toEqual({ tabela: 'LogCusto' });
    expect(typeof updateArg.data.lastHash).toBe('string');
    expect(updateArg.data.lastHash.length).toBeGreaterThan(0);
    expect(mockTx.chainPointer.upsert).not.toHaveBeenCalled();
  });
});
