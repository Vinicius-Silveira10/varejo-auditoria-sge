import { Prisma } from '@prisma/client';
import { PrismaBatchRepository } from './prisma-batch.repository';
import { PrismaService } from '../prisma.service';
import { Test, TestingModule } from '@nestjs/testing';

describe('PrismaBatchRepository', () => {
  let repository: PrismaBatchRepository;
  let prismaService: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const mockPrismaService = {
      lote: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrismaBatchRepository,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    repository = module.get<PrismaBatchRepository>(PrismaBatchRepository);
    prismaService = module.get(PrismaService);
  });

  it('deve criar um novo lote no banco', async () => {
    const data = {
      numeroLote: 'L-01',
      produtoId: 10,
      quantidade: 50,
      validade: null,
      ativo: true,
    } as any;
    const mockCreated = { id: 1, criadoEm: new Date(), ...data };
    (prismaService.lote.create as jest.Mock).mockResolvedValue(mockCreated);

    const result = await repository.create(data);

    expect(prismaService.lote.create).toHaveBeenCalledWith({
      data: {
        ...data,
        quantidade: new Prisma.Decimal(50),
      },
    });
    expect(result).toEqual(mockCreated);
  });

  it('deve buscar um lote por id', async () => {
    const loteId = 1;
    const mockLote = {
      id: loteId,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: 50,
      validade: null,
      ativo: true,
    };
    (prismaService.lote.findUnique as jest.Mock).mockResolvedValue(mockLote);

    const result = await repository.findById(loteId);

    expect(prismaService.lote.findUnique).toHaveBeenCalledWith({
      where: { id: loteId },
    });
    expect(result).toEqual(mockLote);
  });

  it('deve buscar lotes disponíveis por produto', async () => {
    const produtoId = 10;
    const mockLotes = [
      {
        id: 1,
        produtoId,
        numeroLote: 'L01',
        quantidade: 50,
        validade: null,
        ativo: true,
      },
    ];
    (prismaService.lote.findMany as jest.Mock).mockResolvedValue(mockLotes);

    const result = await repository.findAvailableByProduct(produtoId);

    expect(prismaService.lote.findMany).toHaveBeenCalledWith({
      where: {
        produtoId,
        quantidade: { gt: 0 },
        ativo: true,
        emInventario: false,
        // RN-EXP-007: exclui lotes vencidos
        OR: [
          { validade: null },
          { validade: { gte: expect.any(Date) } },
        ],
      },
      orderBy: { validade: 'asc' },
    });
    expect(result).toEqual(mockLotes);
  });

  it('deve atualizar a quantidade de um lote', async () => {
    const loteId = 1;
    const novaQuantidade = 100;
    const mockLote = {
      id: loteId,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: novaQuantidade,
      validade: null,
      ativo: true,
    };
    (prismaService.lote.update as jest.Mock).mockResolvedValue(mockLote);

    const result = await repository.updateQuantidade(loteId, novaQuantidade);

    expect(prismaService.lote.update).toHaveBeenCalledWith({
      where: { id: loteId },
      data: { quantidade: new Prisma.Decimal(novaQuantidade) },
    });
    expect(result).toEqual(mockLote);
  });

  it('deve retornar KPI de estoque morto zerado quando nao houver lotes ativos', async () => {
    const queryRawMock = jest
      .fn()
      .mockResolvedValue([
        { totalAtivos: BigInt(0), parados90Dias: BigInt(0) },
      ]);
    prismaService.$queryRaw = queryRawMock;

    const result = await repository.getDeadStockKpi();

    expect(queryRawMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      totalAtivos: 0,
      parados90Dias: 0,
      porcentagem: 0,
    });
  });

  it('deve calcular KPI de estoque morto corretamente para mix de lotes ativos e parados', async () => {
    const queryRawMock = jest
      .fn()
      .mockResolvedValue([
        { totalAtivos: BigInt(10), parados90Dias: BigInt(3) },
      ]);
    prismaService.$queryRaw = queryRawMock;

    const result = await repository.getDeadStockKpi();

    expect(queryRawMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      totalAtivos: 10,
      parados90Dias: 3,
      porcentagem: 30,
    });
  });
});
