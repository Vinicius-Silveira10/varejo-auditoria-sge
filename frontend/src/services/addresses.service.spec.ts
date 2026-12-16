import { apiFetch } from '@/lib/api';
import {
  disableAddress,
  getCapacityAlerts,
  registerAddress,
  suggestPutaway,
} from './addresses.service';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('addresses.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('busca alertas de capacidade em GET /addresses/alerts/capacity?threshold=<T>', async () => {
    const alerts = [
      {
        id: 1,
        codigo: 'A-01-01',
        zona: 'ZONA-A',
        capacidade: 100,
        ocupado: 95,
        percentualOcupacao: 95,
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({ data: alerts });

    const result = await getCapacityAlerts(0.9);

    expect(apiFetch).toHaveBeenCalledWith(
      '/addresses/alerts/capacity?threshold=0.9',
    );
    expect(result).toEqual(alerts);
  });

  it('retorna lista vazia quando data de capacity alerts não for array', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});

    const result = await getCapacityAlerts(0.8);

    expect(result).toEqual([]);
  });

  it('envia POST /addresses com somente { codigo, zona, capacidade }', async () => {
    const payload = { codigo: 'B-02-01', zona: 'ZONA-B', capacidade: 200 };
    const response = {
      message: 'Endereço registrado com sucesso',
      data: { id: 10, ...payload },
    };
    (apiFetch as jest.Mock).mockResolvedValue(response);

    const result = await registerAddress(payload);

    expect(apiFetch).toHaveBeenCalledWith('/addresses', {
      method: 'POST',
      body: JSON.stringify({
        codigo: 'B-02-01',
        zona: 'ZONA-B',
        capacidade: 200,
      }),
    });
    expect(result).toEqual(response);
  });

  it('envia PATCH /addresses/:id/disable ao chamar disableAddress', async () => {
    const response = {
      message: 'Endereço desativado com sucesso',
      data: { id: 10, ativo: false },
    };
    (apiFetch as jest.Mock).mockResolvedValue(response);

    const result = await disableAddress(10);

    expect(apiFetch).toHaveBeenCalledWith('/addresses/10/disable', {
      method: 'PATCH',
    });
    expect(result).toEqual(response);
  });

  it('busca sugestões em GET /addresses/suggest-putaway', async () => {
    const sugestoes = [
      {
        enderecoId: 5,
        codigo: 'A-01-02',
        zona: 'ZONA-A',
        tipoZona: 'SECO',
        score: 92,
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({
      data: { sugestoes, aviso: '' },
    });

    const result = await suggestPutaway(12, 40);

    expect(apiFetch).toHaveBeenCalledWith(
      '/addresses/suggest-putaway?produtoId=12&quantidade=40',
    );
    expect(result).toEqual({ sugestoes, aviso: '' });
  });
});
