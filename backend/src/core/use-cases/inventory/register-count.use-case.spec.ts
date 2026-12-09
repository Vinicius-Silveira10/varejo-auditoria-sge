import { RegisterCountUseCase } from './register-count.use-case';
import { IInventoryCountRepository } from '../../interfaces/repositories/i-inventory-count.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { RequestAdjustmentUseCase } from '../adjustment/request-adjustment.use-case';
import { IAddressRepository } from '../../interfaces/repositories/i-address.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { ConflictException, NotFoundException } from '../../exceptions/domain.exception';

describe('RegisterCountUseCase', () => {
  let useCase: RegisterCountUseCase;
  let mockCountRepo: jest.Mocked<IInventoryCountRepository>;
  let mockBatchRepo: jest.Mocked<IBatchRepository>;
  let mockReqAdjUseCase: jest.Mocked<RequestAdjustmentUseCase>;
  let mockAddressRepo: jest.Mocked<IAddressRepository>;
  let mockMovementRepo: jest.Mocked<IMovementRepository>;
  let mockUnitOfWork: jest.Mocked<IUnitOfWork>;

  beforeEach(() => {
    mockCountRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      updateCount: jest.fn(),
      updateStatus: jest.fn(),
      findAllFinished: jest.fn(),
      findLatestFinishedByProduct: jest.fn(),
      aggregateAccuracyMetrics: jest.fn(),
      countRecounts: jest.fn(),
    };
    mockBatchRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findAvailableByProduct: jest.fn(),
      updateQuantidade: jest.fn(),
      updateInventarioStatus: jest.fn(),
      countByNotaFiscal: jest.fn(),
    } as any;
    mockReqAdjUseCase = {
      execute: jest.fn(),
    } as any;
    mockAddressRepo = {
      bloquear: jest.fn(),
      desbloquear: jest.fn().mockResolvedValue({} as any),
      findById: jest.fn(),
      findByCodigo: jest.fn(),
      create: jest.fn(),
      disable: jest.fn(),
      updateOcupacao: jest.fn(),
    } as any;
    mockMovementRepo = {
      findByLote: jest.fn().mockResolvedValue([]),
    } as any;
    mockUnitOfWork = {
      execute: jest.fn().mockImplementation(async (callback) => {
        return await callback({
          inventoryCountRepository: mockCountRepo,
          loteRepository: mockBatchRepo,
          addressRepository: mockAddressRepo,
          movementRepository: mockMovementRepo,
          lockForUpdate: jest.fn(),
        });
      }),
    };

    useCase = new RegisterCountUseCase(
      mockCountRepo,
      mockBatchRepo,
      mockReqAdjUseCase,
      mockAddressRepo,
      mockMovementRepo,
      mockUnitOfWork,
    );
  });

  it('deve concluir a contagem sem divergência e desbloquear o endereço e lote', async () => {
    mockCountRepo.findById.mockResolvedValue({
      id: 1,
      loteId: 10,
      quantidadeTeorica: 50,
      status: 'PENDENTE',
    } as any);
    mockMovementRepo.findByLote.mockResolvedValue([
      { id: 100, loteId: 10, enderecoDestinoId: 5, criadoEm: new Date() },
    ] as any);
    mockCountRepo.updateCount.mockResolvedValue({
      id: 1,
      status: 'CONCLUIDO',
    } as any);

    const result = await useCase.execute({
      contagemId: 1,
      quantidadeFisica: 50,
      usuarioId: 2,
    });

    expect(mockReqAdjUseCase.execute).not.toHaveBeenCalled();
    expect(mockCountRepo.updateCount).toHaveBeenCalledWith(1, 50, 'CONCLUIDO');
    expect(mockMovementRepo.findByLote).toHaveBeenCalledWith(10);
    expect(mockAddressRepo.desbloquear).toHaveBeenCalledWith(5);
    expect(mockBatchRepo.updateInventarioStatus).toHaveBeenCalledWith(
      10,
      false,
    );
    expect(result.ajusteSugerido).toBeNull();
    expect(result.recontagemExigida).toBe(false);
  });

  it('deve exigir recontagem se Δ > 0,5% e não for recontagem (RN-INV-002)', async () => {
    // Teórico = 200, Físico = 195 => Delta = -5 => |Δ%| = 2.5% > 0.5%
    mockCountRepo.findById.mockResolvedValue({
      id: 3,
      loteId: 20,
      quantidadeTeorica: 200,
      status: 'PENDENTE',
    } as any);
    mockCountRepo.updateCount.mockResolvedValue({
      id: 3,
      status: 'RECONTAGEM',
    } as any);

    const result = await useCase.execute({
      contagemId: 3,
      quantidadeFisica: 195,
      usuarioId: 2,
    });

    expect(result.recontagemExigida).toBe(true);
    expect(mockCountRepo.updateCount).toHaveBeenCalledWith(
      3,
      195,
      'RECONTAGEM',
    );
    // Lote e Endereço NÃO são desbloqueados quando recontagem é exigida
    expect(mockAddressRepo.desbloquear).not.toHaveBeenCalled();
    expect(mockBatchRepo.updateInventarioStatus).not.toHaveBeenCalled();
    // Ajuste NÃO é disparado ainda
    expect(mockReqAdjUseCase.execute).not.toHaveBeenCalled();
  });

  it('deve aceitar divergência > 0,5% se for recontagem confirmada (RN-INV-002)', async () => {
    // Mesma divergência de 2.5%, mas agora é recontagem
    mockCountRepo.findById.mockResolvedValue({
      id: 3,
      loteId: 20,
      quantidadeTeorica: 200,
      status: 'PENDENTE',
    } as any);
    mockMovementRepo.findByLote.mockResolvedValue([
      { id: 101, loteId: 20, enderecoDestinoId: 8, criadoEm: new Date() },
    ] as any);
    mockCountRepo.updateCount.mockResolvedValue({
      id: 3,
      status: 'DIVERGENTE',
    } as any);
    mockReqAdjUseCase.execute.mockResolvedValue({
      ajuste: { id: 99 },
      nivelAprovacaoExigido: 'GESTOR',
    } as any);

    const result = await useCase.execute({
      contagemId: 3,
      quantidadeFisica: 195,
      usuarioId: 2,
      isRecontagem: true,
    });

    expect(result.recontagemExigida).toBe(false);
    expect(mockCountRepo.updateCount).toHaveBeenCalledWith(
      3,
      195,
      'DIVERGENTE',
    );
    expect(mockAddressRepo.desbloquear).toHaveBeenCalledWith(8);
    expect(mockBatchRepo.updateInventarioStatus).toHaveBeenCalledWith(
      20,
      false,
    );
    expect(mockReqAdjUseCase.execute).toHaveBeenCalled();
  });

  it('deve registrar divergência pequena (≤ 0,5%) sem exigir recontagem', async () => {
    // Teórico = 1000, Físico = 997 => Delta = -3 => |Δ%| = 0.3% ≤ 0.5%
    mockCountRepo.findById.mockResolvedValue({
      id: 4,
      loteId: 30,
      quantidadeTeorica: 1000,
      status: 'PENDENTE',
    } as any);
    mockMovementRepo.findByLote.mockResolvedValue([
      { id: 102, loteId: 30, enderecoDestinoId: 12, criadoEm: new Date() },
    ] as any);
    mockCountRepo.updateCount.mockResolvedValue({
      id: 4,
      status: 'DIVERGENTE',
    } as any);
    mockReqAdjUseCase.execute.mockResolvedValue({ ajuste: { id: 50 } } as any);

    const result = await useCase.execute({
      contagemId: 4,
      quantidadeFisica: 997,
      usuarioId: 2,
    });

    expect(result.recontagemExigida).toBe(false);
    expect(mockCountRepo.updateCount).toHaveBeenCalledWith(
      4,
      997,
      'DIVERGENTE',
    );
    expect(mockAddressRepo.desbloquear).toHaveBeenCalledWith(12);
    expect(mockBatchRepo.updateInventarioStatus).toHaveBeenCalledWith(
      30,
      false,
    );
    expect(mockReqAdjUseCase.execute).toHaveBeenCalled();
  });

  it('deve falhar se contagem não for encontrada', async () => {
    mockCountRepo.findById.mockResolvedValue(null);
    await expect(
      useCase.execute({ contagemId: 99, quantidadeFisica: 10, usuarioId: 1 })
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      useCase.execute({ contagemId: 99, quantidadeFisica: 10, usuarioId: 1 })
    ).rejects.toThrow('Contagem não encontrada.');
  });

  it('deve falhar se contagem já estiver registrada', async () => {
    mockCountRepo.findById.mockResolvedValue({
      id: 1,
      loteId: 10,
      quantidadeTeorica: 50,
      status: 'CONCLUIDO',
    } as any);
    await expect(
      useCase.execute({ contagemId: 1, quantidadeFisica: 10, usuarioId: 1 })
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      useCase.execute({ contagemId: 1, quantidadeFisica: 10, usuarioId: 1 })
    ).rejects.toThrow('Esta contagem já foi registrada.');
  });

  it('T-010: deve respeitar ordem de locks ContagemInventario < Lote < Endereco e desbloquear antes do ajuste', async () => {
    const lockMock = jest
      .fn<Promise<void>, [string, number]>()
      .mockResolvedValue(undefined);
    const desbloquearMock = jest.fn().mockResolvedValue({});
    const updateInvMock = jest.fn().mockResolvedValue({});
    const updateCountMock = jest.fn().mockResolvedValue({
      id: 7,
      loteId: 10,
      quantidadeTeorica: 100,
      quantidadeFisica: 95,
      status: 'DIVERGENTE',
    });
    const reqAdjMock = jest.fn().mockResolvedValue({ ajuste: { id: 88 } });
    const findCountMock = jest.fn().mockResolvedValue({
      id: 7,
      loteId: 10,
      quantidadeTeorica: 100,
      status: 'PENDENTE',
    });
    const findMovMock = jest
      .fn()
      .mockResolvedValue([{ id: 1, loteId: 10, enderecoDestinoId: 5 }]);

    type UowCtx = Parameters<Parameters<IUnitOfWork['execute']>[0]>[0];
    const countRepo = {
      findById: findCountMock,
      updateCount: updateCountMock,
    } as unknown as IInventoryCountRepository;
    const batchRepo = {
      updateInventarioStatus: updateInvMock,
    } as unknown as IBatchRepository;
    const addrRepo = {
      desbloquear: desbloquearMock,
    } as unknown as IAddressRepository;
    const movRepo = {
      findByLote: findMovMock,
    } as unknown as IMovementRepository;
    const reqAdj = {
      execute: reqAdjMock,
    } as unknown as RequestAdjustmentUseCase;
    const uow: IUnitOfWork = {
      execute: <T>(cb: (ctx: UowCtx) => Promise<T>): Promise<T> =>
        cb({
          inventoryCountRepository: countRepo,
          loteRepository: batchRepo,
          addressRepository: addrRepo,
          movementRepository: movRepo,
          lockForUpdate: lockMock,
        } as unknown as UowCtx),
    };

    const localUseCase = new RegisterCountUseCase(
      countRepo,
      batchRepo,
      reqAdj,
      addrRepo,
      movRepo,
      uow,
    );

    await localUseCase.execute({
      contagemId: 7,
      quantidadeFisica: 95,
      usuarioId: 2,
      isRecontagem: true,
    });

    expect(lockMock.mock.calls).toEqual([
      ['ContagemInventario', 7],
      ['Lote', 10],
      ['Endereco', 5],
    ]);
    expect(desbloquearMock.mock.invocationCallOrder[0]).toBeLessThan(
      reqAdjMock.mock.invocationCallOrder[0],
    );
    expect(updateInvMock.mock.invocationCallOrder[0]).toBeLessThan(
      reqAdjMock.mock.invocationCallOrder[0],
    );
  });

  it('T-010: TOCTOU pós-lock deve lançar ConflictException sem mutações se contagem já tiver sido registrada', async () => {
    const lockMock = jest
      .fn<Promise<void>, [string, number]>()
      .mockResolvedValue(undefined);
    const updateCountMock = jest.fn();
    const desbloquearMock = jest.fn();
    const updateInvMock = jest.fn();
    const reqAdjMock = jest.fn();
    const findCountMock = jest
      .fn()
      .mockResolvedValueOnce({
        id: 7,
        loteId: 10,
        quantidadeTeorica: 100,
        status: 'PENDENTE',
      })
      .mockResolvedValueOnce({
        id: 7,
        loteId: 10,
        quantidadeTeorica: 100,
        status: 'CONCLUIDO',
      });

    type UowCtx = Parameters<Parameters<IUnitOfWork['execute']>[0]>[0];
    const countRepo = {
      findById: findCountMock,
      updateCount: updateCountMock,
    } as unknown as IInventoryCountRepository;
    const batchRepo = {
      updateInventarioStatus: updateInvMock,
    } as unknown as IBatchRepository;
    const addrRepo = {
      desbloquear: desbloquearMock,
    } as unknown as IAddressRepository;
    const movRepo = {
      findByLote: jest.fn(),
    } as unknown as IMovementRepository;
    const reqAdj = {
      execute: reqAdjMock,
    } as unknown as RequestAdjustmentUseCase;
    const uow: IUnitOfWork = {
      execute: <T>(cb: (ctx: UowCtx) => Promise<T>): Promise<T> =>
        cb({
          inventoryCountRepository: countRepo,
          loteRepository: batchRepo,
          addressRepository: addrRepo,
          movementRepository: movRepo,
          lockForUpdate: lockMock,
        } as unknown as UowCtx),
    };

    const localUseCase = new RegisterCountUseCase(
      countRepo,
      batchRepo,
      reqAdj,
      addrRepo,
      movRepo,
      uow,
    );

    await expect(
      localUseCase.execute({
        contagemId: 7,
        quantidadeFisica: 100,
        usuarioId: 2,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(updateCountMock.mock.calls).toHaveLength(0);
    expect(desbloquearMock.mock.calls).toHaveLength(0);
    expect(updateInvMock.mock.calls).toHaveLength(0);
    expect(reqAdjMock.mock.calls).toHaveLength(0);
  });
});
