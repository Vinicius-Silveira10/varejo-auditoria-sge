import { apiFetch } from '@/lib/api';
import {
  approveAdjustment,
  findBatchByNumber,
  listAdjustments,
  requestAdjustment,
} from './adjustments.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('adjustments.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('envia POST /adjustments/request ao chamar requestAdjustment', async () => {
    const payload = {
      loteId: 10,
      quantidadeDelta: -5,
      motivo: 'Avaria durante manuseio',
    };
    const mockResponse = {
      ajuste: { id: 1, ...payload, statusAprovacao: 'PENDENTE' },
      nivelAprovacaoExigido: 'GESTOR',
    };
    (apiFetch as jest.Mock).mockResolvedValue(mockResponse);

    const result = await requestAdjustment(payload);

    expect(apiFetch).toHaveBeenCalledWith('/adjustments/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    expect(result).toEqual(mockResponse);
  });

  it('busca ajustes por status em GET /adjustments/pending?status=<STATUS>', async () => {
    const items = [
      {
        id: 1,
        loteId: 10,
        quantidadeDelta: -5,
        motivo: 'Avaria',
        valorDelta: -50,
        saldoTeorico: 100,
        statusAprovacao: 'PENDENTE',
        solicitanteId: 3,
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue(items);

    const result = await listAdjustments('PENDENTE');

    expect(apiFetch).toHaveBeenCalledWith(
      '/adjustments/pending?status=PENDENTE',
    );
    expect(result).toEqual(items);
  });

  it('aceita resposta envelopada em { data } ou fallback vazio em listAdjustments', async () => {
    (apiFetch as jest.Mock).mockResolvedValueOnce({ data: [{ id: 2 }] });
    expect(await listAdjustments('APROVADO')).toEqual([{ id: 2 }]);

    (apiFetch as jest.Mock).mockResolvedValueOnce({});
    expect(await listAdjustments('REJEITADO')).toEqual([]);
  });

  it('envia POST /adjustments/approve ao chamar approveAdjustment', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({
      statusAprovacao: 'APROVADO',
    });

    const result = await approveAdjustment(12, true);

    expect(apiFetch).toHaveBeenCalledWith('/adjustments/approve', {
      method: 'POST',
      body: JSON.stringify({ ajusteId: 12, aprovado: true }),
    });
    expect(result.statusAprovacao).toBe('APROVADO');
  });

  it('busca lote por etiqueta em GET /batches/number/:batchNumber', async () => {
    const batch = {
      id: 42,
      numeroLote: 'LOTE-42',
      produtoId: 7,
      quantidade: 30,
    };
    (apiFetch as jest.Mock).mockResolvedValue({ data: batch });

    const result = await findBatchByNumber(' LOTE-42 ');

    expect(apiFetch).toHaveBeenCalledWith('/batches/number/LOTE-42');
    expect(result).toEqual(batch);
  });
});
