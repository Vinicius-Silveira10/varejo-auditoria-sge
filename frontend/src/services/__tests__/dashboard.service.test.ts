import { fetchDashboardSnapshot } from '../dashboard.service';
import { apiFetch } from '@/lib/api';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
}));

describe('dashboard.service — fetchDashboardSnapshot (T-015)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve mapear todos os 8 endpoints com failedCount 0 em sucesso completo', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      const map: Record<string, unknown> = {
        '/dashboards/accuracy': { acuraciaPercentual: 99.1 },
        '/dashboards/otif': { onTimePercentual: 96.5 },
        '/dashboards/occupation': { totalGlobal: { percentual: 72 } },
        '/dashboards/kpis': { totalRecontagens: 4 },
        '/dashboards/realtime': { pickingPendente: 7 },
        '/dashboards/kpi/ruptures': { rupturasCurvaA: 1 },
        '/dashboards/kpi/dead-stock': { parados90Dias: 3 },
        '/dashboards/kpi/shrinkage': { perdasAjustes: -450.25 },
      };
      return Promise.resolve(map[url]);
    });

    const snapshot = await fetchDashboardSnapshot();

    expect(apiFetch).toHaveBeenCalledTimes(8);
    expect(snapshot).toEqual({
      acuracia: 99.1,
      otif: 96.5,
      ocupacao: 72,
      recontagens: 4,
      pedidosPendentes: 7,
      rupturas: 1,
      deadStock: 3,
      shrinkage: -450.25,
      failedCount: 0,
    });
  });

  it('deve tolerar falha parcial via Promise.allSettled mantendo os demais KPIs e contando falhas', async () => {
    (apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url === '/dashboards/otif') {
        return Promise.reject(new Error('OTIF indisponivel'));
      }
      if (url === '/dashboards/kpi/ruptures') {
        return Promise.reject(new Error('Rupturas indisponivel'));
      }
      const map: Record<string, unknown> = {
        '/dashboards/accuracy': { acuraciaPercentual: 98 },
        '/dashboards/occupation': { totalGlobal: { percentual: 65 } },
        '/dashboards/kpis': { totalRecontagens: 2 },
        '/dashboards/realtime': { pickingPendente: 5 },
        '/dashboards/kpi/dead-stock': { parados90Dias: 0 },
        '/dashboards/kpi/shrinkage': { perdasAjustes: 0 },
      };
      return Promise.resolve(map[url]);
    });

    const snapshot = await fetchDashboardSnapshot();

    expect(snapshot).toEqual({
      acuracia: 98,
      otif: null,
      ocupacao: 65,
      recontagens: 2,
      pedidosPendentes: 5,
      rupturas: null,
      deadStock: 0,
      shrinkage: 0,
      failedCount: 2,
    });
  });

  it('deve retornar todos os campos nulos e failedCount 8 em falha total sem lancar excecao', async () => {
    (apiFetch as jest.Mock).mockRejectedValue(new Error('Backend offline'));

    const snapshot = await fetchDashboardSnapshot();

    expect(apiFetch).toHaveBeenCalledTimes(8);
    expect(snapshot).toEqual({
      acuracia: null,
      otif: null,
      ocupacao: null,
      pedidosPendentes: null,
      recontagens: null,
      rupturas: null,
      deadStock: null,
      shrinkage: null,
      failedCount: 8,
    });
  });
});
