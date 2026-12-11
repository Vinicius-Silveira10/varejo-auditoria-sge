import { apiFetch } from '@/lib/api';
import {
  fetchBatchMovements,
  findBatchByNumber,
  registerMovement,
} from './movements.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('movements.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('envia POST /movements ao chamar registerMovement', async () => {
    const payload = {
      tipo: 'SAIDA' as const,
      loteId: 10,
      quantidade: 5,
      enderecoOrigemId: 3,
      motivo: 'Transferência interna',
    };
    const mockResponse = {
      message: 'Movimentação registrada com sucesso',
      data: { id: 1, ...payload },
    };
    (apiFetch as jest.Mock).mockResolvedValue(mockResponse);

    const result = await registerMovement(payload);

    expect(apiFetch).toHaveBeenCalledWith('/movements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(result).toEqual(mockResponse);
  });

  it('busca histórico por lote em GET /movements/batch/:id', async () => {
    const records = [
      { id: 1, tipo: 'ENTRADA', loteId: 10, quantidade: 50 },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({ data: records });

    const result = await fetchBatchMovements(10);

    expect(apiFetch).toHaveBeenCalledWith('/movements/batch/10');
    expect(result).toEqual(records);
  });

  it('retorna array vazio quando data de /movements/batch/:id não for array', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});

    const result = await fetchBatchMovements(10);

    expect(result).toEqual([]);
  });

  it('busca lote por etiqueta em GET /batches/number/:batchNumber', async () => {
    const batch = {
      id: 42,
      numeroLote: 'LOTE-XYZ',
      produtoId: 7,
      quantidade: 30,
    };
    (apiFetch as jest.Mock).mockResolvedValue({ data: batch });

    const result = await findBatchByNumber(' LOTE-XYZ ');

    expect(apiFetch).toHaveBeenCalledWith('/batches/number/LOTE-XYZ');
    expect(result).toEqual(batch);
  });

  it('retorna null quando data de /batches/number não estiver presente', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});

    const result = await findBatchByNumber('INEXISTENTE');

    expect(result).toBeNull();
  });
});
