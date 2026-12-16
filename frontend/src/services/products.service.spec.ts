import { apiFetch } from '@/lib/api';
import {
  classifyAbc,
  disableProduct,
  getBatchByNumber,
  getExpiryAlerts,
  registerProduct,
} from './products.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('products.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('busca alertas de vencimento em GET /batches/alerts/expiry?days=<N>', async () => {
    const alerts = [
      {
        loteId: 1,
        numeroLote: 'L-01',
        sku: 'SKU-1',
        descricao: 'Leite',
        quantidade: 20,
        validade: '2026-12-20T00:00:00.000Z',
        diasParaVencer: 4,
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({ data: alerts });

    const result = await getExpiryAlerts(15);

    expect(apiFetch).toHaveBeenCalledWith('/batches/alerts/expiry?days=15');
    expect(result).toEqual(alerts);
  });

  it('retorna lista vazia quando data de expiry alerts não for array', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});

    const result = await getExpiryAlerts(30);

    expect(result).toEqual([]);
  });

  it('consulta lote por etiqueta em GET /batches/number/:batchNumber', async () => {
    const batch = {
      id: 7,
      numeroLote: 'LOTE-7',
      produtoId: 2,
      quantidade: 50,
      validade: null,
    };
    (apiFetch as jest.Mock).mockResolvedValue({ data: batch });

    const result = await getBatchByNumber(' LOTE-7 ');

    expect(apiFetch).toHaveBeenCalledWith('/batches/number/LOTE-7');
    expect(result).toEqual(batch);
  });

  it('envia POST /products ao chamar registerProduct', async () => {
    const payload = {
      sku: 'SKU-100',
      descricao: 'Iogurte Natural',
      categoria: 'Laticínios',
      perecivel: true,
      tipoZonaRequerida: 'REFRIGERADO' as const,
    };
    const response = {
      message: 'Produto registrado com sucesso',
      data: { id: 10, ...payload },
    };
    (apiFetch as jest.Mock).mockResolvedValue(response);

    const result = await registerProduct(payload);

    expect(apiFetch).toHaveBeenCalledWith('/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(result).toEqual(response);
  });

  it('envia PATCH /products/:id/disable ao chamar disableProduct', async () => {
    const response = {
      message: 'Produto desativado com sucesso',
      data: { id: 10, ativo: false },
    };
    (apiFetch as jest.Mock).mockResolvedValue(response);

    const result = await disableProduct(10);

    expect(apiFetch).toHaveBeenCalledWith('/products/10/disable', {
      method: 'PATCH',
    });
    expect(result).toEqual(response);
  });

  it('envia POST /products/classify-abc ao chamar classifyAbc', async () => {
    const products = [
      {
        id: 1,
        sku: 'SKU-1',
        descricao: 'Arroz',
        categoria: 'Mercearia',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        curvaAbc: 'A',
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({
      message: 'Classificação ABC recalculada com sucesso',
      data: products,
    });

    const result = await classifyAbc(60);

    expect(apiFetch).toHaveBeenCalledWith('/products/classify-abc', {
      method: 'POST',
      body: JSON.stringify({ dias: 60 }),
    });
    expect(result.data).toEqual(products);
  });
});
