import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SaidasPage from './page';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import {
  cancelExitOrder,
  createExitOrder,
  dispatchExitOrder,
  listAvailableBatchesForProduct,
  listClientsForExit,
  listExitOrders,
  listProductsForExit,
} from '@/services/saidas.service';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/saidas',
}));

jest.mock('@/lib/api', () => ({
  getUser: jest.fn(),
  apiFetch: jest.fn().mockResolvedValue({}),
  removeUser: jest.fn(),
}));

jest.mock('@/lib/auth', () => ({
  hasRole: jest.fn(),
}));

jest.mock('@/services/saidas.service', () => {
  const actual = jest.requireActual('@/services/saidas.service');
  return {
    ...actual,
    listClientsForExit: jest.fn(),
    listProductsForExit: jest.fn(),
    listAvailableBatchesForProduct: jest.fn(),
    listExitOrders: jest.fn(),
    createExitOrder: jest.fn(),
    dispatchExitOrder: jest.fn(),
    cancelExitOrder: jest.fn(),
  };
});

describe('SaidasPage (/saidas T-035)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor Fortal',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);

    (listClientsForExit as jest.Mock).mockResolvedValue([
      {
        id: 1,
        nome: 'Tintas Fortal Ltda',
        documento: '12.345.678/0001-99',
        telefone: null,
        email: null,
        cidade: 'Fortaleza',
        ativo: true,
        criadoEm: '2026-12-22T00:00:00Z',
      },
    ]);
    (listProductsForExit as jest.Mock).mockResolvedValue([
      {
        id: 10,
        sku: 'PIG-AZUL',
        descricao: 'Pigmento Azul Ultramar',
        categoria: 'Pigmentos',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 40,
        ativo: true,
        saldoTotal: 15.5,
        estoqueMinimo: 5,
        estoqueBaixo: false,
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
        saldoTotal: 8.25,
        estoqueMinimo: 5,
        estoqueBaixo: false,
      },
    ]);
    (listAvailableBatchesForProduct as jest.Mock).mockResolvedValue([
      {
        id: 42,
        numeroLote: 'L-PIG-42',
        produtoId: 10,
        quantidade: 10.5,
        validade: '2027-06-01T00:00:00Z',
        ativo: true,
        emInventario: false,
        alocacoes: [],
      },
    ]);
    (listExitOrders as jest.Mock).mockResolvedValue([
      {
        id: 50,
        codigoPedido: 'SAI-20261222-1000',
        status: 'PENDENTE',
        valorTotal: 0,
        clienteId: 1,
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
            loteId: 42,
            quantidadeSolicitada: 2.5,
            quantidadeSeparada: 0,
            produto: {
              id: 10,
              sku: 'PIG-AZUL',
              descricao: 'Pigmento Azul Ultramar',
            },
            lote: {
              id: 42,
              numeroLote: 'L-PIG-42',
              validade: '2027-06-01T00:00:00Z',
            },
          },
        ],
      },
    ]);
  });

  it('deve redirecionar para /login quando nao houver sessao', async () => {
    (getUser as jest.Mock).mockReturnValue(null);
    render(<SaidasPage />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/login');
    });
  });

  it('deve exibir aviso discreto no lugar do formulario Nova Saida para OPERADOR', async () => {
    (hasRole as jest.Mock).mockReturnValue(false);
    render(<SaidasPage />);

    expect(await screen.findByText('Perfil Operador')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Criar Pedido de Saída' }),
    ).not.toBeInTheDocument();
    expect(await screen.findByText('SAI-20261222-1000')).toBeInTheDocument();
  });

  it('deve criar pedido com cliente, destino, multiplos pigmentos e lote especifico', async () => {
    (createExitOrder as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 51 },
    });

    render(<SaidasPage />);

    const prodSelect1 = await screen.findByLabelText('Pigmento 1');
    await waitFor(() => expect(prodSelect1).not.toBeDisabled());

    fireEvent.change(screen.getByLabelText('Código do Pedido'), {
      target: { value: 'SAI-TESTE-01' },
    });
    fireEvent.change(screen.getByLabelText('Cliente (opcional)'), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText('Destino (opcional)'), {
      target: { value: 'Obra Centro' },
    });

    // Item 1 com lote específico
    fireEvent.change(prodSelect1, { target: { value: '10' } });
    await waitFor(() => {
      expect(listAvailableBatchesForProduct).toHaveBeenCalledWith(10);
    });
    const batchSelect1 = screen.getByLabelText('Lote 1 (opcional)');
    await waitFor(() => expect(batchSelect1).not.toBeDisabled());
    fireEvent.change(batchSelect1, { target: { value: '42' } });
    fireEvent.change(screen.getByLabelText('Quantidade 1 (kg)'), {
      target: { value: '2.5' },
    });

    // Adicionar item 2 com FEFO automático
    fireEvent.click(
      screen.getByRole('button', { name: /Adicionar pigmento/i }),
    );
    fireEvent.change(screen.getByLabelText('Pigmento 2'), {
      target: { value: '11' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade 2 (kg)'), {
      target: { value: '1.375' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Criar Pedido de Saída' }),
    );

    await waitFor(() => {
      expect(createExitOrder).toHaveBeenCalledWith({
        codigoPedido: 'SAI-TESTE-01',
        clienteId: 1,
        destino: 'Obra Centro',
        itens: [
          { produtoId: 10, loteId: 42, quantidadeSolicitada: 2.5 },
          { produtoId: 11, quantidadeSolicitada: 1.375 },
        ],
      });
    });
  });

  it('deve marcar pedido como Enviado diretamente (POST /orders/:id/dispatch), cancelar com confirmacao explicita e alternar para aba Enviados', async () => {
    (dispatchExitOrder as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: {},
    });
    (cancelExitOrder as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 50, cancelled: true },
    });

    render(<SaidasPage />);

    expect(await screen.findByText('SAI-20261222-1000')).toBeInTheDocument();
    expect(screen.getByText('Lote L-PIG-42')).toBeInTheDocument();
    expect(screen.getByText('2,5 kg')).toBeInTheDocument();

    // Despacho direto sem dupla conferência
    fireEvent.click(
      screen.getByRole('button', { name: /Marcar como Enviado/i }),
    );
    await waitFor(() => {
      expect(dispatchExitOrder).toHaveBeenCalledWith(50);
    });

    // Cancelamento exige confirmação explícita inline
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(cancelExitOrder).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole('button', { name: 'Confirmar cancelamento' }),
    );
    await waitFor(() => {
      expect(cancelExitOrder).toHaveBeenCalledWith(50);
    });

    // Alternar para aba Enviados
    fireEvent.click(screen.getByRole('tab', { name: 'Enviados' }));
    await waitFor(() => {
      expect(listExitOrders).toHaveBeenCalledWith('EXPEDIDO');
    });
  });

  it('deve invalidar cache de lotes em NewExitOrderCard ao despachar pedido (T-038)', async () => {
    (dispatchExitOrder as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: {},
    });

    render(<SaidasPage />);

    const prodSelect1 = await screen.findByLabelText('Pigmento 1');
    await waitFor(() => expect(prodSelect1).not.toBeDisabled());

    fireEvent.change(prodSelect1, { target: { value: '10' } });
    await waitFor(() => {
      expect(listAvailableBatchesForProduct).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Marcar como Enviado/i }),
    );
    await waitFor(() => {
      expect(dispatchExitOrder).toHaveBeenCalledWith(50);
    });
    await waitFor(() => {
      expect(listAvailableBatchesForProduct).toHaveBeenCalledTimes(2);
    });
  });
});
