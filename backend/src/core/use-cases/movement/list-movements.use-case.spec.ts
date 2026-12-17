import { ListMovementsUseCase } from './list-movements.use-case';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';

describe('ListMovementsUseCase (T-029)', () => {
  let movementRepo: jest.Mocked<Required<IMovementRepository>>;
  let useCase: ListMovementsUseCase;

  beforeEach(() => {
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
    useCase = new ListMovementsUseCase(movementRepo);
  });

  it('deve listar movimentacoes recentes com filtro tipo e teto limit <= 100', async () => {
    movementRepo.findRecentPaginated.mockResolvedValue({
      data: [
        {
          id: 100,
          tipo: 'EXPEDICAO',
          loteId: 10,
          quantidade: 1.375,
          motivo: 'Picking Pedido #5',
          enderecoOrigemId: 2,
          enderecoDestinoId: null,
          pedidoId: 5,
          usuarioId: 1,
          criadoEm: new Date('2026-12-17T12:00:00Z'),
          hash: 'abc',
          previousHash: null,
          lote: {
            id: 10,
            numeroLote: 'L-01',
            produto: { id: 1, sku: 'PIG-01', descricao: 'Pigmento Azul' },
          },
          pedido: {
            id: 5,
            codigoPedido: 'PED-005',
            destino: 'Fortaleza',
            cliente: { id: 1, nome: 'Tintas Fortal Ltda' },
          },
        },
      ],
      total: 1,
    });

    const res = await useCase.execute({
      tipo: ' expedicao ',
      clienteId: 1,
      page: 1,
      limit: 200,
    });

    expect(movementRepo.findRecentPaginated.mock.calls[0]?.[0]).toEqual({
      tipo: 'EXPEDICAO',
      clienteId: 1,
      page: 1,
      limit: 100,
    });
    expect(res.data[0].pedido?.cliente?.nome).toBe('Tintas Fortal Ltda');
    expect(res.data[0].quantidade).toBe(1.375);
  });
});
