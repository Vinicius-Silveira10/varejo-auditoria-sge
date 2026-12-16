import { apiFetch } from '@/lib/api';
import {
  getAccuracyReport,
  getValueReport,
  registerCount,
  startCount,
} from './inventory.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('inventory.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('envia POST /inventory/start ao chamar startCount', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({ id: 77, loteId: 10 });

    const result = await startCount(10);

    expect(apiFetch).toHaveBeenCalledWith('/inventory/start', {
      method: 'POST',
      body: JSON.stringify({ loteId: 10 }),
    });
    expect(result.id).toBe(77);
  });

  it('envia POST /inventory/register ao chamar registerCount (normal e recontagem)', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({
      contagem: { id: 77, status: 'CONCLUIDO' },
    });

    await registerCount({ contagemId: 77, quantidadeFisica: 45 });
    expect(apiFetch).toHaveBeenCalledWith('/inventory/register', {
      method: 'POST',
      body: JSON.stringify({ contagemId: 77, quantidadeFisica: 45 }),
    });

    await registerCount({
      contagemId: 77,
      quantidadeFisica: 42,
      isRecontagem: true,
    });
    expect(apiFetch).toHaveBeenCalledWith('/inventory/register', {
      method: 'POST',
      body: JSON.stringify({
        contagemId: 77,
        quantidadeFisica: 42,
        isRecontagem: true,
      }),
    });
  });

  it('desempacota { data } em GET /inventory/report/accuracy', async () => {
    const accuracy = {
      totalItensContados: 10,
      totalTeorico: 500,
      totalFisico: 495,
      acuraciaPercentual: 99,
      perdaFinanceiraTotal: 50,
    };
    (apiFetch as jest.Mock).mockResolvedValue({ data: accuracy });

    const result = await getAccuracyReport();

    expect(apiFetch).toHaveBeenCalledWith('/inventory/report/accuracy');
    expect(result).toEqual(accuracy);
  });

  it('desempacota { data } em GET /inventory/report/value', async () => {
    const valueReport = {
      itens: [
        {
          produtoId: 1,
          sku: 'SKU-1',
          descricao: 'Arroz 5kg',
          quantidadeTotal: 20,
          custoMedio: 25,
          valorTotal: 500,
        },
      ],
      valorTotalGeral: 500,
    };
    (apiFetch as jest.Mock).mockResolvedValue({ data: valueReport });

    const result = await getValueReport();

    expect(apiFetch).toHaveBeenCalledWith('/inventory/report/value');
    expect(result).toEqual(valueReport);
  });
});
