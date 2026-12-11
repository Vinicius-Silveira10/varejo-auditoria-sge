import React from 'react';
import {
  render,
  screen,
  waitFor,
  act,
  fireEvent,
} from '@testing-library/react';
import { io } from 'socket.io-client';
import DashboardPage from '../page';
import * as api from '@/lib/api';
import { hasRole } from '@/lib/auth';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
  getUser: jest.fn(),
  API_URL: 'http://localhost:3333',
}));

jest.mock('@/lib/auth', () => ({
  hasRole: jest.fn().mockReturnValue(true),
}));

// Mock socket.io-client to avoid real WebSocket connections in tests
jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({
    on: jest.fn(),
    off: jest.fn(),
    disconnect: jest.fn(),
    connected: false,
  })),
}));

const mockPush = jest.fn();
const mockRouter = {
  push: mockPush,
};
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/dashboard',
}));

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

jest.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="recharts-responsive-container">{children}</div>
  ),
  BarChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="recharts-bar-chart">{children}</div>
  ),
  Bar: ({ children }: { children?: React.ReactNode }) => (
    <div data-testid="recharts-bar">{children}</div>
  ),
  XAxis: () => <div data-testid="recharts-xaxis" />,
  YAxis: () => <div data-testid="recharts-yaxis" />,
  CartesianGrid: () => <div data-testid="recharts-grid" />,
  Tooltip: () => <div data-testid="recharts-tooltip" />,
  Cell: () => <div data-testid="recharts-cell" />,
}));

const mockKpis = {
  acuraciaGeral: 98,
  totalRecontagens: 12,
  perdasAjustes: -1250.50,
};

const mockRealtime = {
  totalMovimentacoes: 100,
  pickingPendente: 3,
};

const mockAccuracy = {
  acuraciaPercentual: 98,
};

const mockOtif = {
  onTimePercentual: 95,
};

const mockRuptures = {
  rupturasCurvaA: 2,
};

const mockDeadStock = {
  parados90Dias: 5,
};

const mockShrinkage = {
  perdasAjustes: -1250.50,
};

// Default mock resolver for all 8 API endpoints
function defaultApiFetchMock(url: string) {
  if (url === '/dashboards/kpis') return Promise.resolve(mockKpis);
  if (url === '/dashboards/realtime') return Promise.resolve(mockRealtime);
  if (url === '/dashboards/accuracy') return Promise.resolve(mockAccuracy);
  if (url === '/dashboards/otif') return Promise.resolve(mockOtif);
  if (url === '/dashboards/occupation') return Promise.resolve({ totalGlobal: { percentual: 75 } });
  if (url === '/dashboards/kpi/ruptures') return Promise.resolve(mockRuptures);
  if (url === '/dashboards/kpi/dead-stock') return Promise.resolve(mockDeadStock);
  if (url === '/dashboards/kpi/shrinkage') return Promise.resolve(mockShrinkage);
  return Promise.resolve({});
}

