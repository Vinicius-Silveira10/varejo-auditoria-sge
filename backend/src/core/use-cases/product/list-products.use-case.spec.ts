import { ListProductsUseCase } from './list-products.use-case';
import {
  IProductRepository,
  Produto,
} from '../../interfaces/repositories/i-product.repository';
import { IBatchRepository } from '../../interfaces/repositories/i-batch.repository';

describe('ListProductsUseCase (T-029)', () => {
  let productRepo: jest.Mocked<Required<IProductRepository>>;
  let batchRepo: jest.Mocked<Required<IBatchRepository>>;
  let useCase: ListProductsUseCase;

  const makeProduto = (overrides: Partial<Produto> = {}): Produto => ({
    id: 1,
    sku: 'PIG-AZUL',
    descricao: 'Pigmento Azul',
    categoria: 'Pigmentos',
    perecivel: false,
    tipoZonaRequerida: 'SECO',
    custoMedio: 45,
    ativo: true,
    curvaAbc: 'A',
    estoqueMinimo: null,
    ...overrides,
  });

  beforeEach(() => {
    productRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findBySku: jest.fn(),
      updateCustoMedio: jest.fn(),
      updateCurvaAbc: jest.fn(),
      updateCurvaAbcBatch: jest.fn(),
      disable: jest.fn(),
      findAll: jest.fn(),
      findPaginated: jest.fn(),
      getRupturesKpi: jest.fn(),
    };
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
    useCase = new ListProductsUseCase(productRepo, batchRepo);
  });

  it('deve calcular saldoTotal em kg, estoqueMinimo e estoqueBaixo com fallback 5 kg', async () => {
    const p1 = makeProduto({ id: 1, estoqueMinimo: null }); // limiar fallback 5 -> saldo 4.75 -> baixo=true
    const p2 = makeProduto({ id: 2, sku: 'PIG-VERM', estoqueMinimo: 10 }); // limiar 10 -> saldo 12.5 -> baixo=false

    productRepo.findPaginated.mockResolvedValue({ data: [p1, p2], total: 2 });
    batchRepo.sumAvailableQuantitiesByProduct.mockResolvedValue(
      new Map([
        [1, 4.75],
        [2, 12.5],
      ]),
    );

    const res = await useCase.execute({ page: 1, limit: 250 });

    expect(productRepo.findPaginated.mock.calls[0]?.[0]).toEqual({
      search: undefined,
      ativo: true,
      page: 1,
      limit: 100,
    });
    expect(res.data).toHaveLength(2);
    expect(res.data[0]).toMatchObject({
      id: 1,
      saldoTotal: 4.75,
      estoqueMinimo: null,
      estoqueBaixo: true,
    });
    expect(res.data[1]).toMatchObject({
      id: 2,
      saldoTotal: 12.5,
      estoqueMinimo: 10,
      estoqueBaixo: false,
    });
  });

  it('deve filtrar apenas produtos com estoqueBaixo quando lowStock=true', async () => {
    const p1 = makeProduto({ id: 1, estoqueMinimo: null });
    const p2 = makeProduto({ id: 2, sku: 'PIG-OK', estoqueMinimo: 2 });

    productRepo.findPaginated.mockResolvedValue({ data: [p1, p2], total: 2 });
    batchRepo.sumAvailableQuantitiesByProduct.mockResolvedValue(
      new Map([
        [1, 1.375],
        [2, 10],
      ]),
    );

    const res = await useCase.execute({ lowStock: true, page: 1, limit: 20 });

    expect(res.total).toBe(1);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].id).toBe(1);
    expect(res.data[0].estoqueBaixo).toBe(true);
  });

  it('T-039: nao deve truncar lowStock=true em 100 produtos quando ha mais paginas', async () => {
    const page1 = Array.from({ length: 100 }, (_, idx) =>
      makeProduto({ id: idx + 1, sku: `PIG-${idx + 1}`, estoqueMinimo: 5 }),
    );
    const page2 = [
      makeProduto({ id: 101, sku: 'PIG-101', estoqueMinimo: 5 }),
      makeProduto({ id: 102, sku: 'PIG-102', estoqueMinimo: 5 }),
    ];

    productRepo.findPaginated
      .mockResolvedValueOnce({ data: page1, total: 102 })
      .mockResolvedValueOnce({ data: page2, total: 102 });

    const saldos = new Map<number, number>();
    for (let id = 1; id <= 101; id += 1) {
      saldos.set(id, 50); // estoque normal
    }
    saldos.set(102, 1.25); // estoque baixo na pagina 2!
    batchRepo.sumAvailableQuantitiesByProduct.mockResolvedValue(saldos);

    const res = await useCase.execute({ lowStock: true, page: 1, limit: 10 });

    expect(productRepo.findPaginated).toHaveBeenCalledTimes(2);
    expect(res.total).toBe(1);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].id).toBe(102);
    expect(res.data[0].estoqueBaixo).toBe(true);
  });
});
