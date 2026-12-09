import { CloseOrderUseCase } from './close-order.use-case';
import { IOrderRepository } from '../../interfaces/repositories/i-order.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import { DomainException, NotFoundException } from '../../exceptions/domain.exception';

describe('CloseOrderUseCase', () => {
  let useCase: CloseOrderUseCase;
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

    useCase = new CloseOrderUseCase(mockOrderRepo, mockUnitOfWork);
  });

  it('deve expedir o pedido se todos os itens foram separados corretamente', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 1,
      codigoPedido: 'PED-100',
      status: 'CONFERIDO',
      criadoEm: new Date(),
      atualizadoEm: new Date(),
      valorTotal: 0,
      conferente1Id: null,
      conferente2Id: null,
      itens: [
        {
          id: 1,
          pedidoId: 1,
          produtoId: 10,
          quantidadeSolicitada: 5,
          quantidadeSeparada: 5,
        },
        {
          id: 2,
          pedidoId: 1,
          produtoId: 20,
          quantidadeSolicitada: 10,
          quantidadeSeparada: 10,
        },
      ],
    });

    mockOrderRepo.updateStatus.mockResolvedValue({
      id: 1,
      codigoPedido: 'PED-100',
      status: 'EXPEDIDO',
      criadoEm: new Date(),
      atualizadoEm: new Date(),
      valorTotal: 0,
      conferente1Id: null,
      conferente2Id: null,
    } as any);

    const result = await useCase.execute(1);

    expect(mockOrderRepo.findById).toHaveBeenCalledWith(1);
    expect(mockOrderRepo.updateStatus).toHaveBeenCalledWith(1, 'EXPEDIDO');
    expect(result.status).toBe('EXPEDIDO');
  });

  it('deve bloquear a expedição se houver itens com separação incompleta (RN-EXP-002)', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 2,
      codigoPedido: 'PED-101',
      status: 'SEPARACAO',
      criadoEm: new Date(),
      atualizadoEm: new Date(),
      valorTotal: 0,
      conferente1Id: null,
      conferente2Id: null,
      itens: [
        {
          id: 1,
          pedidoId: 2,
          produtoId: 10,
          quantidadeSolicitada: 5,
          quantidadeSeparada: 5,
        },
        {
          id: 2,
          pedidoId: 2,
          produtoId: 20,
          quantidadeSolicitada: 10,
          quantidadeSeparada: 8,
        }, // Faltam 2
      ],
    });

    await expect(useCase.execute(2)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(2)).rejects.toThrow('RN-EXP-002');
    await expect(useCase.execute(2)).rejects.toThrow('Produto 20: falta 2');

    expect(mockOrderRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('deve falhar se o pedido não existir', async () => {
    mockOrderRepo.findById.mockResolvedValue(null);

    await expect(useCase.execute(99)).rejects.toBeInstanceOf(NotFoundException);
    await expect(useCase.execute(99)).rejects.toThrow('não encontrado');
    expect(mockOrderRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('deve falhar se o pedido já estiver expedido', async () => {
    mockOrderRepo.findById.mockResolvedValue({
      id: 3,
      codigoPedido: 'PED-102',
      status: 'EXPEDIDO',
      criadoEm: new Date(),
      atualizadoEm: new Date(),
      valorTotal: 0,
      conferente1Id: null,
      conferente2Id: null,
      itens: [],
    });

    await expect(useCase.execute(3)).rejects.toBeInstanceOf(DomainException);
    await expect(useCase.execute(3)).rejects.toThrow('já está expedido');
    expect(mockOrderRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('T-010: TOCTOU pós-lock deve adquirir lock PedidoExpedicao e barrar duplo fechamento sem mutação', async () => {
    const lockMock = jest
      .fn<Promise<void>, [string, number]>()
      .mockResolvedValue(undefined);
    const updateStatusMock = jest.fn();
    const findByIdMock = jest
      .fn()
      .mockResolvedValueOnce({
        id: 9,
        codigoPedido: 'PED-T010',
        status: 'CONFERIDO',
        criadoEm: new Date(),
        atualizadoEm: new Date(),
        valorTotal: 100,
        conferente1Id: 1,
        conferente2Id: null,
        itens: [
          {
            id: 1,
            pedidoId: 9,
            produtoId: 10,
            quantidadeSolicitada: 5,
            quantidadeSeparada: 5,
          },
        ],
      })
      .mockResolvedValueOnce({
        id: 9,
        codigoPedido: 'PED-T010',
        status: 'EXPEDIDO',
        criadoEm: new Date(),
        atualizadoEm: new Date(),
        valorTotal: 100,
        conferente1Id: 1,
        conferente2Id: null,
        itens: [],
      });

    type UowCtx = Parameters<Parameters<IUnitOfWork['execute']>[0]>[0];
    const orderRepo = {
      findById: findByIdMock,
      updateStatus: updateStatusMock,
    } as unknown as IOrderRepository;
    const uow: IUnitOfWork = {
      execute: <T>(cb: (ctx: UowCtx) => Promise<T>): Promise<T> =>
        cb({
          orderRepository: orderRepo,
          lockForUpdate: lockMock,
        } as unknown as UowCtx),
    };

    const localUseCase = new CloseOrderUseCase(orderRepo, uow);

    await expect(localUseCase.execute(9)).rejects.toBeInstanceOf(
      DomainException,
    );
    expect(lockMock.mock.calls).toEqual([['PedidoExpedicao', 9]]);
    expect(updateStatusMock.mock.calls).toHaveLength(0);
  });
});
