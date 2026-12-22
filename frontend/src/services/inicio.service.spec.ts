import { apiFetch } from '@/lib/api';
import { fetchHomeOverview } from './inicio.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('inicio.service (T-036)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('carrega os 4 blocos em paralelo via Promise.allSettled', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url.startsWith('/products')) {
        return Promise.resolve({
          data: [{ id: 1, sku: 'PIG-01', saldoTotal: 2.5, estoqueBaixo: true }],
          total: 1,
        });
      }
      if (url.startsWith('/orders')) {
        return Promise.resolve({
          data: [{ id: 10, codigoPedido: 'SAI-01', status: 'PENDENTE', itens: [] }],
          total: 1,
        });
      }
      if (url.includes('tipo=ENTRADA')) {
        return Promise.resolve({
          data: [{ id: 100, tipo: 'ENTRADA', quantidade: 12.5 }],
          total: 1,
        });
      }
      if (url.includes('tipo=SAIDA')) {
        return Promise.resolve({
          data: [{ id: 101, tipo: 'SAIDA', quantidade: 1.375 }],
          total: 1,
        });
      }
      return Promise.resolve({ data: [], total: 0 });
    });

    const result = await fetchHomeOverview();

    expect(apiFetch).toHaveBeenCalledWith('/products?lowStock=true&limit=10');
    expect(apiFetch).toHaveBeenCalledWith('/orders?status=PENDENTE&limit=10');
    expect(apiFetch).toHaveBeenCalledWith('/movements?tipo=ENTRADA&limit=5');
    expect(apiFetch).toHaveBeenCalledWith('/movements?tipo=SAIDA&limit=5');

    expect(result.lowStock.status).toBe('ok');
    expect(result.pendingOrders.status).toBe('ok');
    expect(result.recentEntries.status).toBe('ok');
    expect(result.recentExits.status).toBe('ok');
  });

  it('isola falha parcial de 1 endpoint sem quebrar os demais blocos', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url.startsWith('/orders')) {
        return Promise.reject(new Error('Serviço de pedidos indisponível'));
      }
      return Promise.resolve({ data: [], total: 0 });
    });

    const result = await fetchHomeOverview();

    expect(result.lowStock.status).toBe('ok');
    expect(result.pendingOrders).toEqual({
      status: 'error',
      error: 'Serviço de pedidos indisponível',
    });
    expect(result.recentEntries.status).toBe('ok');
    expect(result.recentExits.status).toBe('ok');
  });
});
