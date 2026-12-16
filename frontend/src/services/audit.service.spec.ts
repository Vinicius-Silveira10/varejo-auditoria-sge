import { apiFetch, removeUser } from '@/lib/api';
import {
  exportAuditCsv,
  getProductCostHistory,
  purgeAuditLogs,
  verifyAuditChain,
} from './audit.service';

jest.mock('@/lib/api', () => ({
  API_URL: 'http://localhost:3333',
  apiFetch: jest.fn(),
  removeUser: jest.fn(),
}));

describe('audit.service', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('chama GET /audit/verify em verifyAuditChain', async () => {
    const mockRes = {
      timestamp: '2026-12-16T18:00:00.000Z',
      status: 'INTEGRO',
      resultados: [],
    };
    (apiFetch as jest.Mock).mockResolvedValue(mockRes);

    const result = await verifyAuditChain();

    expect(apiFetch).toHaveBeenCalledWith('/audit/verify');
    expect(result).toEqual(mockRes);
  });

  it('desempacota { data } em GET /costs/product/:id', async () => {
    const history = [
      {
        id: 1,
        produtoId: 5,
        custoAnterior: 10,
        custoNovo: 12.5,
        quantidadeAnterior: 20,
        quantidadeNova: 40,
      },
    ];
    (apiFetch as jest.Mock).mockResolvedValue({ data: history });

    const result = await getProductCostHistory(5);

    expect(apiFetch).toHaveBeenCalledWith('/costs/product/5');
    expect(result).toEqual(history);
  });

  it('retorna lista vazia quando data de /costs/product/:id não for array', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({});
    expect(await getProductCostHistory(5)).toEqual([]);
  });

  it('chama DELETE /audit/purge?dataLimite= em purgeAuditLogs', async () => {
    const mockPurge = {
      message: 'Limpeza realizada',
      data: { movimentacoesRemovidas: 4, logsCustoRemovidos: 2 },
    };
    (apiFetch as jest.Mock).mockResolvedValue(mockPurge);

    const result = await purgeAuditLogs('2020-01-01');

    expect(apiFetch).toHaveBeenCalledWith(
      '/audit/purge?dataLimite=2020-01-01',
      { method: 'DELETE' },
    );
    expect(result).toEqual(mockPurge);
  });

  it('exporta CSV via fetch com credentials include e extrai filename', async () => {
    const mockBlob = new Blob(['id,tipo\n1,ENTRADA'], { type: 'text/csv' });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      blob: jest.fn().mockResolvedValue(mockBlob),
      headers: {
        get: jest.fn().mockReturnValue('attachment; filename=audit-log.csv'),
      },
    }) as unknown as typeof fetch;

    const result = await exportAuditCsv();

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:3333/audit/export',
      { method: 'GET', credentials: 'include' },
    );
    expect(result.filename).toBe('audit-log.csv');
    expect(result.blob).toBe(mockBlob);
  });

  it('trata 401, 403, 429 e erro HTTP em exportAuditCsv', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
    }) as unknown as typeof fetch;
    await expect(exportAuditCsv()).rejects.toThrow('Sessão expirada');
    expect(removeUser).toHaveBeenCalledTimes(1);

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 429,
    }) as unknown as typeof fetch;
    await expect(exportAuditCsv()).rejects.toThrow('Rate limit atingido');

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: jest.fn().mockResolvedValue({ message: 'Acesso negado (403)' }),
    }) as unknown as typeof fetch;
    await expect(exportAuditCsv()).rejects.toThrow('Acesso negado (403)');

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: jest.fn().mockResolvedValue(null),
    }) as unknown as typeof fetch;
    await expect(exportAuditCsv()).rejects.toThrow('Erro HTTP 500');
  });
});
