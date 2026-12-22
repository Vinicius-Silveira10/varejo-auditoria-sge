import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import InicioPage from './page';
import { getUser } from '@/lib/api';
import { fetchHomeOverview } from '@/services/inicio.service';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/inicio',
}));

jest.mock('@/lib/api', () => ({
  getUser: jest.fn(),
  apiFetch: jest.fn().mockResolvedValue({}),
  removeUser: jest.fn(),
}));

jest.mock('@/services/inicio.service', () => {
  const actual = jest.requireActual('@/services/inicio.service');
  return {
    ...actual,
    fetchHomeOverview: jest.fn(),
  };
});

describe('InicioPage (/inicio T-036)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor Fortal',
      perfil: 'GESTOR',
    });
  });

  it('deve redirecionar para /login quando nao houver sessao', async () => {
    (getUser as jest.Mock).mockReturnValue(null);
    render(<InicioPage />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/login');
    });
  });

  it('deve renderizar atalhos, 4 contadores e os 4 blocos operacionais em kg', async () => {
    (fetchHomeOverview as jest.Mock).mockResolvedValue({
      lowStock: {
        status: 'ok',
        total: 1,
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
            saldoTotal: 2.25,
            estoqueMinimo: 5,
            estoqueBaixo: true,
          },
        ],
      },
      pendingOrders: {
        status: 'ok',
        total: 1,
        data: [
          {
            id: 50,
            codigoPedido: 'SAI-20261222-1000',
            status: 'PENDENTE',
            valorTotal: 0,
            destino: 'Fortaleza - CE',
            cliente: {
              id: 1,
              nome: 'Tintas Fortal Ltda',
              documento: null,
              cidade: 'Fortaleza',
            },
            criadoEm: '2026-12-22T10:00:00Z',
            atualizadoEm: '2026-12-22T10:00:00Z',
            itens: [
              {
                id: 500,
                pedidoId: 50,
                produtoId: 10,
                quantidadeSolicitada: 3.5,
                quantidadeSeparada: 0,
              },
            ],
          },
        ],
      },
      recentEntries: {
        status: 'ok',
        total: 1,
        data: [
          {
            id: 900,
            tipo: 'ENTRADA',
            loteId: 70,
            quantidade: 12.5,
            motivo: 'Recebimento',
            criadoEm: '2026-12-22T09:00:00Z',
            lote: {
              id: 70,
              numeroLote: 'L-ENT-70',
              produto: {
                id: 10,
                sku: 'PIG-AZUL',
                descricao: 'Pigmento Azul Ultramar',
              },
            },
          },
        ],
      },
      recentExits: {
        status: 'ok',
        total: 1,
        data: [
          {
            id: 901,
            tipo: 'SAIDA',
            loteId: 71,
            quantidade: 1.375,
            motivo: 'Picking',
            criadoEm: '2026-12-22T11:00:00Z',
            lote: {
              id: 71,
              numeroLote: 'L-SAI-71',
              produto: {
                id: 11,
                sku: 'PIG-VERM',
                descricao: 'Pigmento Vermelho Óxido',
              },
            },
            pedido: {
              id: 49,
              codigoPedido: 'SAI-20261222-0800',
              destino: 'Caucaia',
              cliente: { id: 2, nome: 'Cliente Beta' },
            },
          },
        ],
      },
    });

    render(<InicioPage />);

    expect(
      await screen.findByText('SAI-20261222-1000'),
    ).toBeInTheDocument();
    expect(screen.getByText('2,25 kg')).toBeInTheDocument();
    expect(screen.getByText('3,5 kg')).toBeInTheDocument();
    expect(screen.getByText('+12,5 kg')).toBeInTheDocument();
    expect(screen.getByText('-1,375 kg')).toBeInTheDocument();
    expect(screen.getByText('Lote L-ENT-70')).toBeInTheDocument();
    expect(screen.getByText('Lote L-SAI-71')).toBeInTheDocument();
    expect(screen.getByText(/Cliente Beta/)).toBeInTheDocument();

    // Atalhos rápidos
    expect(
      screen.getByRole('link', { name: 'Nova Entrada' }),
    ).toHaveAttribute('href', '/entradas');
    expect(
      screen.getByRole('link', { name: 'Nova Saída' }),
    ).toHaveAttribute('href', '/saidas');
    expect(
      screen.getByRole('link', { name: 'Ver Estoque' }),
    ).toHaveAttribute('href', '/estoque');

    // Botão Atualizar recarrega os dados
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    await waitFor(() => {
      expect(fetchHomeOverview).toHaveBeenCalledTimes(2);
    });
  });

  it('deve exibir erro local e "—" no contador quando 1 bloco falhar sem derrubar os demais', async () => {
    (fetchHomeOverview as jest.Mock).mockResolvedValue({
      lowStock: { status: 'ok', total: 0, data: [] },
      pendingOrders: {
        status: 'error',
        error: 'Timeout ao listar pedidos',
      },
      recentEntries: { status: 'ok', total: 0, data: [] },
      recentExits: { status: 'ok', total: 0, data: [] },
    });

    render(<InicioPage />);

    expect(
      await screen.findByText('Timeout ao listar pedidos'),
    ).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Tudo em dia!')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma entrada recente')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma saída recente')).toBeInTheDocument();
  });
});
