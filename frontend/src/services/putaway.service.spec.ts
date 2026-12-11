import { apiFetch } from '@/lib/api';
import {
  executePutaway,
  fetchPendingPutawayBatches,
  suggestPutaway,
} from './putaway.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('putaway.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('busca lotes pendentes em GET /batches/pending-putaway', async () => {
    const batches = [
      {
        loteId: 1,
        numeroLote: 'L-001',
        produtoId: 10,
        produtoSku: 'SKU-10',
        produtoDescricao: 'Feijão Carioca',
        quantidadeTotal: 50,
        quantidadePendente: 30,
        validade: null,
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({ data: batches });

    const result = await fetchPendingPutawayBatches();

    expect(apiFetch).toHaveBeenCalledWith('/batches/pending-putaway');
    expect(result).toEqual(batches);
  });

  it('retorna array vazio quando data de pending-putaway não for array', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});

    const result = await fetchPendingPutawayBatches();

    expect(result).toEqual([]);
  });

  it('busca sugestões em GET /addresses/suggest-putaway', async () => {
    const sugestoes = [
      {
        enderecoId: 5,
        codigo: 'A-01-01',
        zona: 'ZONA-A',
        tipoZona: 'SECO',
        score: 95,
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({
      data: { sugestoes, aviso: '' },
    });

    const result = await suggestPutaway(10, 30);

    expect(apiFetch).toHaveBeenCalledWith(
      '/addresses/suggest-putaway?produtoId=10&quantidade=30',
    );
    expect(result).toEqual({ sugestoes, aviso: '' });
  });

  it('envia POST /addresses/putaway ao chamar executePutaway', async () => {
    const response = {
      message: 'Armazenagem efetivada com sucesso',
      data: { loteId: 1, enderecoDestinoId: 5, quantidade: 30 },
    };
    (apiFetch as jest.Mock).mockResolvedValue(response);

    const payload = {
      loteId: 1,
      enderecoDestinoId: 5,
      quantidade: 30,
    };
    const result = await executePutaway(payload);

    expect(apiFetch).toHaveBeenCalledWith('/addresses/putaway', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(result).toEqual(response);
  });
});
