import { RegisterMovementUseCase } from './register-movement.use-case';
import {
  IBatchRepository,
  Lote,
} from '../../interfaces/repositories/i-batch.repository';
import {
  IMovementRepository,
  Movimentacao,
} from '../../interfaces/repositories/i-movement.repository';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';

describe('RegisterMovementUseCase', () => {
  let useCase: RegisterMovementUseCase;
  let mockBatchRepository: any;
  let mockMovementRepository: any;
  let mockAddressRepository: any;
  let mockProductRepository: any;
  let mockUnitOfWork: any;
  let mockLockForUpdate: jest.Mock;

  beforeEach(() => {
    mockBatchRepository = {
      findById: jest.fn(),
      findAvailableByProduct: jest.fn(),
      updateQuantidade: jest.fn(),
      updateQuantidadeDelta: jest.fn().mockResolvedValue({ id: 1, quantidade: 10 }),
      updateInventarioStatus: jest.fn(),
      create: jest.fn(),
    };
    mockMovementRepository = {
      create: jest.fn(),
      executeMovementTransaction: jest.fn(),
      findByLote: jest.fn(),
      findAllOrdered: jest.fn(),
    };
    mockAddressRepository = {
      findById: jest.fn(),
      findByCodigo: jest.fn(),
      create: jest.fn(),
      disable: jest.fn(),
      updateOcupacao: jest.fn(),
      updateOcupacaoDelta: jest.fn(),
    };
    mockProductRepository = {
      findById: jest.fn(),
      findBySku: jest.fn(),
      create: jest.fn(),
      updateCustoMedio: jest.fn(),
      disable: jest.fn(),
    };
    mockLockForUpdate = jest.fn();
    mockUnitOfWork = {
      execute: jest.fn().mockImplementation(async (callback) => {
        return await callback({
          loteRepository: mockBatchRepository,
          movementRepository: mockMovementRepository,
          addressRepository: mockAddressRepository,
          produtoRepository: mockProductRepository,
          lockForUpdate: mockLockForUpdate,
        });
      }),
    };

    useCase = new RegisterMovementUseCase(
      mockBatchRepository,
      mockMovementRepository,
      mockAddressRepository,
      mockProductRepository,
      mockUnitOfWork,
    );
  });

  it('deve registrar uma ENTRADA e incrementar a quantidade do lote', async () => {
    const loteId = 1;
    const batchMock: any = {
      id: loteId,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: 50,
      validade: null,
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const movRequest: any = {
      tipo: 'ENTRADA',
      loteId,
      quantidade: 20,
      motivo: 'Compra',
      enderecoOrigemId: null,
      enderecoDestinoId: 5,
      usuarioId: 1,
    };
    mockAddressRepository.findById.mockResolvedValue({
      id: 5,
      capacidade: 100,
      ocupado: 0,
      codigo: 'A1',
      tipoZona: 'SECO',
    } as any);
    mockProductRepository.findById.mockResolvedValue({
      id: 10,
      tipoZonaRequerida: 'SECO',
    } as any);

    mockMovementRepository.create.mockResolvedValue({
      id: 100,
      criadoEm: new Date(),
      hash: 'h',
      previousHash: null,
      ...movRequest,
    });

    const result = await useCase.execute(movRequest);

    // Validação de prevenção de deadlock: Lock de domínio no início da transação
    expect(mockLockForUpdate).toHaveBeenCalledWith('Lote', loteId);

    // Validação da ORDEM ESTRITA: O lock deve ocorrer ANTES de qualquer update ou insert no BD
    const lockOrder = mockLockForUpdate.mock.invocationCallOrder[0];
    const updateLoteOrder = mockBatchRepository.updateQuantidadeDelta.mock.invocationCallOrder[0];
    const createMovOrder = mockMovementRepository.create.mock.invocationCallOrder[0];

    expect(lockOrder).toBeLessThan(updateLoteOrder);
    expect(updateLoteOrder).toBeLessThan(createMovOrder);

    expect(mockBatchRepository.findById).toHaveBeenCalledWith(loteId);
    expect(mockMovementRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'ENTRADA',
      }),
    );
    expect(result.id).toBe(100);
  });

  it('deve registrar uma SAIDA e decrementar a quantidade do lote', async () => {
    const loteId = 2;
    const batchMock: any = {
      id: loteId,
      produtoId: 10,
      numeroLote: 'L02',
      quantidade: 50,
      validade: null,
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const movRequest: any = {
      tipo: 'SAIDA',
      loteId,
      quantidade: 10,
      motivo: 'Venda',
      enderecoOrigemId: 10,
      enderecoDestinoId: null,
      usuarioId: 1,
    };
    mockAddressRepository.findById.mockResolvedValue({
      id: 10,
      capacidade: 100,
      ocupado: 50,
      codigo: 'B1',
    } as any);

    mockMovementRepository.create.mockResolvedValue({
      id: 101,
      criadoEm: new Date(),
      hash: 'h',
      previousHash: null,
      ...movRequest,
    });

    const result = await useCase.execute(movRequest);

    expect(mockMovementRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'SAIDA',
      }),
    );
  });

  it('deve lançar erro [RN-TRV-002] ao tentar fazer SAIDA com saldo negativo', async () => {
    const loteId = 3;
    const batchMock: any = {
      id: loteId,
      produtoId: 10,
      numeroLote: 'L03',
      quantidade: 5,
      validade: null,
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const movRequest: any = {
      tipo: 'SAIDA',
      loteId,
      quantidade: 10,
      motivo: 'Venda',
      enderecoOrigemId: 10,
      enderecoDestinoId: null,
      usuarioId: 1,
    };

    await expect(useCase.execute(movRequest)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(movRequest)).rejects.toThrow('RN-TRV-002');
    expect(mockBatchRepository.updateQuantidade).not.toHaveBeenCalled();
  });

  it('deve lançar erro [RN-EXP-001] (FEFO) ao expedir um lote se houver outro mais antigo', async () => {
    const produtoId = 10;
    const loteSolicitado: any = {
      id: 1,
      produtoId,
      numeroLote: 'L_NOVO',
      quantidade: 100,
      validade: new Date('2027-01-01'),
      ativo: true,
      emInventario: false,
    };
    const loteAntigo: any = {
      id: 2,
      produtoId,
      numeroLote: 'L_ANTIGO',
      quantidade: 50,
      validade: new Date('2026-10-01'),
      ativo: true,
      emInventario: false,
    };

    mockBatchRepository.findById.mockResolvedValue(loteSolicitado);
    mockBatchRepository.findAvailableByProduct.mockResolvedValue([
      loteSolicitado,
      loteAntigo,
    ]);

    const movRequest: any = {
      tipo: 'EXPEDICAO',
      loteId: 1,
      quantidade: 10,
      motivo: 'Despacho',
      enderecoOrigemId: 10,
      enderecoDestinoId: null,
      usuarioId: 1,
    };
    mockAddressRepository.findById.mockResolvedValue({
      id: 10,
      capacidade: 100,
      ocupado: 50,
      codigo: 'B1',
    } as any);

    await expect(useCase.execute(movRequest)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(movRequest)).rejects.toThrow('RN-EXP-001');
  });

  it('deve lançar erro [RN-INV-006] ao movimentar um lote que está em inventário', async () => {
    const loteId = 4;
    const batchMock: any = {
      id: loteId,
      produtoId: 10,
      numeroLote: 'L04',
      quantidade: 50,
      validade: null,
      ativo: true,
      emInventario: true,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const movRequest: any = {
      tipo: 'SAIDA',
      loteId,
      quantidade: 10,
      motivo: 'Venda',
      enderecoOrigemId: 10,
      enderecoDestinoId: null,
      usuarioId: 1,
    };

    await expect(useCase.execute(movRequest)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(movRequest)).rejects.toThrow('RN-INV-006');
  });

  // === NOVOS TESTES: Entrega 2.1 ===

  it('deve lançar erro [RN-ARM-001] ao exceder capacidade do endereço destino', async () => {
    const batchMock: any = {
      id: 1,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: 50,
      validade: null,
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const enderecoDestino: any = {
      id: 5,
      codigo: 'A-01-01',
      zona: 'A',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 95,
      ativo: true,
    };
    mockAddressRepository.findById.mockResolvedValue(enderecoDestino);

    const movRequest: any = {
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 10,
      motivo: 'Compra',
      enderecoOrigemId: null,
      enderecoDestinoId: 5,
      usuarioId: 1,
    };

    await expect(useCase.execute(movRequest)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(movRequest)).rejects.toThrow('RN-ARM-001');
    expect(mockBatchRepository.updateQuantidade).not.toHaveBeenCalled();
  });

  it('deve lançar erro [RN-INV-006] ao tentar movimentar para um endereço bloqueado por inventário', async () => {
    const batchMock: any = {
      id: 1,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: 50,
      validade: null,
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const enderecoDestino: any = {
      id: 5,
      codigo: 'A-01-01',
      zona: 'A',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 10,
      ativo: true,
      bloqueado: true,
    };
    mockAddressRepository.findById.mockResolvedValue(enderecoDestino);

    const movRequest: any = {
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 10,
      motivo: 'Compra',
      enderecoOrigemId: null,
      enderecoDestinoId: 5,
      usuarioId: 1,
    };

    await expect(useCase.execute(movRequest)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(movRequest)).rejects.toThrow(
      'RN-INV-006: Endereço bloqueado',
    );
  });

  it('deve permitir movimentação se cabem no endereço destino (RN-ARM-001)', async () => {
    const batchMock: any = {
      id: 1,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: 50,
      validade: null,
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);
    mockProductRepository.findById.mockResolvedValue({
      id: 10,
      sku: 'SKU1',
      descricao: 'Prod',
      categoria: 'Cat',
      perecivel: false,
      tipoZonaRequerida: 'SECO',
      custoMedio: 10,
      ativo: true,
    } as any);

    const enderecoDestino: any = {
      id: 5,
      codigo: 'A-01-01',
      zona: 'A',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 80,
      ativo: true,
    };
    mockAddressRepository.findById.mockResolvedValue(enderecoDestino);

    const movRequest: any = {
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 10,
      motivo: 'Compra',
      enderecoOrigemId: null,
      enderecoDestinoId: 5,
      usuarioId: 1,
    };

    mockMovementRepository.create.mockResolvedValue({
      id: 200,
      criadoEm: new Date(),
      hash: 'h',
      previousHash: null,
      ...movRequest,
    });

    const result = await useCase.execute(movRequest);
    expect(result.id).toBe(200);
    expect(mockAddressRepository.updateOcupacaoDelta).toHaveBeenCalledWith(
      5,
      10,
    );
  });

  it('deve lançar erro [RN-ARM-003] ao armazenar perecível em zona SECO', async () => {
    const batchMock: any = {
      id: 1,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: 50,
      validade: new Date('2027-01-01'),
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const enderecoDestino: any = {
      id: 5,
      codigo: 'A-01-01',
      zona: 'A',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 10,
      ativo: true,
    };
    mockAddressRepository.findById.mockResolvedValue(enderecoDestino);

    const produtoPerecivel: any = {
      id: 10,
      sku: 'LEITE01',
      descricao: 'Leite',
      categoria: 'Laticínios',
      perecivel: true,
      tipoZonaRequerida: 'REFRIGERADO',
      custoMedio: 5,
      ativo: true,
    };
    mockProductRepository.findById.mockResolvedValue(produtoPerecivel);

    const movRequest: any = {
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 5,
      motivo: 'Compra',
      enderecoOrigemId: null,
      enderecoDestinoId: 5,
      usuarioId: 1,
    };

    await expect(useCase.execute(movRequest)).rejects.toThrow('RN-ARM-003');
    expect(mockBatchRepository.updateQuantidade).not.toHaveBeenCalled();
  });

  it('deve permitir perecível em zona REFRIGERADO (RN-ARM-003)', async () => {
    const batchMock: any = {
      id: 1,
      produtoId: 10,
      numeroLote: 'L01',
      quantidade: 50,
      validade: new Date('2027-01-01'),
      ativo: true,
      emInventario: false,
    };
    mockBatchRepository.findById.mockResolvedValue(batchMock);

    const enderecoRefrigerado: any = {
      id: 6,
      codigo: 'R-01-01',
      zona: 'R',
      tipoZona: 'REFRIGERADO',
      capacidade: 100,
      ocupado: 10,
      ativo: true,
    };
    mockAddressRepository.findById.mockResolvedValue(enderecoRefrigerado);

    const produtoPerecivel: any = {
      id: 10,
      sku: 'LEITE01',
      descricao: 'Leite',
      categoria: 'Laticínios',
      perecivel: true,
      tipoZonaRequerida: 'REFRIGERADO',
      custoMedio: 5,
      ativo: true,
    };
    mockProductRepository.findById.mockResolvedValue(produtoPerecivel);

    const movRequest: any = {
      tipo: 'ENTRADA',
      loteId: 1,
      quantidade: 5,
      motivo: 'Compra',
      enderecoOrigemId: null,
      enderecoDestinoId: 6,
      usuarioId: 1,
    };

    mockMovementRepository.create.mockResolvedValue({
      id: 300,
      criadoEm: new Date(),
      hash: 'h',
      previousHash: null,
      ...movRequest,
    });

    const result = await useCase.execute(movRequest);
    expect(result.id).toBe(300);
  });

  describe('T-003 — Concorrência, ocupação atômica e RN-TRV-002 em INVENTARIO/AJUSTE', () => {
    let typedUseCase: RegisterMovementUseCase;
    let typedBatchRepo: jest.Mocked<IBatchRepository>;
    let typedMovRepo: jest.Mocked<IMovementRepository>;
    let typedAddrRepo: jest.Mocked<IAddressRepository>;
    let typedProdRepo: jest.Mocked<IProductRepository>;
    let typedLockForUpdate: jest.Mock<Promise<void>, [string, number | string]>;

    type EnderecoRecord = NonNullable<
      Awaited<ReturnType<IAddressRepository['findById']>>
    >;
    type ProdutoRecord = NonNullable<
      Awaited<ReturnType<IProductRepository['findById']>>
    >;

    const makeLote = (overrides: Partial<Lote> = {}): Lote => ({
      id: 1,
      numeroLote: 'LOTE-T003',
      produtoId: 10,
      quantidade: 10,
      validade: null,
      ativo: true,
      emInventario: false,
      notaFiscalId: null,
      evidenciaUrl: null,
      ...overrides,
    });

    const makeEndereco = (
      overrides: Partial<EnderecoRecord> = {},
    ): EnderecoRecord => ({
      id: 5,
      codigo: 'A-01-01',
      zona: 'A',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 0,
      ativo: true,
      bloqueado: false,
      ...overrides,
    });

    const makeProduto = (
      overrides: Partial<ProdutoRecord> = {},
    ): ProdutoRecord => ({
      id: 10,
      sku: 'SKU-T003',
      descricao: 'Produto T-003',
      categoria: 'Teste',
      perecivel: false,
      tipoZonaRequerida: 'SECO',
      custoMedio: 10,
      ativo: true,
      curvaAbc: 'A',
      ...overrides,
    });

    const makeMovOutput = (
      input: Omit<Movimentacao, 'id' | 'criadoEm' | 'hash' | 'previousHash'>,
    ): Movimentacao => ({
      id: 900,
      criadoEm: new Date('2026-01-01T00:00:00.000Z'),
      hash: 'hash-t003',
      previousHash: null,
      ...input,
    });

    beforeEach(() => {
      typedBatchRepo = {
        create: jest.fn(),
        findById: jest.fn(),
        findAvailableByProduct: jest.fn(),
        updateQuantidade: jest.fn(),
        updateQuantidadeDelta: jest.fn(),
        updateInventarioStatus: jest.fn(),
        countByNotaFiscal: jest.fn(),
        getDeadStockKpi: jest.fn(),
        findExpiring: jest.fn(),
        findActiveWithBalance: jest.fn(),
        findByNumeroLote: jest.fn(),
      };
      typedMovRepo = {
        create: jest.fn(),
        findByLote: jest.fn(),
        findAllOrdered: jest.fn(),
        findPaginatedOrdered: jest.fn(),
        countAll: jest.fn(),
        getMovementQuantitiesByProduct: jest.fn(),
        purgeBefore: jest.fn(),
        findAllocationByLote: jest.fn(),
      };
      typedAddrRepo = {
        create: jest.fn(),
        findById: jest.fn(),
        findByCodigo: jest.fn(),
        findAvailableByZona: jest.fn(),
        disable: jest.fn(),
        updateOcupacao: jest.fn(),
        updateOcupacaoDelta: jest.fn(),
        findAll: jest.fn(),
        bloquear: jest.fn(),
        desbloquear: jest.fn(),
        aggregateOccupationByZone: jest.fn(),
      };
      typedProdRepo = {
        create: jest.fn(),
        findById: jest.fn(),
        findBySku: jest.fn(),
        updateCustoMedio: jest.fn(),
        updateCurvaAbc: jest.fn(),
        disable: jest.fn(),
        findAll: jest.fn(),
        getRupturesKpi: jest.fn(),
      };
      typedLockForUpdate = jest
        .fn<Promise<void>, [string, number | string]>()
        .mockResolvedValue(undefined);

      const typedUnitOfWork = {
        execute: jest
          .fn()
          .mockImplementation(
            async <T>(
              cb: (ctx: {
                loteRepository: IBatchRepository;
                movementRepository: IMovementRepository;
                addressRepository: IAddressRepository;
                produtoRepository: IProductRepository;
                lockForUpdate: (
                  table: string,
                  id: number | string,
                ) => Promise<void>;
              }) => Promise<T>,
            ): Promise<T> =>
              cb({
                loteRepository: typedBatchRepo,
                movementRepository: typedMovRepo,
                addressRepository: typedAddrRepo,
                produtoRepository: typedProdRepo,
                lockForUpdate: typedLockForUpdate,
              }),
          ),
      };

      typedUseCase = new RegisterMovementUseCase(
        typedBatchRepo,
        typedMovRepo,
        typedAddrRepo,
        typedProdRepo,
        typedUnitOfWork as never,
      );
    });

    it('(a) INVENTARIO e AJUSTE devem bloquear saldo negativo (10 e -11 -> RN-TRV-002) e aprovar fronteira exata (10 e -10 -> 0)', async () => {
      for (const tipo of ['INVENTARIO', 'AJUSTE'] as const) {
        jest.clearAllMocks();
        typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 10 }));

        let erro: unknown;
        try {
          await typedUseCase.execute({
            tipo,
            loteId: 1,
            quantidade: -11,
            motivo: `Teste negativo ${tipo}`,
            enderecoOrigemId: null,
            enderecoDestinoId: null,
            usuarioId: 1,
          });
        } catch (e: unknown) {
          erro = e;
        }

        expect(erro).toBeInstanceOf(DomainException);
        expect((erro as Error).message).toContain('RN-TRV-002');
        expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
        expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
        expect(typedMovRepo.create.mock.calls).toHaveLength(0);

        jest.clearAllMocks();
        typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 10 }));
        typedBatchRepo.updateQuantidadeDelta.mockResolvedValue(
          makeLote({ quantidade: 0 }),
        );
        const inputZero = {
          tipo,
          loteId: 1,
          quantidade: -10,
          motivo: `Fronteira zero ${tipo}`,
          enderecoOrigemId: null,
          enderecoDestinoId: null,
          usuarioId: 1,
        };
        typedMovRepo.create.mockResolvedValue(makeMovOutput(inputZero));

        const res = await typedUseCase.execute(inputZero);
        expect(res.id).toBe(900);
        expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toEqual([
          [1, -10],
        ]);
        expect(typedMovRepo.create.mock.calls).toHaveLength(1);
      }
    });

    it('(b) ordem estrita anti-deadlock (Lote 1 -> Endereco 5 -> Endereco 20) e bloqueio RN-MOV-001 quando origem === destino', async () => {
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedBatchRepo.updateQuantidadeDelta.mockResolvedValue(
        makeLote({ quantidade: 60 }),
      );
      typedAddrRepo.findById.mockImplementation((id: number) =>
        Promise.resolve(
          id === 20
            ? makeEndereco({ id: 20, codigo: 'E-20', ocupado: 40 })
            : makeEndereco({ id: 5, codigo: 'E-05', ocupado: 20 }),
        ),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(makeEndereco());
      typedProdRepo.findById.mockResolvedValue(makeProduto());

      const input = {
        tipo: 'ENTRADA',
        loteId: 1,
        quantidade: 10,
        motivo: 'Transferência ordenada',
        enderecoOrigemId: 20,
        enderecoDestinoId: 5,
        usuarioId: 1,
      };
      typedMovRepo.create.mockResolvedValue(makeMovOutput(input));

      await typedUseCase.execute(input);

      expect(typedLockForUpdate.mock.calls).toEqual([
        ['Lote', 1],
        ['Endereco', 5],
        ['Endereco', 20],
      ]);

      const lockLoteOrder = typedLockForUpdate.mock.invocationCallOrder[0];
      const lockEnd5Order = typedLockForUpdate.mock.invocationCallOrder[1];
      const lockEnd20Order = typedLockForUpdate.mock.invocationCallOrder[2];
      const updateLoteOrder =
        typedBatchRepo.updateQuantidadeDelta.mock.invocationCallOrder[0];
      const updateEndOrigemOrder =
        typedAddrRepo.updateOcupacaoDelta.mock.invocationCallOrder[0];
      const updateEndDestinoOrder =
        typedAddrRepo.updateOcupacaoDelta.mock.invocationCallOrder[1];
      const createMovOrder = typedMovRepo.create.mock.invocationCallOrder[0];

      expect(lockLoteOrder).toBeLessThan(lockEnd5Order);
      expect(lockEnd5Order).toBeLessThan(lockEnd20Order);
      expect(lockEnd20Order).toBeLessThan(updateLoteOrder);
      expect(updateLoteOrder).toBeLessThan(updateEndOrigemOrder);
      expect(updateEndOrigemOrder).toBeLessThan(updateEndDestinoOrder);
      expect(updateEndDestinoOrder).toBeLessThan(createMovOrder);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toEqual([
        [20, -10],
        [5, 10],
      ]);

      let erroMesmoEnd: unknown;
      try {
        await typedUseCase.execute({
          ...input,
          enderecoOrigemId: 5,
          enderecoDestinoId: 5,
        });
      } catch (e: unknown) {
        erroMesmoEnd = e;
      }
      expect(erroMesmoEnd).toBeInstanceOf(DomainException);
      expect((erroMesmoEnd as Error).message).toContain('RN-MOV-001');
    });

    it('(c) TOCTOU capacidade em ENTRADA (80 antes -> 95 pós-lock, cap 100, qtd 10 -> RN-ARM-001) e fronteira 90+10=100 passando', async () => {
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedProdRepo.findById.mockResolvedValue(makeProduto());
      typedAddrRepo.findById
        .mockResolvedValueOnce(
          makeEndereco({ id: 5, capacidade: 100, ocupado: 80 }),
        )
        .mockResolvedValueOnce(
          makeEndereco({ id: 5, capacidade: 100, ocupado: 95 }),
        );

      let erro: unknown;
      try {
        await typedUseCase.execute({
          tipo: 'ENTRADA',
          loteId: 1,
          quantidade: 10,
          motivo: 'TOCTOU capacidade',
          enderecoOrigemId: null,
          enderecoDestinoId: 5,
          usuarioId: 1,
        });
      } catch (e: unknown) {
        erro = e;
      }

      expect(erro).toBeInstanceOf(DomainException);
      expect((erro as Error).message).toContain('RN-ARM-001');
      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovRepo.create.mock.calls).toHaveLength(0);

      jest.clearAllMocks();
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedBatchRepo.updateQuantidadeDelta.mockResolvedValue(
        makeLote({ quantidade: 60 }),
      );
      typedProdRepo.findById.mockResolvedValue(makeProduto());
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 100, ocupado: 90 }),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 100, ocupado: 100 }),
      );
      const inputFronteira = {
        tipo: 'ENTRADA',
        loteId: 1,
        quantidade: 10,
        motivo: 'Fronteira exata 100',
        enderecoOrigemId: null,
        enderecoDestinoId: 5,
        usuarioId: 1,
      };
      typedMovRepo.create.mockResolvedValue(makeMovOutput(inputFronteira));

      const res = await typedUseCase.execute(inputFronteira);
      expect(res.id).toBe(900);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toEqual([[5, 10]]);
    });

    it('(d) ocupação negativa em SAIDA (lote 50, origem ocupado 5, SAIDA 10 -> RN-ARM-001) e enderecoOrigemId inexistente (NotFoundException)', async () => {
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ id: 10, codigo: 'ORIG-10', ocupado: 5 }),
      );

      let erroNegativo: unknown;
      try {
        await typedUseCase.execute({
          tipo: 'SAIDA',
          loteId: 1,
          quantidade: 10,
          motivo: 'Saída excedendo ocupação do endereço',
          enderecoOrigemId: 10,
          enderecoDestinoId: null,
          usuarioId: 1,
        });
      } catch (e: unknown) {
        erroNegativo = e;
      }

      expect(erroNegativo).toBeInstanceOf(DomainException);
      expect((erroNegativo as Error).message).toContain('RN-ARM-001');
      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovRepo.create.mock.calls).toHaveLength(0);

      jest.clearAllMocks();
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedAddrRepo.findById.mockResolvedValue(null);

      let erroInexistente: unknown;
      try {
        await typedUseCase.execute({
          tipo: 'SAIDA',
          loteId: 1,
          quantidade: 5,
          motivo: 'Origem inexistente',
          enderecoOrigemId: 999,
          enderecoDestinoId: null,
          usuarioId: 1,
        });
      } catch (e: unknown) {
        erroInexistente = e;
      }

      expect(erroInexistente).toBeInstanceOf(NotFoundException);
    });

    it('(e) TOCTOU RN-INV-006 e ativo === false pós-lock (lote.emInventario, endereco.bloqueado e ativo:false) devem lançar DomainException sem mutações', async () => {
      // 1. lote.emInventario false -> true pós-lock
      typedBatchRepo.findById
        .mockResolvedValueOnce(
          makeLote({ quantidade: 50, emInventario: false }),
        )
        .mockResolvedValueOnce(
          makeLote({ quantidade: 50, emInventario: true }),
        );
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ id: 5, ocupado: 10 }),
      );
      typedProdRepo.findById.mockResolvedValue(makeProduto());

      let erroLoteInv: unknown;
      try {
        await typedUseCase.execute({
          tipo: 'ENTRADA',
          loteId: 1,
          quantidade: 5,
          motivo: 'TOCTOU lote emInventario',
          enderecoOrigemId: null,
          enderecoDestinoId: 5,
          usuarioId: 1,
        });
      } catch (e: unknown) {
        erroLoteInv = e;
      }
      expect(erroLoteInv).toBeInstanceOf(DomainException);
      expect((erroLoteInv as Error).message).toContain('RN-INV-006');
      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovRepo.create.mock.calls).toHaveLength(0);

      // 2. endereco.bloqueado false -> true pós-lock
      jest.clearAllMocks();
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedAddrRepo.findById
        .mockResolvedValueOnce(makeEndereco({ id: 5, bloqueado: false }))
        .mockResolvedValueOnce(makeEndereco({ id: 5, bloqueado: true }));
      typedProdRepo.findById.mockResolvedValue(makeProduto());

      let erroEndBloq: unknown;
      try {
        await typedUseCase.execute({
          tipo: 'ENTRADA',
          loteId: 1,
          quantidade: 5,
          motivo: 'TOCTOU endereço bloqueado',
          enderecoOrigemId: null,
          enderecoDestinoId: 5,
          usuarioId: 1,
        });
      } catch (e: unknown) {
        erroEndBloq = e;
      }
      expect(erroEndBloq).toBeInstanceOf(DomainException);
      expect((erroEndBloq as Error).message).toContain('RN-INV-006');
      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovRepo.create.mock.calls).toHaveLength(0);

      // 3. lote.ativo true -> false pós-lock
      jest.clearAllMocks();
      typedBatchRepo.findById
        .mockResolvedValueOnce(makeLote({ quantidade: 50, ativo: true }))
        .mockResolvedValueOnce(makeLote({ quantidade: 50, ativo: false }));
      typedAddrRepo.findById.mockResolvedValue(makeEndereco({ id: 5 }));
      typedProdRepo.findById.mockResolvedValue(makeProduto());

      let erroLoteInativo: unknown;
      try {
        await typedUseCase.execute({
          tipo: 'ENTRADA',
          loteId: 1,
          quantidade: 5,
          motivo: 'TOCTOU lote inativo',
          enderecoOrigemId: null,
          enderecoDestinoId: 5,
          usuarioId: 1,
        });
      } catch (e: unknown) {
        erroLoteInativo = e;
      }
      expect(erroLoteInativo).toBeInstanceOf(DomainException);
      expect(typedBatchRepo.updateQuantidadeDelta.mock.calls).toHaveLength(0);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovRepo.create.mock.calls).toHaveLength(0);
    });

    it('T-027: deve movimentar quantidades decimais em kg (12.5, 0.25, 1.375) e bloquear RN-TRV-002 em saldo negativo fracionario', async () => {
      // 1. ENTRADA decimal de 12.5 kg em endereço com capacidade 15 kg e ocupado 2.25 kg
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 0.25 }));
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 15, ocupado: 2.25 }),
      );
      typedProdRepo.findById.mockResolvedValue(makeProduto());
      typedBatchRepo.updateQuantidadeDelta.mockResolvedValue(
        makeLote({ quantidade: 12.75 }),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 15, ocupado: 14.75 }),
      );
      typedMovRepo.create.mockImplementation(async (input) =>
        makeMovOutput(input),
      );

      const entradaRes = await typedUseCase.execute({
        tipo: 'ENTRADA',
        loteId: 1,
        quantidade: 12.5,
        motivo: 'Entrada pigmento fracionado',
        enderecoOrigemId: null,
        enderecoDestinoId: 5,
        usuarioId: 1,
      });

      expect(entradaRes.quantidade).toBe(12.5);
      expect(typedBatchRepo.updateQuantidadeDelta).toHaveBeenCalledWith(1, 12.5);
      expect(typedAddrRepo.updateOcupacaoDelta).toHaveBeenCalledWith(5, 12.5);

      // 2. SAIDA decimal de 1.375 kg deixando saldo exato 0 (1.375 - 1.375 = 0)
      jest.clearAllMocks();
      typedBatchRepo.findById.mockResolvedValue(
        makeLote({ quantidade: 1.375 }),
      );
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 15, ocupado: 1.375 }),
      );
      typedBatchRepo.updateQuantidadeDelta.mockResolvedValue(
        makeLote({ quantidade: 0 }),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 15, ocupado: 0 }),
      );
      typedMovRepo.create.mockImplementation(async (input) =>
        makeMovOutput(input),
      );

      await typedUseCase.execute({
        tipo: 'SAIDA',
        loteId: 1,
        quantidade: 1.375,
        motivo: 'Saida exata de pigmento',
        enderecoOrigemId: 5,
        enderecoDestinoId: null,
        usuarioId: 1,
      });

      expect(typedBatchRepo.updateQuantidadeDelta).toHaveBeenCalledWith(
        1,
        -1.375,
      );
      expect(typedAddrRepo.updateOcupacaoDelta).toHaveBeenCalledWith(5, -1.375);

      // 3. RN-TRV-002: SAIDA decimal que excede saldo em 0.001 kg (1.375 - 1.376 < 0)
      jest.clearAllMocks();
      typedBatchRepo.findById.mockResolvedValue(
        makeLote({ quantidade: 1.375 }),
      );

      await expect(
        typedUseCase.execute({
          tipo: 'SAIDA',
          loteId: 1,
          quantidade: 1.376,
          motivo: 'Tentativa saldo negativo fracionario',
          enderecoOrigemId: 5,
          enderecoDestinoId: null,
          usuarioId: 1,
        }),
      ).rejects.toThrow(/RN-TRV-002/);
      expect(typedBatchRepo.updateQuantidadeDelta).not.toHaveBeenCalled();
    });
  });
});
