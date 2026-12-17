import { CancelOrderUseCase } from './cancel-order.use-case';
import {
  IOrderRepository,
  PedidoExpedicaoWithItems,
} from '../../interfaces/repositories/i-order.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';
import { IUnitOfWork } from '../../interfaces/repositories/i-unit-of-work';
import {
  DomainException,
  NotFoundException,
} from '../../exceptions/domain.exception';

describe('CancelOrderUseCase (T-030)', () => {
  let orderRepo: jest.Mocked<Required<IOrderRepository>>;
  let movementRepo: jest.Mocked<Required<IMovementRepository>>;
  let lockForUpdate: jest.Mock<Promise<void>, [string, number | string]>;
  let unitOfWork: IUnitOfWork;
  let useCase: CancelOrderUseCase;

  const makePedido = (
    overrides: Partial<PedidoExpedicaoWithItems> = {},
  ): PedidoExpedicaoWithItems => ({
    id: 50,
    codigoPedido: 'PED-050',
    status: 'PENDENTE',
    valorTotal: 0,
    clienteId: 1,
    destino: 'Fortaleza',
    conferente1Id: null,
    conferente2Id: null,
    criadoEm: new Date('2026-12-17T00:00:00Z'),
    atualizadoEm: new Date('2026-12-17T00:00:00Z'),
    itens: [
      {
        id: 1,
        pedidoId: 50,
        produtoId: 10,
        loteId: null,
        quantidadeSolicitada: 5,
        quantidadeSeparada: 0,
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    orderRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
      updateConferentes: jest.fn(),
      findAll: jest.fn(),
      findByStatus: jest.fn(),
      updateItemSeparado: jest.fn(),
      countPendingPicking: jest.fn(),
      deletePendingOrder: jest.fn(),
    };
    movementRepo = {
      create: jest.fn(),
      findByLote: jest.fn(),
      findAllOrdered: jest.fn(),
      findPaginatedOrdered: jest.fn(),
      findCursorOrdered: jest.fn(),
      countAll: jest.fn(),
      getMovementQuantitiesByProduct: jest.fn(),
      purgeBefore: jest.fn(),
      findAllocationByLote: jest.fn(),
      findAllocationsByLotes: jest.fn(),
      findRecentPaginated: jest.fn(),
      countByPedido: jest.fn(),
    };
    lockForUpdate = jest
      .fn<Promise<void>, [string, number | string]>()
      .mockResolvedValue(undefined);

    type UowCtx = Parameters<Parameters<IUnitOfWork['execute']>[0]>[0];
    unitOfWork = {
      execute: <T>(cb: (ctx: UowCtx) => Promise<T>): Promise<T> =>
        cb({
          orderRepository: orderRepo,
          movementRepository: movementRepo,
          lockForUpdate,
        } as unknown as UowCtx),
    };

    useCase = new CancelOrderUseCase(orderRepo, movementRepo, unitOfWork);
  });

  it('deve cancelar e deletar pedido PENDENTE sem separacao e sem movimentacoes sob lock PedidoExpedicao', async () => {
    orderRepo.findById.mockResolvedValue(makePedido());
    movementRepo.countByPedido.mockResolvedValue(0);
    orderRepo.deletePendingOrder.mockResolvedValue(undefined);

    const res = await useCase.execute(50);

    expect(res).toEqual({ id: 50, cancelled: true });
    expect(lockForUpdate.mock.calls).toEqual([['PedidoExpedicao', 50]]);
    expect(orderRepo.deletePendingOrder.mock.calls).toEqual([[50]]);
  });

  it('deve lancar NotFoundException se pedido nao existir', async () => {
    orderRepo.findById.mockResolvedValue(null);

    await expect(useCase.execute(999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(orderRepo.deletePendingOrder.mock.calls).toHaveLength(0);
  });

  it('deve bloquear cancelamento se status nao for PENDENTE', async () => {
    orderRepo.findById.mockResolvedValue(makePedido({ status: 'EXPEDIDO' }));

    await expect(useCase.execute(50)).rejects.toBeInstanceOf(DomainException);
    expect(orderRepo.deletePendingOrder.mock.calls).toHaveLength(0);
  });

  it('deve bloquear cancelamento se algum item possuir quantidadeSeparada > 0', async () => {
    orderRepo.findById.mockResolvedValue(
      makePedido({
        itens: [
          {
            id: 1,
            pedidoId: 50,
            produtoId: 10,
            loteId: null,
            quantidadeSolicitada: 5,
            quantidadeSeparada: 1.5,
          },
        ],
      }),
    );

    await expect(useCase.execute(50)).rejects.toThrow(/itens separados/);
    expect(orderRepo.deletePendingOrder.mock.calls).toHaveLength(0);
  });

  it('deve bloquear cancelamento se houver movimentacoes vinculadas ao pedido (countByPedido > 0)', async () => {
    orderRepo.findById.mockResolvedValue(makePedido());
    movementRepo.countByPedido.mockResolvedValue(1);

    await expect(useCase.execute(50)).rejects.toThrow(
      /movimentações de estoque/,
    );
    expect(orderRepo.deletePendingOrder.mock.calls).toHaveLength(0);
  });
});
