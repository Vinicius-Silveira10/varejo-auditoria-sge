import { apiFetch } from '@/lib/api';
import { listProductBatches, listStockProducts } from './estoque.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('estoque.service (T-033)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('listStockProducts consulta GET /products com search e lowStock', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 1, sku: 'PIG-AZUL', saldoTotal: 2.5, estoqueBaixo: true }],
      total: 1,
      page: 1,
      limit: 50,
    });

    const res = await listStockProducts({ search: 'Azul', lowStock: true });

    expect(apiFetch).toHaveBeenCalledWith(
      '/products?search=Azul&lowStock=true&page=1&limit=50',
    );
    expect(res.data).toHaveLength(1);
    expect(res.data[0].saldoTotal).toBe(2.5);
  });

  it('listProductBatches consulta GET /batches com produtoId e onlyAvailable', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [
        {
          id: 10,
          numeroLote: 'L-01',
          produtoId: 1,
          quantidade: 12.5,
          validade: null,
          alocacoes: [
            {
              enderecoId: 5,
              codigo: 'A-01-01',
              zona: 'Zona A',
              quantidadeAlocada: 12.5,
            },
          ],
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
    });

    const res = await listProductBatches({ produtoId: 1, onlyAvailable: true });

    expect(apiFetch).toHaveBeenCalledWith(
      '/batches?produtoId=1&onlyAvailable=true&page=1&limit=50',
    );
    expect(res.data[0].alocacoes[0].codigo).toBe('A-01-01');
  });
});