describe('DashboardPage Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (hasRole as jest.Mock).mockReturnValue(true);
  });

  it('renders loading state initially', async () => {
    // Mock that never resolves so loading stays true
    (api.apiFetch as jest.Mock).mockImplementation(() => new Promise(() => {}));

    await act(async () => {
      render(<DashboardPage />);
    });

    expect(screen.getByText('Carregando KPIs...')).toBeInTheDocument();
  });

  it('renders KPIs and Realtime data after fetch', async () => {
    (api.apiFetch as jest.Mock).mockImplementation(defaultApiFetchMock);

    await act(async () => {
      render(<DashboardPage />);
    });

    await waitFor(() => {
      expect(screen.queryByText('Carregando KPIs...')).not.toBeInTheDocument();
    });

    // Consolidated KPIs
    expect(screen.getAllByText('98%').length).toBeGreaterThanOrEqual(1); // acuracia
    expect(screen.getAllByText('95%').length).toBeGreaterThanOrEqual(1); // otif
    expect(screen.getAllByText('75%').length).toBeGreaterThanOrEqual(1); // occupation
    expect(screen.getAllByText('3').length).toBeGreaterThanOrEqual(1);   // pickingPendente
    expect(screen.getAllByText('12').length).toBeGreaterThanOrEqual(1);  // totalRecontagens

    // Detailed KPIs
    expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(1);   // rupturas
    expect(screen.getAllByText('5').length).toBeGreaterThanOrEqual(1);   // dead stock
    expect(screen.getByText(/1\.250,50/)).toBeInTheDocument(); // shrinkage formatted
  });

  it('renders positive empty states when 0 rupturas or dead stock', async () => {
    (api.apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url === '/dashboards/realtime') return Promise.resolve(mockRealtime);
      if (url === '/dashboards/accuracy') return Promise.resolve(mockAccuracy);
      if (url === '/dashboards/otif') return Promise.resolve(mockOtif);
      if (url === '/dashboards/occupation') return Promise.resolve({ totalGlobal: { percentual: 75 } });
      if (url === '/dashboards/kpi/ruptures') return Promise.resolve({ rupturasCurvaA: 0 });
      if (url === '/dashboards/kpi/dead-stock') return Promise.resolve({ parados90Dias: 0 });
      if (url === '/dashboards/kpi/shrinkage') return Promise.resolve(mockShrinkage);
      return Promise.resolve({});
    });

    await act(async () => {
      render(<DashboardPage />);
    });

    await waitFor(() => {
      expect(screen.queryByText('Carregando KPIs...')).not.toBeInTheDocument();
    });

    expect(screen.getByText('Nenhuma ruptura de Curva A no momento')).toBeInTheDocument();
    expect(screen.getByText('Estoque circulando de forma saudável')).toBeInTheDocument();
    expect(screen.getByText('Baseado em saldo contábil — não reflete disponibilidade física imediata')).toBeInTheDocument();
  });

  it('redirects with toast if user lacks GESTOR or ADMIN role', async () => {
    (hasRole as jest.Mock).mockReturnValue(false);

    const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent');

    await act(async () => {
      render(<DashboardPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/');

    const customToastEvent = dispatchEventSpy.mock.calls.find(
      (call) => call[0].type === 'custom-toast',
    );
    expect(customToastEvent).toBeDefined();
    expect((customToastEvent![0] as CustomEvent).detail.message).toBe('Acesso restrito');
  });

  describe('Polling mechanism', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('polls the API every 30 seconds', async () => {
      (hasRole as jest.Mock).mockReturnValue(true);

      (api.apiFetch as jest.Mock).mockImplementation(() => Promise.resolve({}));

      await act(async () => {
        render(<DashboardPage />);
      });

      // Wait for initial fetch
      await waitFor(() => {
        expect(api.apiFetch).toHaveBeenCalledTimes(8);
      });

      jest.clearAllMocks();

      // Fast-forward 30 seconds
      await act(async () => {
        jest.advanceTimersByTime(30000);
      });
      expect(api.apiFetch).toHaveBeenCalledTimes(8);

      // Fast-forward another 30 seconds
      await act(async () => {
        jest.advanceTimersByTime(30000);
      });
      expect(api.apiFetch).toHaveBeenCalledTimes(16);
    });

    it('clears interval on unmount to prevent memory leaks', async () => {
      (hasRole as jest.Mock).mockReturnValue(true);
      (api.apiFetch as jest.Mock).mockImplementation(() => Promise.resolve({}));

      let unmount: () => void;
      await act(async () => {
        const result = render(<DashboardPage />);
        unmount = result.unmount;
      });

      await waitFor(() => {
        expect(api.apiFetch).toHaveBeenCalledTimes(8);
      });
      jest.clearAllMocks();

      unmount!();

      await act(async () => {
        jest.advanceTimersByTime(30000);
      });

      expect(api.apiFetch).not.toHaveBeenCalled();
    });
  });

  it('deve renderizar os 2 graficos quando houver pendencias e exibir fallback positivo quando zerados', async () => {
    (api.apiFetch as jest.Mock).mockImplementation(defaultApiFetchMock);

    const { unmount } = render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.queryByText('Carregando KPIs...')).not.toBeInTheDocument();
    });

    expect(
      screen.getByLabelText('Gráfico de barras de indicadores percentuais'),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(
        'Gráfico de barras de saúde do estoque e pendências',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('recharts-bar-chart')).toHaveLength(2);
    unmount();

    (api.apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url === '/dashboards/kpis')
        return Promise.resolve({ totalRecontagens: 0 });
      if (url === '/dashboards/realtime')
        return Promise.resolve({ pickingPendente: 0 });
      if (url === '/dashboards/accuracy')
        return Promise.resolve({ acuraciaPercentual: 100 });
      if (url === '/dashboards/otif')
        return Promise.resolve({ onTimePercentual: 100 });
      if (url === '/dashboards/occupation')
        return Promise.resolve({ totalGlobal: { percentual: 50 } });
      if (url === '/dashboards/kpi/ruptures')
        return Promise.resolve({ rupturasCurvaA: 0 });
      if (url === '/dashboards/kpi/dead-stock')
        return Promise.resolve({ parados90Dias: 0 });
      if (url === '/dashboards/kpi/shrinkage')
        return Promise.resolve({ perdasAjustes: 0 });
      return Promise.resolve({});
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(
        screen.getByText('Operação sem pendências críticas'),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByTestId('recharts-bar-chart')).toHaveLength(1);
  });

  it('deve exibir erro parcial com botao Tentar novamente e permitir atualizacao manual via botao Atualizar', async () => {
    let shouldFailOtif = true;
    (api.apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url === '/dashboards/otif' && shouldFailOtif) {
        return Promise.reject(new Error('Falha OTIF'));
      }
      return defaultApiFetchMock(url);
    });

    render(<DashboardPage />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('1 endpoint(s) indisponível(is)');
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);

    shouldFailOtif = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getAllByText('95%').length).toBeGreaterThanOrEqual(1);
    });

    (api.apiFetch as jest.Mock).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));

    await waitFor(() => {
      expect(api.apiFetch).toHaveBeenCalledTimes(8);
    });
  });

  it('deve atualizar status para Ao vivo no connect e resincronizar KPIs no evento WebSocket dashboard:update', async () => {
    const handlers: Record<string, () => void> = {};
    (io as jest.Mock).mockReturnValueOnce({
      on: jest.fn((event: string, cb: () => void) => {
        handlers[event] = cb;
      }),
      off: jest.fn(),
      disconnect: jest.fn(),
      connected: false,
    });

    let currentPendentes = 3;
    (api.apiFetch as jest.Mock).mockImplementation((url: string) => {
      if (url === '/dashboards/realtime') {
        return Promise.resolve({ pickingPendente: currentPendentes });
      }
      return defaultApiFetchMock(url);
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Polling 30s')).toBeInTheDocument();
    });

    await act(async () => {
      handlers.connect?.();
    });
    expect(screen.getByText('Ao vivo')).toBeInTheDocument();

    currentPendentes = 9;
    await act(async () => {
      handlers['dashboard:update']?.();
    });

    await waitFor(() => {
      expect(screen.getAllByText('9').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('deve renderizar Indicadores Rapidos (progressbars), Saude do Estoque e atalhos de Atencao Operacional (T-021)', async () => {
    (api.apiFetch as jest.Mock).mockImplementation(defaultApiFetchMock);

    await act(async () => {
      render(<DashboardPage />);
    });

    await waitFor(() => {
      expect(screen.queryByText('Carregando KPIs...')).not.toBeInTheDocument();
    });

    expect(screen.getByText('Indicadores Rápidos')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Acurácia' }),
    ).toHaveAttribute('aria-valuenow', '98');
    expect(screen.getByRole('progressbar', { name: 'OTIF' })).toHaveAttribute(
      'aria-valuenow',
      '95',
    );
    expect(
      screen.getByRole('progressbar', { name: 'Ocupação Global' }),
    ).toHaveAttribute('aria-valuenow', '75');

    expect(screen.getByText('Saúde do Estoque')).toBeInTheDocument();
    expect(screen.getByText('Atenção Operacional')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Pedidos aguardando separação/i }),
    ).toHaveAttribute('href', '/picking');
    expect(
      screen.getByRole('link', { name: /Alocar lotes recebidos/i }),
    ).toHaveAttribute('href', '/putaway');
    expect(
      screen.getByRole('link', { name: /Acompanhar contagens cíclicas/i }),
    ).toHaveAttribute('href', '/inventory');
  });
});
