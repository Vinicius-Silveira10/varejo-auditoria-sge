import { apiFetch } from '@/lib/api';
import {
  allocateBatchToAddress,
  createEntryBatch,
  listAddressesForEntry,
  listPendingDockBatches,
  listProductsForEntry,
  listRecentEntries,
  processNfeXmlEntry,
} from './entradas.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('entradas.service (T-034)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lista produtos e enderecos para o formulario de entrada', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 1, sku: 'PIG-01', descricao: 'Pigmento Azul', saldoTotal: 5 }],
    });
    const products = await listProductsForEntry('Azul');
    expect(apiFetch).toHaveBeenCalledWith('/products?search=Azul&limit=50');
    expect(products).toHaveLength(1);

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 3, codigo: 'A-01', zona: 'Seca', disponivel: 40 }],
    });
    const addresses = await listAddressesForEntry();
    expect(apiFetch).toHaveBeenCalledWith('/addresses?limit=50');
    expect(addresses).toHaveLength(1);
  });

  it('cria lote via POST /batches e aloca via POST /addresses/putaway', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 25, numeroLote: 'L-25', produtoId: 1, quantidade: 12.5 },
    });
    const created = await createEntryBatch({
      produtoId: 1,
      numeroLote: 'L-25',
      quantidade: 12.5,
      custoAquisicao: 42.5,
    });
    expect(apiFetch).toHaveBeenCalledWith('/batches', {
      method: 'POST',
      body: JSON.stringify({
        produtoId: 1,
        numeroLote: 'L-25',
        quantidade: 12.5,
        custoAquisicao: 42.5,
      }),
    });
    expect(created.data.id).toBe(25);

    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: { id: 90 } });
    await allocateBatchToAddress({
      loteId: 25,
      enderecoDestinoId: 3,
      quantidade: 12.5,
    });
    expect(apiFetch).toHaveBeenCalledWith('/addresses/putaway', {
      method: 'POST',
      body: JSON.stringify({
        loteId: 25,
        enderecoDestinoId: 3,
        quantidade: 12.5,
      }),
    });
  });

  it('processa XML NF-e e consulta pendentes em doca e ultimas entradas', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { notaFiscalId: 7, status: 'CONFERIDO', lotesGerados: 2, divergencias: [] },
    });
    const nfe = await processNfeXmlEntry('<nfeProc />');
    expect(apiFetch).toHaveBeenCalledWith('/nfe/process', {
      method: 'POST',
      body: JSON.stringify({ xmlContent: '<nfeProc />' }),
    });
    expect(nfe.data.lotesGerados).toBe(2);

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ loteId: 25, numeroLote: 'L-25', quantidadePendente: 12.5 }],
    });
    const pending = await listPendingDockBatches();
    expect(apiFetch).toHaveBeenCalledWith('/batches/pending-putaway');
    expect(pending).toHaveLength(1);

    (apiFetch as jest.Mock).mockResolvedValueOnce({
      data: [{ id: 100, tipo: 'ENTRADA', quantidade: 12.5 }],
    });
    const recent = await listRecentEntries();
    expect(apiFetch).toHaveBeenCalledWith('/movements?tipo=ENTRADA&limit=10');
    expect(recent).toHaveLength(1);
  });
});
