import { ListBatchesUseCase } from './list-batches.use-case';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';
import { IMovementRepository } from '../../interfaces/repositories/i-movement.repository';

describe('ListBatchesUseCase (T-029)', () => {
  let batchRepo: jest.Mocked<Required<IBatchRepository>>;
  let movementRepo: jest.Mocked<Required<IMovementRepository>>;
  let useCase: ListBatchesUseCase;

  beforeEach(() => {
    batchRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findAvailableByProduct: jest.fn(),
      updateQuantidade: jest.fn(),
      updateQuantidadeDelta: jest.fn(),
      updateInventarioStatus: jest.fn(),
      countByNotaFiscal: jest.fn(),
      findExpiring: jest.fn(),
      getDeadStockKpi: jest.fn(),
      findActiveWithBalance: jest.fn(),
      findByNumeroLote: jest.fn(),
      sumAvailableQuantitiesByProduct: jest.fn(),
      findPaginated: jest.fn(),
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
    useCase = new ListBatchesUseCase(batchRepo, movementRepo);
  });

  it('deve listar lotes com produto, quantidade em kg e alocacoes atuais aplicando teto limit <= 100', async () => {
    batchRepo.findPaginated.mockResolvedValue({
      data: [
        {
          id: 10,
          numeroLote: 'L-PIG-01',
          produtoId: 1,
          quantidade: 12.5,
          validade: null,
          ativo: true,
          emInventario: false,
          notaFiscalId: null,
          evidenciaUrl: null,
          produto: {
            id: 1,
            sku: 'PIG-AZUL',
            descricao: 'Pigmento Azul',
            categoria: 'Pigmentos',
            tipoZonaRequerida: 'SECO',
          },
        },
      ],
      total: 1,
    });
    movementRepo.findAllocationsByLotes.mockResolvedValue([
      {
        loteId: 10,
        enderecoId: 5,
        codigo: 'A-01-01',
        zona: 'Zona A',
        quantidadeAlocada: 12.5,
      },
    ]);

    const res = await useCase.execute({
      produtoId: 1,
      onlyAvailable: true,
      page: 1,
      limit: 300,
    });

    expect(batchRepo.findPaginated.mock.calls[0]?.[0]).toEqual({
      produtoId: 1,
      search: undefined,
      onlyAvailable: true,
      page: 1,
      limit: 100,
    });
    expect(res.data[0].quantidade).toBe(12.5);
    expect(res.data[0].produto?.sku).toBe('PIG-AZUL');
    expect(res.data[0].alocacoes).toEqual([
      {
        enderecoId: 5,
        codigo: 'A-01-01',
        zona: 'Zona A',
        quantidadeAlocada: 12.5,
      },
    ]);
  });
});
