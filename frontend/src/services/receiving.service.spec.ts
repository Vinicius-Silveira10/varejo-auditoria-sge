import { apiFetch } from '@/lib/api';
import {
  fetchPendingPutawayBatches,
  processNfeXml,
  receiveBatch,
} from './receiving.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('receiving.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('envia POST /batches ao chamar receiveBatch', async () => {
    const mockResponse = {
      message: 'Lote recebido com sucesso',
      data: { id: 10, numeroLote: 'L-100', produtoId: 1, quantidade: 50 },
    };
    (apiFetch as jest.Mock).mockResolvedValue(mockResponse);

    const payload = {
      produtoId: 1,
      numeroLote: 'L-100',
      quantidade: 50,
      custoAquisicao: 12.5,
      validade: '2027-01-10',
      evidenciaUrl: 'https://cdn.local/foto.jpg',
      notaFiscalId: 77,
    };

    const result = await receiveBatch(payload);

    expect(apiFetch).toHaveBeenCalledWith('/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(result).toEqual(mockResponse);
  });

  it('busca lotes pendentes de armazenagem em GET /batches/pending-putaway', async () => {
    const batches = [
      {
        loteId: 1,
        numeroLote: 'L-01',
        produtoId: 10,
        produtoSku: 'SKU-10',
        produtoDescricao: 'Leite Integral',
        quantidadeTotal: 100,
        quantidadePendente: 100,
        validade: '2027-03-01T00:00:00.000Z',
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({ data: batches });

    const result = await fetchPendingPutawayBatches();

    expect(apiFetch).toHaveBeenCalledWith('/batches/pending-putaway');
    expect(result).toEqual(batches);
  });

  it('retorna lista vazia quando data não for array em pending-putaway', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});

    const result = await fetchPendingPutawayBatches();

    expect(result).toEqual([]);
  });

  it('envia POST /nfe/process ao chamar processNfeXml', async () => {
    const mockNfeResult = {
      message: 'NF-e processada com sucesso. 2 lote(s) gerado(s).',
      data: {
        notaFiscalId: 55,
        chaveAcesso: '35261200000000000100550010000000011000000019',
        status: 'CONFERIDO',
        divergencias: [],
        lotesGerados: 2,
      },
    };
    (apiFetch as jest.Mock).mockResolvedValue(mockNfeResult);

    const result = await processNfeXml('<nfeProc>xml</nfeProc>');

    expect(apiFetch).toHaveBeenCalledWith('/nfe/process', {
      method: 'POST',
      body: JSON.stringify({ xmlContent: '<nfeProc>xml</nfeProc>' }),
    });
    expect(result).toEqual(mockNfeResult);
  });
});
