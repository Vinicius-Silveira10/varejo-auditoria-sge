import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import AddressesPage from './page';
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
  usePathname: () => '/addresses',
}));

const sampleAlerts = [
  {
    id: 5,
    codigo: 'A-01-01',
    zona: 'ZONA-A',
    tipoZona: 'SECO',
    capacidade: 100,
    ocupado: 95,
    percentualOcupacao: 95,
  },
];

describe('AddressesPage (/addresses)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/addresses/alerts/capacity')) {
        return Promise.resolve({ data: sampleAlerts });
      }
      return Promise.resolve({});
    });
  });

  it('redireciona para /login quando não há sessão ativa', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<AddressesPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('oculta blocos gerenciais para OPERADOR e não chama /addresses/alerts/capacity', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (hasRole as jest.Mock).mockReturnValue(false);

    await act(async () => {
      render(<AddressesPage />);
    });

    expect(
      screen.getByRole('heading', { name: 'Endereços' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Consultar Sugestões de Endereços'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Ir para Armazenagem/i }),
    ).toHaveAttribute('href', '/putaway');

    expect(screen.queryByText('Alertas de Capacidade')).not.toBeInTheDocument();
    expect(screen.queryByText('Cadastrar Endereço')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Desativar Endereço por ID'),
    ).not.toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/addresses/alerts/capacity'),
    );
  });

  it('carrega alertas de capacidade, alterna limiar (70%/80%/90%/100%) e trata error/empty', async () => {
    let shouldFail = true;
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/addresses/alerts/capacity?threshold=0.9') {
        if (shouldFail) {
          return Promise.reject(new Error('Falha ao consultar capacidade'));
        }
        return Promise.resolve({ data: sampleAlerts });
      }
      if (endpoint === '/addresses/alerts/capacity?threshold=1') {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });

    await act(async () => {
      render(<AddressesPage />);
    });

    await waitFor(() => {
      expect(
        screen.getByText('Falha ao consultar capacidade'),
      ).toBeInTheDocument();
    });

    shouldFail = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );
    });

    await waitFor(() => {
      expect(screen.getByText('A-01-01')).toBeInTheDocument();
    });
    expect(
      screen.getByRole('progressbar', { name: 'Ocupação de A-01-01' }),
    ).toHaveAttribute('aria-valuenow', '95');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '100%' }));
    });

    expect(apiFetch).toHaveBeenCalledWith(
      '/addresses/alerts/capacity?threshold=1',
    );
    expect(
      screen.getByText('Nenhum endereço acima deste limiar'),
    ).toBeInTheDocument();
  });

  it('cadastra endereço com somente { codigo, zona, capacidade } e preserva campos em erro RN-ARM-001', async () => {
    let failDuplicate = true;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint.startsWith('/addresses/alerts/capacity')) {
          return Promise.resolve({ data: [] });
        }
        if (endpoint === '/addresses' && options?.method === 'POST') {
          if (failDuplicate) {
            return Promise.reject(
              new Error('RN-ARM-001: Código de endereço já existe.'),
            );
          }
          return Promise.resolve({
            message: 'Endereço registrado com sucesso',
            data: { id: 20, codigo: 'B-01-01', zona: 'ZONA-B', capacidade: 120 },
          });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<AddressesPage />);
    });

    const codigoInput = screen.getByLabelText('Código') as HTMLInputElement;
    const zonaInput = screen.getByLabelText('Zona') as HTMLInputElement;
    const capInput = screen.getByLabelText('Capacidade') as HTMLInputElement;

    fireEvent.change(codigoInput, { target: { value: 'B-01-01' } });
    fireEvent.change(zonaInput, { target: { value: 'ZONA-B' } });
    fireEvent.change(capInput, { target: { value: '120' } });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Cadastrar Endereço' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent('RN-ARM-001');
    expect(codigoInput.value).toBe('B-01-01');
    expect(zonaInput.value).toBe('ZONA-B');
    expect(capInput.value).toBe('120');

    failDuplicate = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Cadastrar Endereço' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/addresses', {
      method: 'POST',
      body: JSON.stringify({
        codigo: 'B-01-01',
        zona: 'ZONA-B',
        capacidade: 120,
      }),
    });
    expect(
      screen.getByText('Endereço registrado com sucesso'),
    ).toBeInTheDocument();
    expect(codigoInput.value).toBe('');
  });

  it('desativa endereço inline e por ID tratando RN-ARM-002/RN-ARM-003', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint.startsWith('/addresses/alerts/capacity')) {
          return Promise.resolve({ data: sampleAlerts });
        }
        if (endpoint === '/addresses/5/disable' && options?.method === 'PATCH') {
          return Promise.resolve({
            message: 'Endereço desativado com sucesso',
            data: { id: 5, ativo: false },
          });
        }
        if (endpoint === '/addresses/99/disable' && options?.method === 'PATCH') {
          return Promise.reject(
            new Error('RN-ARM-002: Endereço possui saldo ativo.'),
          );
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<AddressesPage />);
    });

    await waitFor(() => {
      expect(screen.getByText('A-01-01')).toBeInTheDocument();
    });

    // Desativação inline na lista de alertas
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    });
    expect(apiFetch).toHaveBeenCalledWith('/addresses/5/disable', {
      method: 'PATCH',
    });
    expect(
      screen.getByText('Endereço desativado com sucesso'),
    ).toBeInTheDocument();

    // Desativação direta por ID com erro RN-ARM-002
    fireEvent.change(screen.getByLabelText('ID do Endereço'), {
      target: { value: '99' },
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Desativar Endereço' }),
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent('RN-ARM-002');
  });

  it('consulta sugestões de endereços exibindo lista ou alerta âmbar com aviso', async () => {
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/addresses/alerts/capacity')) {
        return Promise.resolve({ data: [] });
      }
      if (endpoint === '/addresses/suggest-putaway?produtoId=10&quantidade=20') {
        return Promise.resolve({
          data: {
            sugestoes: [
              {
                enderecoId: 7,
                codigo: 'C-01-02',
                zona: 'ZONA-C',
                tipoZona: 'REFRIGERADO',
                score: 94,
              },
            ],
            aviso: '',
          },
        });
      }
      if (endpoint === '/addresses/suggest-putaway?produtoId=10&quantidade=999') {
        return Promise.resolve({
          data: {
            sugestoes: [],
            aviso: 'Nenhum endereço com capacidade livre na zona térmica.',
          },
        });
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<AddressesPage />);
    });

    fireEvent.change(screen.getByLabelText('ID do Produto'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade'), {
      target: { value: '20' },
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Consultar Sugestões' }),
      );
    });

    expect(screen.getByText('C-01-02')).toBeInTheDocument();
    expect(screen.getByText('REFRIGERADO')).toBeInTheDocument();
    expect(screen.getByText('Score 94')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Quantidade'), {
      target: { value: '999' },
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Consultar Sugestões' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Nenhum endereço com capacidade livre na zona térmica.',
    );
  });
});
