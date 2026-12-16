import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import ProductsPage from './page';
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
  usePathname: () => '/products',
}));

const sampleAlerts = [
  {
    loteId: 2,
    numeroLote: 'LOTE-12D',
    sku: 'SKU-002',
    descricao: 'Queijo Minas',
    quantidade: 15,
    validade: '2026-12-28T00:00:00.000Z',
    diasParaVencer: 12,
  },
  {
    loteId: 1,
    numeroLote: 'LOTE-3D',
    sku: 'SKU-001',
    descricao: 'Leite Integral',
    quantidade: 30,
    validade: '2026-12-19T00:00:00.000Z',
    diasParaVencer: 3,
  },
];

describe('ProductsPage (/products)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/batches/alerts/expiry')) {
        return Promise.resolve({ data: sampleAlerts });
      }
      return Promise.resolve({});
    });
  });

  it('redireciona para /login quando não há sessão ativa', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<ProductsPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('oculta blocos gerenciais para OPERADOR e exibe Alertas de Vencimento e Consultar Lote', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (hasRole as jest.Mock).mockReturnValue(false);

    await act(async () => {
      render(<ProductsPage />);
    });

    expect(
      screen.getByRole('heading', { name: 'Produtos & Lotes' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Alertas de Vencimento (FEFO)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Consultar Lote por Etiqueta')).toBeInTheDocument();

    expect(screen.queryByText('Cadastrar Produto')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Curva ABC & Desativação'),
    ).not.toBeInTheDocument();
  });

  it('filtra alertas de vencimento por janela (7d/15d/30d/60d) e trata estados error e empty', async () => {
    let shouldFail = true;
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/batches/alerts/expiry?days=30') {
        if (shouldFail) {
          return Promise.reject(new Error('Falha ao buscar alertas'));
        }
        return Promise.resolve({ data: sampleAlerts });
      }
      if (endpoint === '/batches/alerts/expiry?days=7') {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });

    await act(async () => {
      render(<ProductsPage />);
    });

    await waitFor(() => {
      expect(screen.getByText('Falha ao buscar alertas')).toBeInTheDocument();
    });

    shouldFail = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );
    });

    await waitFor(() => {
      expect(screen.getByText('LOTE-3D')).toBeInTheDocument();
    });
    expect(screen.getByText('3d (Crítico)')).toBeInTheDocument();
    expect(screen.getByText('12d (Atenção)')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '7d' }));
    });

    expect(apiFetch).toHaveBeenCalledWith('/batches/alerts/expiry?days=7');
    expect(
      screen.getByText('Nenhum lote próximo do vencimento nesta janela'),
    ).toBeInTheDocument();
  });

  it('consulta lote por etiqueta com sucesso e trata 404', async () => {
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/batches/alerts/expiry')) {
        return Promise.resolve({ data: [] });
      }
      if (endpoint === '/batches/number/LOTE-OK') {
        return Promise.resolve({
          data: {
            id: 55,
            numeroLote: 'LOTE-OK',
            produtoId: 9,
            quantidade: 40,
            validade: '2027-06-01T00:00:00.000Z',
            produto: { sku: 'SKU-9', descricao: 'Café 500g' },
          },
        });
      }
      if (endpoint === '/batches/number/LOTE-404') {
        return Promise.reject(new Error('Lote não encontrado.'));
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<ProductsPage />);
    });

    const lookupInput = screen.getByLabelText('Número do Lote');
    fireEvent.change(lookupInput, { target: { value: 'LOTE-OK' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });

    expect(screen.getByText('LOTE-OK (#55)')).toBeInTheDocument();
    expect(screen.getByText('Café 500g')).toBeInTheDocument();

    fireEvent.change(lookupInput, { target: { value: 'LOTE-404' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Lote não encontrado.');
  });

  it('cadastra produto com sucesso e preserva campos ao falhar RN-PROD-001', async () => {
    let failDuplicate = true;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint.startsWith('/batches/alerts/expiry')) {
          return Promise.resolve({ data: [] });
        }
        if (endpoint === '/products' && options?.method === 'POST') {
          if (failDuplicate) {
            return Promise.reject(
              new Error('RN-PROD-001: SKU já cadastrado no sistema.'),
            );
          }
          return Promise.resolve({
            message: 'Produto registrado com sucesso',
            data: { id: 100 },
          });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<ProductsPage />);
    });

    const skuInput = screen.getByLabelText('SKU') as HTMLInputElement;
    const catInput = screen.getByLabelText('Categoria') as HTMLInputElement;
    const descInput = screen.getByLabelText('Descrição') as HTMLInputElement;

    fireEvent.change(skuInput, { target: { value: 'SKU-DUP' } });
    fireEvent.change(catInput, { target: { value: 'Laticínios' } });
    fireEvent.change(descInput, { target: { value: 'Leite Integral' } });
    fireEvent.change(screen.getByLabelText('Zona Térmica'), {
      target: { value: 'REFRIGERADO' },
    });
    fireEvent.click(screen.getByLabelText('Produto perecível'));

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Cadastrar Produto' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent('RN-PROD-001');
    expect(skuInput.value).toBe('SKU-DUP');
    expect(descInput.value).toBe('Leite Integral');

    failDuplicate = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Cadastrar Produto' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/products', {
      method: 'POST',
      body: JSON.stringify({
        sku: 'SKU-DUP',
        descricao: 'Leite Integral',
        categoria: 'Laticínios',
        perecivel: true,
        tipoZonaRequerida: 'REFRIGERADO',
      }),
    });
    expect(
      screen.getByText('Produto registrado com sucesso'),
    ).toBeInTheDocument();
    expect(skuInput.value).toBe('');
  });

  it('recalcula Curva ABC e desativa produto (sucesso e erros RN-PROD-002/003)', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint.startsWith('/batches/alerts/expiry')) {
          return Promise.resolve({ data: [] });
        }
        if (
          endpoint === '/products/classify-abc' &&
          options?.method === 'POST'
        ) {
          return Promise.resolve({
            message: 'Classificação ABC recalculada com sucesso',
            data: [
              {
                id: 10,
                sku: 'SKU-A',
                descricao: 'Arroz 5kg',
                categoria: 'Mercearia',
                perecivel: false,
                tipoZonaRequerida: 'SECO',
                curvaAbc: 'A',
                ativo: true,
              },
            ],
          });
        }
        if (endpoint === '/products/10/disable' && options?.method === 'PATCH') {
          return Promise.resolve({
            message: 'Produto desativado com sucesso',
            data: { id: 10, ativo: false },
          });
        }
        if (endpoint === '/products/99/disable' && options?.method === 'PATCH') {
          return Promise.reject(
            new Error('RN-PROD-002: Produto possui saldo ativo em estoque.'),
          );
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<ProductsPage />);
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Recalcular Curva ABC' }),
      );
    });

    expect(screen.getByText('#10 — SKU-A')).toBeInTheDocument();
    expect(screen.getByText('Curva A')).toBeInTheDocument();

    // Desativação inline na lista ABC
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    });

    expect(apiFetch).toHaveBeenCalledWith('/products/10/disable', {
      method: 'PATCH',
    });
    expect(
      screen.getByText('Produto desativado com sucesso'),
    ).toBeInTheDocument();

    // Desativação direta com erro RN-PROD-002
    fireEvent.change(
      screen.getByLabelText('ID do Produto para desativação direta'),
      { target: { value: '99' } },
    );
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Desativar Produto' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent('RN-PROD-002');
  });
});
