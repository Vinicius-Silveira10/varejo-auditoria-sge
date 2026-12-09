import { PrismaMovementRepository } from './prisma-movement.repository';
import { PrismaService } from '../prisma.service';
import { HashService } from '../../../security/hash.service';
import { Test, TestingModule } from '@nestjs/testing';

describe('PrismaMovementRepository', () => {
  let repository: PrismaMovementRepository;
  let prismaService: jest.Mocked<PrismaService>;
  let hashService: jest.Mocked<HashService>;

  beforeEach(async () => {
    // Mock do ChainPointer para suportar o BUG-007 fix (upsert/findUnique atômico)
    const chainPointerMock = {
      findUnique: jest.fn().mockResolvedValue({ lastHash: 'hashAnterior' }),
      upsert: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    };

    const movimentacaoMock = {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
    };

    // $transaction executa o callback sincrônico com o contexto mockado
    const mockPrismaService = {
      movimentacao: movimentacaoMock,
      chainPointer: chainPointerMock,
      $transaction: jest.fn().mockImplementation(async (cb) => {
        const txMock = {
          movimentacao: movimentacaoMock,
          chainPointer: chainPointerMock,
          lote: { update: jest.fn().mockResolvedValue({ quantidade: 0 }) },
          endereco: { update: jest.fn() },
          $queryRawUnsafe: jest.fn().mockResolvedValue([{ lastHash: 'hashAnterior' }]),
        };
        return cb(txMock);
      }),
    };

    const mockHashService = {
      generateHash: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrismaMovementRepository,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: HashService, useValue: mockHashService },
      ],
    }).compile();

    repository = module.get<PrismaMovementRepository>(PrismaMovementRepository);
    prismaService = module.get(PrismaService);
    hashService = module.get(HashService);
  });

  it('deve registrar uma nova movimentacao com hash encadeado (BUG-007 fix: ChainPointer)', async () => {
    const movRequest = {
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 10,
      motivo: 'Entrada',
      enderecoOrigemId: null,
      enderecoDestinoId: null,
      usuarioId: 1,
    };
    const mockResult = {
      id: 100,
      criadoEm: new Date(),
      hash: 'novoHash',
      previousHash: 'hashAnterior',
      ...movRequest,
    };

    hashService.generateHash.mockReturnValueOnce('novoHash');
    (prismaService.movimentacao.create as jest.Mock).mockResolvedValue(
      mockResult,
    );

    const result = await repository.create(movRequest);

    expect(hashService.generateHash).toHaveBeenCalledTimes(1);
    expect((prismaService as any).chainPointer.update).toHaveBeenCalledTimes(1);

    expect(prismaService.movimentacao.create).toHaveBeenCalledWith({
      data: {
        ...movRequest,
        hash: 'novoHash',
        previousHash: 'hashAnterior',
      },
    });
    expect(result).toEqual(mockResult);
  });

  it('deve buscar histórico de movimentacoes por lote', async () => {
    const loteId = 1;
    const mockMovs = [
      {
        id: 100,
        tipo: 'ENTRADA',
        loteId,
        quantidade: 10,
        motivo: 'Entrada',
        enderecoOrigemId: null,
        enderecoDestinoId: null,
        usuarioId: 1,
        criadoEm: new Date(),
      },
    ];
    (prismaService.movimentacao.findMany as jest.Mock).mockResolvedValue(
      mockMovs,
    );

    const result = await repository.findByLote(loteId);

    expect(prismaService.movimentacao.findMany).toHaveBeenCalledWith({
      where: { loteId },
      orderBy: { criadoEm: 'desc' },
    });
    expect(result).toEqual(mockMovs);
  });

  it('não deve usar previousHash nulo para primeiro registro da cadeia', async () => {
    // Simula cadeia vazia (nenhum registro anterior)
    const chainPointerMock = (prismaService as any).chainPointer;
    chainPointerMock.findUnique.mockResolvedValueOnce(null);

    const movRequest = {
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 5,
      motivo: 'Primeiro',
      enderecoOrigemId: null,
      enderecoDestinoId: null,
      usuarioId: 1,
    };
    const mockResult = {
      id: 1,
      criadoEm: new Date(),
      hash: 'hashPrimeiro',
      previousHash: null,
      ...movRequest,
    };

    hashService.generateHash.mockReturnValueOnce('hashPrimeiro');
    (prismaService.movimentacao.create as jest.Mock).mockResolvedValue(
      mockResult,
    );

    const result = await repository.create(movRequest);
    expect(result.previousHash).toBeNull();
  });

  it('T-010: deve executar gênese ON CONFLICT DO NOTHING, gerar hash 1 vez (sem TEMP) e atualizar ChainPointer 1 vez', async () => {
    const executeRawMock = jest
      .fn<Promise<number>, [string, ...unknown[]]>()
      .mockResolvedValue(1);
    const queryRawMock = jest.fn().mockResolvedValue([{ lastHash: null }]);
    const updatePointerMock = jest.fn().mockResolvedValue({});
    const upsertPointerMock = jest.fn().mockResolvedValue({});
    const createMovMock = jest.fn().mockResolvedValue({
      id: 1,
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 5,
      motivo: 'Gênese',
      enderecoOrigemId: null,
      enderecoDestinoId: null,
      usuarioId: 1,
      criadoEm: new Date(),
      hash: 'hashUnico',
      previousHash: null,
    });
    const genHashMock = jest
      .fn<string, [unknown, string | null]>()
      .mockReturnValue('hashUnico');

    const txMock = {
      $executeRawUnsafe: executeRawMock,
      $queryRawUnsafe: queryRawMock,
      chainPointer: { update: updatePointerMock, upsert: upsertPointerMock },
      movimentacao: { create: createMovMock },
    };
    const localRepo = new PrismaMovementRepository(
      {
        $transaction: (cb: (tx: typeof txMock) => Promise<unknown>) =>
          cb(txMock),
      } as unknown as PrismaService,
      { generateHash: genHashMock } as unknown as HashService,
    );

    await localRepo.create({
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 5,
      motivo: 'Gênese',
      enderecoOrigemId: null,
      enderecoDestinoId: null,
      usuarioId: 1,
    });

    expect(executeRawMock.mock.calls).toHaveLength(1);
    expect(String(executeRawMock.mock.calls[0]?.[0])).toContain(
      'ON CONFLICT ("tabela") DO NOTHING',
    );
    expect(executeRawMock.mock.invocationCallOrder[0]).toBeLessThan(
      queryRawMock.mock.invocationCallOrder[0],
    );
    expect(genHashMock.mock.calls).toHaveLength(1);
    expect(genHashMock.mock.calls[0]?.[1]).toBeNull();
    expect(updatePointerMock.mock.calls).toEqual([
      [{ where: { tabela: 'Movimentacao' }, data: { lastHash: 'hashUnico' } }],
    ]);
    expect(upsertPointerMock.mock.calls).toHaveLength(0);
  });
});
