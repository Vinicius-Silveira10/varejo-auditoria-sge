import { apiFetch } from '@/lib/api';
import { fetchHomeOverview } from './inicio.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('inicio.service (T-036 / T-037)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('carrega os blocos em paralelo via Promise.allSettled incluindo EXPEDICAO e SAIDA', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url.startsWith('/products')) {
        return Promise.resolve({
          data: [{ id: 1, sku: 'PIG-01', saldoTotal: 2.5, estoqueBaixo: true }],
          total: 1,
        });
      }
      if (url.startsWith('/orders')) {
        return Promise.resolve({
          data: [
            { id: 10, codigoPedido: 'SAI-01', status: 'PENDENTE', itens: [] },
          ],
          meta: { total: 14 },
        });
      }
      if (url.includes('tipo=ENTRADA')) {
        return Promise.resolve({
          data: [
            {
              id: 100,
              tipo: 'ENTRADA',
              quantidade: 12.5,
              criadoEm: '2026-12-22T09:00:00Z',
            },
          ],
          total: 1,
        });
      }
      if (url.includes('tipo=EXPEDICAO')) {
        return Promise.resolve({
          data: [
            {
              id: 201,
              tipo: 'EXPEDICAO',
              quantidade: 3.5,
              criadoEm: '2026-12-22T12:00:00Z',
            },
          ],
          total: 4,
        });
      }
      if (url.includes('tipo=SAIDA')) {
        return Promise.resolve({
          data: [
            {
              id: 101,
              tipo: 'SAIDA',
              quantidade: 1.375,
              criadoEm: '2026-12-22T11:00:00Z',
            },
          ],
          total: 2,
        });
      }
      return Promise.resolve({ data: [], total: 0 });
    });

    const result = await fetchHomeOverview();

    expect(apiFetch).toHaveBeenCalledWith('/products?lowStock=true&limit=10');
    expect(apiFetch).toHaveBeenCalledWith('/orders?status=PENDENTE&limit=10');
    expect(apiFetch).toHaveBeenCalledWith('/movements?tipo=ENTRADA&limit=5');
    expect(apiFetch).toHaveBeenCalledWith('/movements?tipo=EXPEDICAO&limit=5');
    expect(apiFetch).toHaveBeenCalledWith('/movements?tipo=SAIDA&limit=5');

    expect(result.lowStock.status).toBe('ok');
    expect(result.pendingOrders).toEqual({
      status: 'ok',
      data: [{ id: 10, codigoPedido: 'SAI-01', status: 'PENDENTE', itens: [] }],
      total: 14,
    });
    expect(result.recentEntries.status).toBe('ok');
    expect(result.recentExits).toEqual({
      status: 'ok',
      data: [
        {
          id: 201,
          tipo: 'EXPEDICAO',
          quantidade: 3.5,
          criadoEm: '2026-12-22T12:00:00Z',
        },
        {
          id: 101,
          tipo: 'SAIDA',
          quantidade: 1.375,
          criadoEm: '2026-12-22T11:00:00Z',
        },
      ],
      total: 6,
    });
  });

  it('mescla, deduplica por id, ordena por criadoEm desc (top 5) e soma totais de EXPEDICAO + SAIDA', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url.includes('tipo=EXPEDICAO')) {
        return Promise.resolve({
          data: [
            { id: 1, tipo: 'EXPEDICAO', quantidade: 1, criadoEm: '2026-12-22T15:00:00Z' },
            { id: 2, tipo: 'EXPEDICAO', quantidade: 2, criadoEm: '2026-12-22T13:00:00Z' },
            { id: 3, tipo: 'EXPEDICAO', quantidade: 3, criadoEm: '2026-12-22T11:00:00Z' },
            { id: 4, tipo: 'EXPEDICAO', quantidade: 4, criadoEm: '2026-12-22T09:00:00Z' },
          ],
          total: 9,
        });
      }
      if (url.includes('tipo=SAIDA')) {
        return Promise.resolve({
          data: [
            { id: 5, tipo: 'SAIDA', quantidade: 5, criadoEm: '2026-12-22T14:00:00Z' },
            { id: 2, tipo: 'SAIDA', quantidade: 2, criadoEm: '2026-12-22T13:00:00Z' }, // duplicado
            { id: 6, tipo: 'SAIDA', quantidade: 6, criadoEm: '2026-12-22T12:00:00Z' },
            { id: 7, tipo: 'SAIDA', quantidade: 7, criadoEm: '2026-12-22T10:00:00Z' },
          ],
          total: 5,
        });
      }
      return Promise.resolve({ data: [], total: 0 });
    });

    const result = await fetchHomeOverview();

    expect(result.recentExits.status).toBe('ok');
    if (result.recentExits.status === 'ok') {
      expect(result.recentExits.total).toBe(14);
      expect(result.recentExits.data).toHaveLength(5);
      expect(result.recentExits.data.map((m) => m.id)).toEqual([1, 5, 2, 6, 3]);
    }
  });

  it('mantem resiliencia em recentExits quando apenas EXPEDICAO ou SAIDA falha', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url.includes('tipo=EXPEDICAO')) {
        return Promise.reject(new Error('Falha em EXPEDICAO'));
      }
      if (url.includes('tipo=SAIDA')) {
        return Promise.resolve({
          data: [
            { id: 301, tipo: 'SAIDA', quantidade: 2.5, criadoEm: '2026-12-22T10:00:00Z' },
          ],
          total: 3,
        });
      }
      return Promise.resolve({ data: [], total: 0 });
    });

    const result = await fetchHomeOverview();

    expect(result.recentExits).toEqual({
      status: 'ok',
      data: [
        { id: 301, tipo: 'SAIDA', quantidade: 2.5, criadoEm: '2026-12-22T10:00:00Z' },
      ],
      total: 3,
    });
  });

  it('retorna erro em recentExits somente quando EXPEDICAO e SAIDA falham ambas', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url.includes('tipo=EXPEDICAO')) {
        return Promise.reject(new Error('Erro EXPEDICAO'));
      }
      if (url.includes('tipo=SAIDA')) {
        return Promise.reject(new Error('Erro SAIDA'));
      }
      return Promise.resolve({ data: [], total: 0 });
    });

    const result = await fetchHomeOverview();

    expect(result.recentExits).toEqual({
      status: 'error',
      error: 'Erro EXPEDICAO',
    });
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
