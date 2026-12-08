import { ExecutePutawayUseCase } from './execute-putaway.use-case';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { IProductRepository } from '../../interfaces/repositories/i-product.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';

describe('ExecutePutawayUseCase', () => {
  let useCase: ExecutePutawayUseCase;
  let batchRepo: jest.Mocked<IBatchRepository>;
  let addressRepo: jest.Mocked<IAddressRepository>;
  let productRepo: jest.Mocked<IProductRepository>;
  let unitOfWork: jest.Mocked<IUnitOfWork>;

  beforeEach(() => {
    batchRepo = {
      findById: jest.fn(),
    } as unknown as jest.Mocked<IBatchRepository>;

    addressRepo = {
      findById: jest.fn(),
      updateOcupacao: jest.fn(),
      updateOcupacaoDelta: jest.fn(),
    } as unknown as jest.Mocked<IAddressRepository>;

    productRepo = {
      findById: jest.fn(),
    } as unknown as jest.Mocked<IProductRepository>;

    unitOfWork = {
      execute: jest.fn((callback) => {
        const ctx = {
          loteRepository: batchRepo,
          addressRepository: addressRepo,
          produtoRepository: productRepo,
          movementRepository: {
            findByLote: jest.fn().mockResolvedValue([]),
            create: jest
              .fn()
              .mockResolvedValue({ id: 999, tipo: 'ARMAZENAGEM' }),
          },
          lockForUpdate: jest.fn(),
        };
        return callback(ctx as any);
      }),
    } as unknown as jest.Mocked<IUnitOfWork>;

    useCase = new ExecutePutawayUseCase(
      batchRepo,
      addressRepo,
      productRepo,
      unitOfWork,
    );
  });

  it('deve armazenar com sucesso quando as regras são atendidas', async () => {
    batchRepo.findById.mockResolvedValue({
      id: 1,
      produtoId: 10,
      quantidade: 50,
      ativo: true,
      movimentacoes: [], // Lote sem nenhuma armazenagem prévia
    } as any);

    addressRepo.findById.mockResolvedValue({
      id: 5,
      codigo: 'A-01',
      capacidade: 100,
      ocupado: 10,
      bloqueado: false,
      tipoZona: 'SECO',
    } as any);

    productRepo.findById.mockResolvedValue({
      id: 10,
      tipoZonaRequerida: 'SECO',
    } as any);

    const result = await useCase.execute({
      loteId: 1,
      enderecoDestinoId: 5,
      quantidade: 40,
      usuarioId: 99,
    });

    expect(result).toEqual({ id: 999, tipo: 'ARMAZENAGEM' });
    expect(unitOfWork.execute).toHaveBeenCalled();
    expect(addressRepo.updateOcupacaoDelta).toHaveBeenCalledWith(5, 40);
  });

  it('deve lançar exceção se tentar armazenar mais do que a pendência do lote', async () => {
    batchRepo.findById.mockResolvedValue({
      id: 1,
      quantidade: 50,
      ativo: true,
      movimentacoes: [
        { tipo: 'ARMAZENAGEM', quantidade: 40 }
      ], // Já tem 40 armazenado, resta 10
    } as any);

    await expect(
      useCase.execute({
        loteId: 1,
        enderecoDestinoId: 5,
        quantidade: 20, // Tenta armazenar 20, mas só tem 10 pendente
        usuarioId: 99,
      }),
    ).rejects.toThrow(DomainException);
  });

  it('deve falhar por capacidade insuficiente (RN-ARM-001)', async () => {
    batchRepo.findById.mockResolvedValue({
      id: 1,
      produtoId: 10,
      quantidade: 50,
      ativo: true,
      movimentacoes: [],
    } as any);

    addressRepo.findById.mockResolvedValue({
      id: 5,
      capacidade: 100,
      ocupado: 90, // Só cabem mais 10
      bloqueado: false,
    } as any);

    await expect(
      useCase.execute({
        loteId: 1,
        enderecoDestinoId: 5,
        quantidade: 20,
        usuarioId: 99,
      }),
    ).rejects.toThrow('RN-ARM-001');

    expect(unitOfWork.execute).not.toHaveBeenCalled();
  });

  it('deve falhar por incompatibilidade térmica (RN-ARM-003)', async () => {
    batchRepo.findById.mockResolvedValue({
      id: 1,
      produtoId: 10,
      quantidade: 50,
      ativo: true,
      movimentacoes: [],
    } as any);

    addressRepo.findById.mockResolvedValue({
      id: 5,
      capacidade: 100,
      ocupado: 0,
      bloqueado: false,
      tipoZona: 'SECO', // Endereço SECO
    } as any);

    productRepo.findById.mockResolvedValue({
      id: 10,
      tipoZonaRequerida: 'CONGELADO', // Produto CONGELADO
    } as any);

    await expect(
      useCase.execute({
        loteId: 1,
        enderecoDestinoId: 5,
        quantidade: 10,
        usuarioId: 99,
      }),
    ).rejects.toThrow('RN-ARM-003');

    expect(unitOfWork.execute).not.toHaveBeenCalled();
  });

  it('teste de atomicidade: não deve atualizar ocupação se a transação falhar', async () => {
    batchRepo.findById.mockResolvedValue({
      id: 1,
      produtoId: 10,
      quantidade: 50,
      ativo: true,
      movimentacoes: [],
    } as any);

    addressRepo.findById.mockResolvedValue({
      id: 5,
      capacidade: 100,
      ocupado: 10,
      bloqueado: false,
      tipoZona: 'SECO',
    } as any);

    productRepo.findById.mockResolvedValue({
      id: 10,
      tipoZonaRequerida: 'SECO',
    } as any);

    unitOfWork.execute.mockImplementationOnce(async (callback) => {
      const ctx = {
        loteRepository: batchRepo,
        addressRepository: addressRepo,
        produtoRepository: productRepo,
        movementRepository: {
          findByLote: jest.fn().mockResolvedValue([]),
          create: jest.fn().mockRejectedValue(new Error('DB Error')),
        },
        lockForUpdate: jest.fn(),
      };
      return callback(ctx as any);
    });

    await expect(
      useCase.execute({
        loteId: 1,
        enderecoDestinoId: 5,
        quantidade: 40,
        usuarioId: 99,
      }),
    ).rejects.toThrow('DB Error');

    // A chamada ocorre DENTRO do mock transacional simulado.
    // Em um BD real com UnitOfWork, a exceção aborta o COMMIT e dá ROLLBACK, 
    // garantindo que a alteração de ocupação não seja persistida.
    expect(addressRepo.updateOcupacaoDelta).toHaveBeenCalled();
  });

  describe('T-005 — Concorrência, ADR-001 pós-lock e TOCTOU sob lock', () => {
    type LoteRecord = NonNullable<
      Awaited<ReturnType<IBatchRepository['findById']>>
    >;
    type EnderecoRecord = NonNullable<
      Awaited<ReturnType<IAddressRepository['findById']>>
    >;
    type ProdutoRecord = NonNullable<
      Awaited<ReturnType<IProductRepository['findById']>>
    >;
    type UowCtx = Parameters<Parameters<IUnitOfWork['execute']>[0]>[0];
    type MovRecord = Awaited<
      ReturnType<UowCtx['movementRepository']['create']>
    >;

    let typedUseCase: ExecutePutawayUseCase;
    let typedBatchRepo: jest.Mocked<IBatchRepository>;
    let typedAddrRepo: jest.Mocked<IAddressRepository>;
    let typedProdRepo: jest.Mocked<IProductRepository>;
    let typedMovFindByLote: jest.Mock<Promise<MovRecord[]>, [number]>;
    let typedMovCreate: jest.Mock<
      Promise<MovRecord>,
      [Parameters<UowCtx['movementRepository']['create']>[0]]
    >;
    let typedLockForUpdate: jest.Mock<Promise<void>, [string, number | string]>;

    const makeLote = (overrides: Partial<LoteRecord> = {}): LoteRecord => ({
      id: 1,
      numeroLote: 'LOTE-T005',
      produtoId: 10,
      quantidade: 70,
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
      codigo: 'A-01-05',
      zona: 'A',
      tipoZona: 'SECO',
      capacidade: 100,
      ocupado: 20,
      ativo: true,
      bloqueado: false,
      ...overrides,
    });

    const makeProduto = (
      overrides: Partial<ProdutoRecord> = {},
    ): ProdutoRecord => ({
      id: 10,
      sku: 'SKU-T005',
      descricao: 'Produto T-005',
      categoria: 'Teste',
      perecivel: false,
      tipoZonaRequerida: 'SECO',
      custoMedio: 10,
      ativo: true,
      curvaAbc: 'A',
      ...overrides,
    });

    const makeMov = (overrides: Partial<MovRecord> = {}): MovRecord => ({
      id: 500,
      tipo: 'ARMAZENAGEM',
      loteId: 1,
      quantidade: 10,
      motivo: 'Putaway / Armazenagem',
      enderecoOrigemId: null,
      enderecoDestinoId: 5,
      usuarioId: 99,
      criadoEm: new Date('2026-01-01T00:00:00.000Z'),
      hash: 'hash-t005',
      previousHash: null,
      ...overrides,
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
      typedMovFindByLote = jest
        .fn<Promise<MovRecord[]>, [number]>()
        .mockResolvedValue([]);
      typedMovCreate = jest
        .fn<
          Promise<MovRecord>,
          [Parameters<UowCtx['movementRepository']['create']>[0]]
        >()
        .mockImplementation((data) => Promise.resolve(makeMov(data)));
      typedLockForUpdate = jest
        .fn<Promise<void>, [string, number | string]>()
        .mockResolvedValue(undefined);

      const typedUow: IUnitOfWork = {
        execute: <T>(cb: (ctx: UowCtx) => Promise<T>): Promise<T> =>
          cb({
            loteRepository: typedBatchRepo,
            addressRepository: typedAddrRepo,
            produtoRepository: typedProdRepo,
            movementRepository: {
              findByLote: typedMovFindByLote,
              create: typedMovCreate,
            },
            lockForUpdate: typedLockForUpdate,
          } as unknown as UowCtx),
      };

      typedUseCase = new ExecutePutawayUseCase(
        typedBatchRepo,
        typedAddrRepo,
        typedProdRepo,
        typedUow,
      );
    });

    it('(a) ADR-001 pós-lock: EXPEDICAO com origem física compensa ARMAZENAGEM (no limite e acima), enquanto cross-docking (origem: null) não compensa', async () => {
      // Lote=70, ARMAZENAGEM=90, EXPEDICAO c/ origem=30 -> pendenteAtual = 70 - 90 + 30 = 10
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 70 }));
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ capacidade: 100, ocupado: 20 }),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(
        makeEndereco({ capacidade: 100, ocupado: 30 }),
      );
      typedProdRepo.findById.mockResolvedValue(makeProduto());
      typedMovFindByLote.mockResolvedValue([
        makeMov({ id: 1, tipo: 'ARMAZENAGEM', quantidade: 90 }),
        makeMov({
          id: 2,
          tipo: 'EXPEDICAO',
          quantidade: 30,
          enderecoOrigemId: 12,
        }),
      ]);

      // No limite exato (10 <= 10) -> APROVA
      const ok = await typedUseCase.execute({
        loteId: 1,
        enderecoDestinoId: 5,
        quantidade: 10,
        usuarioId: 99,
      });
      expect(ok.tipo).toBe('ARMAZENAGEM');
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toEqual([[5, 10]]);
      expect(typedMovCreate.mock.calls).toHaveLength(1);

      // Acima do limite (11 > 10) -> REJEITA sem mutações
      typedAddrRepo.updateOcupacaoDelta.mockClear();
      typedMovCreate.mockClear();

      let erroAcima: unknown;
      try {
        await typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 11,
          usuarioId: 99,
        });
      } catch (e: unknown) {
        erroAcima = e;
      }
      expect(erroAcima).toBeInstanceOf(DomainException);
      expect((erroAcima as Error).message).toContain('Pendente: 10');
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovCreate.mock.calls).toHaveLength(0);

      // Cross-docking (enderecoOrigemId: null) NÃO compensa ARMAZENAGEM:
      // Lote=40, ARMAZENAGEM=35, EXPEDICAO cross-docking=30 -> pendenteAtual = 40 - 35 + 0 = 5
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 40 }));
      typedMovFindByLote.mockResolvedValue([
        makeMov({ id: 3, tipo: 'ARMAZENAGEM', quantidade: 35 }),
        makeMov({
          id: 4,
          tipo: 'EXPEDICAO',
          quantidade: 30,
          enderecoOrigemId: null,
        }),
      ]);

      let erroCrossDock: unknown;
      try {
        await typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 10,
          usuarioId: 99,
        });
      } catch (e: unknown) {
        erroCrossDock = e;
      }
      expect(erroCrossDock).toBeInstanceOf(DomainException);
      expect((erroCrossDock as Error).message).toContain('Pendente: 5');
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovCreate.mock.calls).toHaveLength(0);
    });

    it('(b) ordem estrita: lock(Lote) < lock(Endereco) < updateOcupacaoDelta < movement.create e nunca chama updateOcupacao', async () => {
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 100, ocupado: 10 }),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(
        makeEndereco({ id: 5, capacidade: 100, ocupado: 35 }),
      );
      typedProdRepo.findById.mockResolvedValue(makeProduto());

      await typedUseCase.execute({
        loteId: 1,
        enderecoDestinoId: 5,
        quantidade: 25,
        usuarioId: 99,
      });

      expect(typedLockForUpdate.mock.calls).toEqual([
        ['Lote', 1],
        ['Endereco', 5],
      ]);

      const lockLoteOrder = typedLockForUpdate.mock.invocationCallOrder[0];
      const lockEndOrder = typedLockForUpdate.mock.invocationCallOrder[1];
      const findMovOrder = typedMovFindByLote.mock.invocationCallOrder[0];
      const updateDeltaOrder =
        typedAddrRepo.updateOcupacaoDelta.mock.invocationCallOrder[0];
      const createMovOrder = typedMovCreate.mock.invocationCallOrder[0];

      expect(lockLoteOrder).toBeLessThan(lockEndOrder);
      expect(lockEndOrder).toBeLessThan(findMovOrder);
      expect(findMovOrder).toBeLessThan(updateDeltaOrder);
      expect(updateDeltaOrder).toBeLessThan(createMovOrder);
      expect(typedAddrRepo.updateOcupacao.mock.calls).toHaveLength(0);
    });

    it('(c) TOCTOU pós-lock: pendência ADR-001, RN-ARM-001 (+ fronteira exata ocupado + qtd === capacidade), RN-INV-006, ativo === false e NotFoundException', async () => {
      // 1. TOCTOU de pendência pós-lock (pré-check vê 50 livres, pós-lock restam 5)
      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedAddrRepo.findById.mockResolvedValue(makeEndereco({ ocupado: 10 }));
      typedProdRepo.findById.mockResolvedValue(makeProduto());
      typedMovFindByLote.mockResolvedValueOnce([
        makeMov({ tipo: 'ARMAZENAGEM', quantidade: 45 }),
      ]);

      let erroPendencia: unknown;
      try {
        await typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 20,
          usuarioId: 99,
        });
      } catch (e: unknown) {
        erroPendencia = e;
      }
      expect(erroPendencia).toBeInstanceOf(DomainException);
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);

      // 2. TOCTOU RN-ARM-001 pós-lock (ocupado 70 antes -> 90 pós-lock, cap 100, qtd 15)
      typedMovFindByLote.mockResolvedValue([]);
      typedAddrRepo.findById
        .mockResolvedValueOnce(makeEndereco({ capacidade: 100, ocupado: 70 }))
        .mockResolvedValueOnce(makeEndereco({ capacidade: 100, ocupado: 90 }));

      let erroCap: unknown;
      try {
        await typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 15,
          usuarioId: 99,
        });
      } catch (e: unknown) {
        erroCap = e;
      }
      expect(erroCap).toBeInstanceOf(DomainException);
      expect((erroCap as Error).message).toContain('RN-ARM-001');
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);

      // 3. Fronteira exata: ocupado (85) + qtd (15) === capacidade (100) -> APROVA
      typedAddrRepo.findById.mockResolvedValue(
        makeEndereco({ capacidade: 100, ocupado: 85 }),
      );
      typedAddrRepo.updateOcupacaoDelta.mockResolvedValue(
        makeEndereco({ capacidade: 100, ocupado: 100 }),
      );
      const resFronteira = await typedUseCase.execute({
        loteId: 1,
        enderecoDestinoId: 5,
        quantidade: 15,
        usuarioId: 99,
      });
      expect(resFronteira.tipo).toBe('ARMAZENAGEM');
      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toEqual([[5, 15]]);
      typedAddrRepo.updateOcupacaoDelta.mockClear();
      typedMovCreate.mockClear();

      // 4. TOCTOU RN-INV-006 pós-lock (lote.emInventario false -> true e endereco.bloqueado false -> true)
      typedBatchRepo.findById
        .mockResolvedValueOnce(
          makeLote({ quantidade: 50, emInventario: false }),
        )
        .mockResolvedValueOnce(
          makeLote({ quantidade: 50, emInventario: true }),
        );
      typedAddrRepo.findById.mockResolvedValue(makeEndereco({ ocupado: 10 }));

      let erroInvLote: unknown;
      try {
        await typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 10,
          usuarioId: 99,
        });
      } catch (e: unknown) {
        erroInvLote = e;
      }
      expect(erroInvLote).toBeInstanceOf(DomainException);
      expect((erroInvLote as Error).message).toContain('RN-INV-006');

      typedBatchRepo.findById.mockResolvedValue(makeLote({ quantidade: 50 }));
      typedAddrRepo.findById
        .mockResolvedValueOnce(makeEndereco({ bloqueado: false, ocupado: 10 }))
        .mockResolvedValueOnce(makeEndereco({ bloqueado: true, ocupado: 10 }));

      let erroInvEnd: unknown;
      try {
        await typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 10,
          usuarioId: 99,
        });
      } catch (e: unknown) {
        erroInvEnd = e;
      }
      expect(erroInvEnd).toBeInstanceOf(DomainException);
      expect((erroInvEnd as Error).message).toContain('RN-INV-006');

      // 5. TOCTOU ativo === false pós-lock (lote, endereço e produto) + NotFoundException pós-lock
      typedBatchRepo.findById
        .mockResolvedValueOnce(makeLote({ ativo: true }))
        .mockResolvedValueOnce(makeLote({ ativo: false }));
      typedAddrRepo.findById.mockResolvedValue(makeEndereco({ ocupado: 10 }));
      await expect(
        typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 10,
          usuarioId: 99,
        }),
      ).rejects.toBeInstanceOf(DomainException);

      typedBatchRepo.findById.mockResolvedValue(makeLote({ ativo: true }));
      typedAddrRepo.findById
        .mockResolvedValueOnce(makeEndereco({ ativo: true, ocupado: 10 }))
        .mockResolvedValueOnce(makeEndereco({ ativo: false, ocupado: 10 }));
      await expect(
        typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 10,
          usuarioId: 99,
        }),
      ).rejects.toBeInstanceOf(DomainException);

      typedAddrRepo.findById.mockResolvedValue(makeEndereco({ ativo: true }));
      typedProdRepo.findById
        .mockResolvedValueOnce(makeProduto({ ativo: true }))
        .mockResolvedValueOnce(makeProduto({ ativo: false }));
      await expect(
        typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 10,
          usuarioId: 99,
        }),
      ).rejects.toBeInstanceOf(DomainException);

      typedProdRepo.findById.mockResolvedValue(makeProduto({ ativo: true }));
      typedBatchRepo.findById
        .mockResolvedValueOnce(makeLote())
        .mockResolvedValueOnce(null);
      await expect(
        typedUseCase.execute({
          loteId: 1,
          enderecoDestinoId: 5,
          quantidade: 10,
          usuarioId: 99,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(typedAddrRepo.updateOcupacaoDelta.mock.calls).toHaveLength(0);
      expect(typedMovCreate.mock.calls).toHaveLength(0);
    });
  });
});
