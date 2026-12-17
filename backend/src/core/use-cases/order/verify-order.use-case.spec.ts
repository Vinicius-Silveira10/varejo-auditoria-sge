import { VerifyOrderUseCase } from './verify-order.use-case';
import { IOrderRepository } from '../../interfaces/repositories/i-order.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';

describe('VerifyOrderUseCase', () => {
  let useCase: VerifyOrderUseCase;
  let mockOrderRepo: jest.Mocked<IOrderRepository>;
  let mockUnitOfWork: jest.Mocked<IUnitOfWork>;

  beforeEach(() => {
    mockOrderRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
      updateConferentes: jest.fn(),
      findAll: jest.fn(),
      updateItemSeparado: jest.fn(),
      countPendingPicking: jest.fn(),
      findByStatus: jest.fn(),
    };

    mockUnitOfWork = {
      execute: jest.fn().mockImplementation(async (callback) => {
        return await callback({
          orderRepository: mockOrderRepo,
          lockForUpdate: jest.fn(),
        });
      }),
    };

    useCase = new VerifyOrderUseCase(mockOrderRepo, mockUnitOfWork);
  });

  it('deve conferir pedido de valor normal com apenas 1 conferente', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 1,
      valorTotal: 5000,
      status: 'SEPARACAO',
      itens: [],
    } as any);

    mockOrderRepo.updateConferentes.mockResolvedValue({
      id: 1,
      status: 'CONFERIDO',
      conferente1Id: 10,
      conferente2Id: null,
    } as any);

    const result = await useCase.execute({ pedidoId: 1, conferente1Id: 10 });

    expect(result.status).toBe('CONFERIDO');
    expect(mockOrderRepo.updateConferentes).toHaveBeenCalledWith(
      1,
      10,
      undefined,
    );
  });

  it('deve exigir 2 conferentes se pedido for de alto valor (RN-EXP-003)', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 2,
      valorTotal: 15000,
      status: 'SEPARACAO',
      itens: [],
    } as any);

    await expect(
      useCase.execute({ pedidoId: 2, conferente1Id: 10 }),
    ).rejects.toBeInstanceOf(DomainException);
    await expect(
      useCase.execute({ pedidoId: 2, conferente1Id: 10 }),
    ).rejects.toThrow(
      'RN-EXP-003: Pedidos de alto valor (>= 10000) exigem um segundo conferente',
    );

    expect(mockOrderRepo.updateConferentes).not.toHaveBeenCalled();
  });

  it('deve impedir que o segundo conferente seja a mesma pessoa do primeiro (SoD)', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 3,
      valorTotal: 20000,
      status: 'SEPARACAO',
      itens: [],
    } as any);

    await expect(
      useCase.execute({ pedidoId: 3, conferente1Id: 10, conferente2Id: 10 }),
    ).rejects.toBeInstanceOf(DomainException);
    await expect(
      useCase.execute({ pedidoId: 3, conferente1Id: 10, conferente2Id: 10 }),
    ).rejects.toThrow('não podem ser a mesma pessoa');

    expect(mockOrderRepo.updateConferentes).not.toHaveBeenCalled();
  });

  it('deve aprovar pedido de alto valor com 2 conferentes distintos', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 4,
      valorTotal: 10000,
      status: 'SEPARACAO',
      itens: [],
    } as any);

    mockOrderRepo.updateConferentes.mockResolvedValue({
      id: 4,
      status: 'CONFERIDO',
      conferente1Id: 10,
      conferente2Id: 20,
    } as any);

    const result = await useCase.execute({
      pedidoId: 4,
      conferente1Id: 10,
      conferente2Id: 20,
    });

    expect(result.status).toBe('CONFERIDO');
    expect(mockOrderRepo.updateConferentes).toHaveBeenCalledWith(4, 10, 20);
  });

  it('deve falhar se pedido nao for encontrado', async () => {
    mockOrderRepo.findById.mockResolvedValue(null);
    await expect(
      useCase.execute({ pedidoId: 99, conferente1Id: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      useCase.execute({ pedidoId: 99, conferente1Id: 1 }),
    ).rejects.toThrow('não encontrado');
  });

  it('deve falhar se pedido ja estiver conferido', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 5,
      valorTotal: 100,
      status: 'CONFERIDO',
      itens: [],
    } as any);

    await expect(
      useCase.execute({ pedidoId: 5, conferente1Id: 1 }),
    ).rejects.toBeInstanceOf(DomainException);
    await expect(
      useCase.execute({ pedidoId: 5, conferente1Id: 1 }),
    ).rejects.toThrow('já está com status CONFERIDO');
  });

  it('T-010: TOCTOU pós-lock deve adquirir lock PedidoExpedicao e barrar dupla conferência sem mutação', async () => {
    const lockMock = jest
      .fn<Promise<void>, [string, number]>()
      .mockResolvedValue(undefined);
    const updateConfMock = jest.fn();
    const findByIdMock = jest
      .fn()
      .mockResolvedValueOnce({
        id: 8,
        valorTotal: 500,
        status: 'SEPARACAO',
        itens: [],
      })
      .mockResolvedValueOnce({
        id: 8,
        valorTotal: 500,
        status: 'CONFERIDO',
        itens: [],
      });

    type UowCtx = Parameters<Parameters<IUnitOfWork['execute']>[0]>[0];
    const orderRepo = {
      findById: findByIdMock,
      updateConferentes: updateConfMock,
    } as unknown as IOrderRepository;
    const uow: IUnitOfWork = {
      execute: <T>(cb: (ctx: UowCtx) => Promise<T>): Promise<T> =>
        cb({
          orderRepository: orderRepo,
          lockForUpdate: lockMock,
        } as unknown as UowCtx),
    };

    const localUseCase = new VerifyOrderUseCase(orderRepo, uow);

    await expect(
      localUseCase.execute({ pedidoId: 8, conferente1Id: 10 }),
    ).rejects.toBeInstanceOf(DomainException);
    expect(lockMock.mock.calls).toEqual([['PedidoExpedicao', 8]]);
    expect(updateConfMock.mock.calls).toHaveLength(0);
  });

  describe('T-028: SINGLE_USER_MODE (fail-closed) na RN-EXP-003', () => {
    const originalSingleUserMode = process.env.SINGLE_USER_MODE;

    afterEach(() => {
      if (originalSingleUserMode === undefined) {
        delete process.env.SINGLE_USER_MODE;
      } else {
        process.env.SINGLE_USER_MODE = originalSingleUserMode;
      }
    });

    it('deve manter RN-EXP-003 ativa quando SINGLE_USER_MODE estiver indefinida', async () => {
      delete process.env.SINGLE_USER_MODE;
      mockOrderRepo.findById.mockResolvedValue({
        id: 21,
        valorTotal: 15000,
        status: 'SEPARACAO',
        itens: [],
      } as never);

      await expect(
        useCase.execute({ pedidoId: 21, conferente1Id: 10 }),
      ).rejects.toThrow(/RN-EXP-003/);
      expect(mockOrderRepo.updateConferentes).not.toHaveBeenCalled();
    });

    it('deve manter RN-EXP-003 ativa quando SINGLE_USER_MODE="false"', async () => {
      process.env.SINGLE_USER_MODE = 'false';
      mockOrderRepo.findById.mockResolvedValue({
        id: 22,
        valorTotal: 15000,
        status: 'SEPARACAO',
        itens: [],
      } as never);

      await expect(
        useCase.execute({
          pedidoId: 22,
          conferente1Id: 10,
          conferente2Id: 10,
        }),
      ).rejects.toThrow(/RN-EXP-003/);
      expect(mockOrderRepo.updateConferentes).not.toHaveBeenCalled();
    });

    it('deve permitir conferencia de alto valor com 1 conferente (ou conferente2Id igual) quando SINGLE_USER_MODE="true"', async () => {
      process.env.SINGLE_USER_MODE = 'true';
      mockOrderRepo.findById.mockResolvedValue({
        id: 23,
        valorTotal: 25000,
        status: 'SEPARACAO',
        itens: [],
      } as never);
      mockOrderRepo.updateConferentes.mockResolvedValue({
        id: 23,
        status: 'CONFERIDO',
        conferente1Id: 10,
        conferente2Id: null,
      } as never);

      const resSemSegundo = await useCase.execute({
        pedidoId: 23,
        conferente1Id: 10,
      });

      expect(resSemSegundo.status).toBe('CONFERIDO');
      expect(mockOrderRepo.updateConferentes).toHaveBeenCalledWith(
        23,
        10,
        undefined,
      );

      mockOrderRepo.updateConferentes.mockResolvedValue({
        id: 23,
        status: 'CONFERIDO',
        conferente1Id: 10,
        conferente2Id: 10,
      } as never);

      const resMesmoConferente = await useCase.execute({
        pedidoId: 23,
        conferente1Id: 10,
        conferente2Id: 10,
      });

      expect(resMesmoConferente.status).toBe('CONFERIDO');
      expect(mockOrderRepo.updateConferentes).toHaveBeenCalledWith(23, 10, 10);
    });
  });
});
