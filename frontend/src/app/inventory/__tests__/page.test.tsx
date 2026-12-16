import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import InventoryPage from '../page';
import { apiFetch, getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
  getUser: jest.fn(),
  removeUser: jest.fn(),
  API_URL: 'http://localhost:3333',
}));

jest.mock('@/lib/auth', () => ({
  hasRole: jest.fn(),
}));

const mockPush = jest.fn();
const mockRouter = {
  push: mockPush,
};
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/inventory',
}));

const sampleAccuracy = {
  totalItensContados: 15,
  totalTeorico: 1000,
  totalFisico: 990,
  acuraciaPercentual: 99,
  perdaFinanceiraTotal: 120.5,
};

const sampleValueReport = {
  itens: [
    {
      produtoId: 1,
      sku: 'SKU-ARROZ',
      descricao: 'Arroz Tipo 1 5kg',
      quantidadeTotal: 50,
      custoMedio: 25,
      valorTotal: 1250,
    },
  ],
  valorTotalGeral: 1250,
};

describe('InventoryPage (/inventory)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/inventory/report/accuracy') {
        return Promise.resolve({ data: sampleAccuracy });
      }
      if (endpoint === '/inventory/report/value') {
        return Promise.resolve({ data: sampleValueReport });
      }
      return Promise.resolve({});
    });
  });

  it('redireciona para /login quando não há usuário autenticado', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<InventoryPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('oculta blocos gerenciais para OPERADOR e não chama /inventory/report/*', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (hasRole as jest.Mock).mockReturnValue(false);

    await act(async () => {
      render(<InventoryPage />);
    });

    expect(
      screen.getByRole('heading', { name: 'Inventário' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Registrar Contagem Física')).toBeInTheDocument();

    expect(
      screen.queryByText('Iniciar Contagem Cíclica'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Relatórios de Acuracidade & Valor'),
    ).not.toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalledWith('/inventory/report/accuracy');
    expect(apiFetch).not.toHaveBeenCalledWith('/inventory/report/value');
  });

  it('inicia contagem cíclica, preenche contagemId com Usar no registro e trata lote já sob contagem', async () => {
    let alreadyCounting = true;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/inventory/report/accuracy') {
          return Promise.resolve({ data: sampleAccuracy });
        }
        if (endpoint === '/inventory/report/value') {
          return Promise.resolve({ data: sampleValueReport });
        }
        if (endpoint === '/inventory/start' && options?.method === 'POST') {
          if (alreadyCounting) {
            return Promise.reject(
              new Error('Este lote já está sob contagem.'),
            );
          }
          return Promise.resolve({ id: 88, loteId: 10 });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<InventoryPage />);
    });

    const loteInput = screen.getByLabelText('ID do Lote') as HTMLInputElement;
    fireEvent.change(loteInput, { target: { value: '10' } });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Iniciar Contagem' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Este lote já está em processo de contagem por outro usuário.',
    );
    expect(loteInput.value).toBe('10');

    alreadyCounting = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Iniciar Contagem' }),
      );
    });

    expect(screen.getByText('#88')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Usar no registro' }));

    const contagemInput = screen.getByLabelText(
      'ID da Contagem',
    ) as HTMLInputElement;
    expect(contagemInput.value).toBe('88');
  });

  it('registra contagem física (normal, recontagem e erro preservando campos) sem expor quantidadeTeorica', async () => {
    let shouldFail = true;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/inventory/report/accuracy') {
          return Promise.resolve({ data: sampleAccuracy });
        }
        if (endpoint === '/inventory/report/value') {
          return Promise.resolve({ data: sampleValueReport });
        }
        if (endpoint === '/inventory/register' && options?.method === 'POST') {
          if (shouldFail) {
            return Promise.reject(new Error('Contagem não encontrada.'));
          }
          return Promise.resolve({ contagem: { id: 88 } });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<InventoryPage />);
    });

    const contagemInput = screen.getByLabelText(
      'ID da Contagem',
    ) as HTMLInputElement;
    const qtdInput = screen.getByLabelText(
      'Quantidade Física',
    ) as HTMLInputElement;
    const recontagemCheckbox = screen.getByLabelText(
      'Segunda contagem (Recontagem)',
    );

    fireEvent.change(contagemInput, { target: { value: '88' } });
    fireEvent.change(qtdInput, { target: { value: '0' } });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Registrar Contagem' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Contagem não encontrada.',
    );
    expect(contagemInput.value).toBe('88');
    expect(qtdInput.value).toBe('0');

    shouldFail = false;
    fireEvent.click(recontagemCheckbox);
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Registrar Contagem' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/inventory/register', {
      method: 'POST',
      body: JSON.stringify({
        contagemId: 88,
        quantidadeFisica: 0,
        isRecontagem: true,
      }),
    });
    expect(
      screen.getByText('Contagem física registrada com sucesso.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/quantidadeTeorica/i)).not.toBeInTheDocument();
  });

  it('exibe relatórios com progressbar, trata erro parcial Promise.allSettled e lista vazia', async () => {
    let mode: 'ok' | 'partial' | 'empty' = 'ok';
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/inventory/report/accuracy') {
        if (mode === 'partial') {
          return Promise.reject(new Error('Falha acuracidade'));
        }
        return Promise.resolve({ data: sampleAccuracy });
      }
      if (endpoint === '/inventory/report/value') {
        if (mode === 'empty') {
          return Promise.resolve({ data: { itens: [], valorTotalGeral: 0 } });
        }
        return Promise.resolve({ data: sampleValueReport });
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<InventoryPage />);
    });

    await waitFor(() => {
      expect(
        screen.getByRole('progressbar', { name: 'Acuracidade do inventário' }),
      ).toHaveAttribute('aria-valuenow', '99');
    });
    expect(screen.getByText('SKU-ARROZ')).toBeInTheDocument();
    expect(screen.getAllByText(/1\.250,00/).length).toBeGreaterThanOrEqual(1);

    // Erro parcial: acuracidade falha, valor continua exibido
    mode = 'partial';
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Atualizar relatórios de inventário' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Falha parcial ao carregar relatórios/i,
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('SKU-ARROZ')).toBeInTheDocument();

    // Retry -> lista vazia
    mode = 'empty';
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );
    });

    expect(
      screen.getByText('Nenhum item valorado em estoque'),
    ).toBeInTheDocument();
  });
});
