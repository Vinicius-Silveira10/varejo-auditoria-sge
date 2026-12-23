import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EstoquePage from './page';
import { getUser } from '@/lib/api';
import {
  listProductBatches,
  listStockProducts,
} from '@/services/estoque.service';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/estoque',
}));

jest.mock('@/lib/api', () => ({
  getUser: jest.fn(),
  apiFetch: jest.fn().mockResolvedValue({}),
  removeUser: jest.fn(),
}));

jest.mock('@/services/estoque.service', () => {
  const actual = jest.requireActual('@/services/estoque.service');
  return {
    ...actual,
    listStockProducts: jest.fn(),
    listProductBatches: jest.fn(),
  };
});

describe('EstoquePage (/estoque T-033)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Operador Fortal',
      perfil: 'OPERADOR',
    });
    (listStockProducts as jest.Mock).mockResolvedValue({
      data: [
        {
          id: 10,
          sku: 'PIG-AZUL',
          descricao: 'Pigmento Azul Ultramar',
          categoria: 'Pigmentos',
          perecivel: false,
          tipoZonaRequerida: 'SECO',
          custoMedio: 40,
          ativo: true,
          saldoTotal: 2.5,
          estoqueMinimo: 5,
          estoqueBaixo: true,
        },
        {
          id: 11,
          sku: 'PIG-VERM',
          descricao: 'Pigmento Vermelho Óxido',
          categoria: 'Pigmentos',
          perecivel: false,
          tipoZonaRequerida: 'SECO',
          custoMedio: 35,
          ativo: true,
          saldoTotal: 15.75,
          estoqueMinimo: 5,
          estoqueBaixo: false,
        },
      ],
      total: 2,
      page: 1,
      limit: 50,
    });
    (listProductBatches as jest.Mock).mockResolvedValue({
      data: [
        {
          id: 100,
          numeroLote: 'L-PIG-100',
          produtoId: 10,
          quantidade: 1.5,
          validade: '2020-01-01T00:00:00Z',
          ativo: true,
          emInventario: false,
          alocacoes: [
            {
              enderecoId: 5,
              codigo: 'A-01-01',
              zona: 'Zona A',
              quantidadeAlocada: 1.5,
            },
          ],
        },
        {
          id: 101,
          numeroLote: 'L-PIG-101',
          produtoId: 10,
          quantidade: 1,
          validade: null,
          ativo: true,
          emInventario: false,
          alocacoes: [],
        },
      ],
      total: 2,
      page: 1,
      limit: 50,
    });
  });

  it('deve redirecionar para /login sem sessao', async () => {
    (getUser as jest.Mock).mockReturnValue(null);
    render(<EstoquePage />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/login');
    });
  });

  it('deve listar pigmentos com saldo em kg, Estoque baixo, busca, toggle estoque baixo e atalhos', async () => {
    render(<EstoquePage />);

    expect(
      await screen.findByText('Pigmento Azul Ultramar'),
    ).toBeInTheDocument();
    expect(screen.getByText('Estoque baixo')).toBeInTheDocument();
    expect(screen.getByText('2,5 kg')).toBeInTheDocument();
    expect(screen.getByText('15,75 kg')).toBeInTheDocument();

    // Atalhos rápidos no card
    expect(
      screen
        .getAllByRole('link', { name: 'Entradas' })
        .some((link) => link.getAttribute('href') === '/entradas'),
    ).toBe(true);
    expect(
      screen
        .getAllByRole('link', { name: 'Saídas' })
        .some((link) => link.getAttribute('href') === '/saidas'),
    ).toBe(true);

    // Busca
    fireEvent.change(screen.getByLabelText('Buscar pigmento'), {
      target: { value: 'Azul' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => {
      expect(listStockProducts).toHaveBeenCalledWith({
        search: 'Azul',
        lowStock: false,
      });
    });

    // Toggle Somente estoque baixo
    const lowStockBtn = screen.getByRole('button', {
      name: 'Somente estoque baixo',
    });
    fireEvent.click(lowStockBtn);
    await waitFor(() => {
      expect(listStockProducts).toHaveBeenCalledWith({
        search: 'Azul',
        lowStock: true,
      });
    });
  });

  it('deve exibir lotes, validade FEFO, localizacoes fisicas e alternar Mostrar zerados ao selecionar pigmento', async () => {
    render(<EstoquePage />);

    // Estado inicial sem seleção
    expect(await screen.findByText('Selecione um pigmento')).toBeInTheDocument();

    // Seleciona Pigmento Azul Ultramar
    fireEvent.click(
      screen.getByRole('button', { name: /Pigmento Azul Ultramar/i }),
    );

    expect(await screen.findByText('L-PIG-100')).toBeInTheDocument();
    expect(screen.getByText('L-PIG-101')).toBeInTheDocument();
    expect(screen.getByText(/Vencido/)).toBeInTheDocument();
    expect(screen.getByText(/A-01-01 \(Zona A\) · 1,5 kg/)).toBeInTheDocument();
    expect(screen.getByText('Em doca / sem endereço')).toBeInTheDocument();
    expect(listProductBatches).toHaveBeenCalledWith({
      produtoId: 10,
      onlyAvailable: true,
    });

    // Toggle Mostrar zerados
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar zerados' }));
    await waitFor(() => {
      expect(listProductBatches).toHaveBeenCalledWith({
        produtoId: 10,
        onlyAvailable: false,
      });
    });
  });

  it('deve ignorar resposta atrasada de fetchBatches ao trocar de pigmento rapidamente (T-038)', async () => {
    let resolveSlow!: (value: unknown) => void;
    const slowPromise = new Promise((resolve) => {
      resolveSlow = resolve;
    });

    (listProductBatches as jest.Mock)
      .mockReturnValueOnce(slowPromise)
      .mockResolvedValueOnce({
        data: [
          {
            id: 202,
            numeroLote: 'L-VERM-202',
            produtoId: 11,
            quantidade: 5.25,
            validade: null,
            ativo: true,
            emInventario: false,
            alocacoes: [],
          },
        ],
        total: 1,
        page: 1,
        limit: 50,
      });

    render(<EstoquePage />);
    expect(
      await screen.findByText('Pigmento Azul Ultramar'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Pigmento Azul Ultramar/i }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Pigmento Vermelho Óxido/i }),
    );

    expect(await screen.findByText('L-VERM-202')).toBeInTheDocument();

    resolveSlow({
      data: [
        {
          id: 100,
          numeroLote: 'L-AZUL-ATRASADO',
          produtoId: 10,
          quantidade: 1,
          validade: null,
          ativo: true,
          emInventario: false,
          alocacoes: [],
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
    });

    await waitFor(() => {
      expect(screen.getByText('L-VERM-202')).toBeInTheDocument();
      expect(screen.queryByText('L-AZUL-ATRASADO')).not.toBeInTheDocument();
    });
  });
});
