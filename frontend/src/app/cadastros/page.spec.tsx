import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CadastrosPage from './page';
import { getUser } from '@/lib/api';
import {
  createAddress,
  createClient,
  createProduct,
  disableAddress,
  disableClient,
  disableProduct,
  getClientShipments,
  listAddresses,
  listClients,
  listProducts,
  updateClient,
} from '@/services/cadastros.service';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/cadastros',
}));

jest.mock('@/lib/api', () => ({
  getUser: jest.fn(),
  apiFetch: jest.fn().mockResolvedValue({}),
  removeUser: jest.fn(),
}));

jest.mock('@/services/cadastros.service', () => {
  const actual = jest.requireActual('@/services/cadastros.service');
  return {
    ...actual,
    listProducts: jest.fn(),
    createProduct: jest.fn(),
    disableProduct: jest.fn(),
    listClients: jest.fn(),
    createClient: jest.fn(),
    updateClient: jest.fn(),
    disableClient: jest.fn(),
    getClientShipments: jest.fn(),
    listAddresses: jest.fn(),
    createAddress: jest.fn(),
    disableAddress: jest.fn(),
  };
});

describe('CadastrosPage (/cadastros T-032)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor Fortal',
      perfil: 'GESTOR',
    });
    (listProducts as jest.Mock).mockResolvedValue({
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
      ],
      total: 1,
      page: 1,
      limit: 50,
    });
    (listClients as jest.Mock).mockResolvedValue({
      data: [
        {
          id: 1,
          nome: 'Tintas Fortal Ltda',
          documento: '12.345.678/0001-99',
          telefone: '(85) 99999-0000',
          email: 'compras@tintasfortal.com.br',
          cidade: 'Fortaleza',
          ativo: true,
          criadoEm: '2026-12-17T10:00:00Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
    });
    (listAddresses as jest.Mock).mockResolvedValue({
      data: [
        {
          id: 5,
          codigo: 'A-01-01',
          zona: 'Zona Seca',
          tipoZona: 'SECO',
          capacidade: 100,
          ocupado: 85.5,
          disponivel: 14.5,
          ativo: true,
          bloqueado: false,
        },
      ],
      total: 1,
      page: 1,
      limit: 50,
    });
  });

  it('deve redirecionar para /login quando nao houver sessao', async () => {
    (getUser as jest.Mock).mockReturnValue(null);
    render(<CadastrosPage />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/login');
    });
  });

  it('deve listar produtos com saldo em kg e Estoque baixo, cadastrar com estoqueMinimo e desativar inline', async () => {
    (createProduct as jest.Mock).mockResolvedValue({
      message: 'ok',
      data: { id: 11 },
    });
    (disableProduct as jest.Mock).mockResolvedValue({
      message: 'ok',
      data: { id: 10, ativo: false },
    });

    render(<CadastrosPage />);

    expect(
      await screen.findByText('Pigmento Azul Ultramar'),
    ).toBeInTheDocument();
    expect(screen.getByText('Estoque baixo')).toBeInTheDocument();
    expect(screen.getByText('2,5 kg')).toBeInTheDocument();

    // Busca
    fireEvent.change(screen.getByLabelText('Buscar produto'), {
      target: { value: 'Azul' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await waitFor(() => {
      expect(listProducts).toHaveBeenCalledWith('Azul');
    });

    // Cadastro com estoqueMinimo decimal
    fireEvent.change(screen.getByLabelText('SKU'), {
      target: { value: 'PIG-VERM' },
    });
    fireEvent.change(screen.getByLabelText('Descrição'), {
      target: { value: 'Pigmento Vermelho' },
    });
    fireEvent.change(screen.getByLabelText('Categoria'), {
      target: { value: 'Pigmentos' },
    });
    fireEvent.change(screen.getByLabelText('Estoque mínimo (kg)'), {
      target: { value: '3.25' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar Produto' }));

    await waitFor(() => {
      expect(createProduct).toHaveBeenCalledWith({
        sku: 'PIG-VERM',
        descricao: 'Pigmento Vermelho',
        categoria: 'Pigmentos',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        estoqueMinimo: 3.25,
      });
    });

    // Desativar inline
    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    await waitFor(() => {
      expect(disableProduct).toHaveBeenCalledWith(10);
    });
  });

  it('deve alternar para Clientes, cadastrar, editar, abrir Lotes enviados e desativar inline', async () => {
    (createClient as jest.Mock).mockResolvedValue({ data: { id: 2 } });
    (updateClient as jest.Mock).mockResolvedValue({ data: { id: 1 } });
    (disableClient as jest.Mock).mockResolvedValue({
      data: { id: 1, ativo: false },
    });
    (getClientShipments as jest.Mock).mockResolvedValue([
      {
        id: 77,
        tipo: 'EXPEDICAO',
        loteId: 42,
        quantidade: 1.375,
        motivo: 'Picking',
        criadoEm: '2026-12-17T12:00:00Z',
        lote: {
          id: 42,
          numeroLote: 'L-PIG-42',
          produto: { id: 10, sku: 'PIG-AZUL', descricao: 'Pigmento Azul' },
        },
        pedido: {
          id: 5,
          codigoPedido: 'PED-005',
          destino: 'Fortaleza - CE',
          cliente: { id: 1, nome: 'Tintas Fortal Ltda' },
        },
      },
    ]);

    render(<CadastrosPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Clientes' }));
    expect(await screen.findByText('Tintas Fortal Ltda')).toBeInTheDocument();

    // Abrir painel Lotes enviados
    fireEvent.click(screen.getByRole('button', { name: 'Lotes enviados' }));
    expect(
      await screen.findByText('Lotes enviados — Tintas Fortal Ltda'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Lote L-PIG-42')).toBeInTheDocument();
    expect(screen.getByText('1,375 kg')).toBeInTheDocument();
    expect(getClientShipments).toHaveBeenCalledWith(1);

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Fechar histórico de lotes enviados',
      }),
    );
    expect(
      screen.queryByText('Lotes enviados — Tintas Fortal Ltda'),
    ).not.toBeInTheDocument();

    // Editar cliente existente
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Cidade'), {
      target: { value: 'Caucaia' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Alterações' }));
    await waitFor(() => {
      expect(updateClient).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ nome: 'Tintas Fortal Ltda', cidade: 'Caucaia' }),
      );
    });

    // Cadastrar novo cliente
    fireEvent.change(screen.getByLabelText('Nome'), {
      target: { value: 'Cliente Novo' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar Cliente' }));
    await waitFor(() => {
      expect(createClient).toHaveBeenCalledWith({ nome: 'Cliente Novo' });
    });

    // Desativar inline
    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    await waitFor(() => {
      expect(disableClient).toHaveBeenCalledWith(1);
    });
  });

  it('deve alternar para Enderecos, exibir progressbar em kg, cadastrar com capacidade decimal e desativar inline', async () => {
    (createAddress as jest.Mock).mockResolvedValue({ data: { id: 6 } });
    (disableAddress as jest.Mock).mockResolvedValue({
      data: { id: 5, ativo: false },
    });

    render(<CadastrosPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Endereços' }));
    expect(await screen.findByText('A-01-01')).toBeInTheDocument();

    const bar = screen.getByRole('progressbar', {
      name: 'Ocupação do endereço A-01-01',
    });
    expect(bar).toHaveAttribute('aria-valuenow', '86');

    fireEvent.change(screen.getByLabelText('Código'), {
      target: { value: 'B-02-01' },
    });
    fireEvent.change(screen.getByLabelText('Zona'), {
      target: { value: 'Zona B' },
    });
    fireEvent.change(screen.getByLabelText('Capacidade (kg)'), {
      target: { value: '75.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar Endereço' }));

    await waitFor(() => {
      expect(createAddress).toHaveBeenCalledWith({
        codigo: 'B-02-01',
        zona: 'Zona B',
        capacidade: 75.5,
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    await waitFor(() => {
      expect(disableAddress).toHaveBeenCalledWith(5);
    });
  });

  it('deve ocultar acoes restritas para OPERADOR em ProductsTab e ClientsTab (T-038)', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador Fortal',
      perfil: 'OPERADOR',
    });

    render(<CadastrosPage />);

    expect(
      await screen.findByText('Pigmento Azul Ultramar'),
    ).toBeInTheDocument();
    expect(screen.getByText('Perfil Operador')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cadastrar Produto' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Desativar' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Clientes' }));
    expect(await screen.findByText('Tintas Fortal Ltda')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Lotes enviados' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Desativar' }),
    ).not.toBeInTheDocument();
  });

  it('deve limpar shipments antigos e exibir loading ao trocar de cliente no ClientShipmentsPanel (T-038)', async () => {
    (listClients as jest.Mock).mockResolvedValue({
      data: [
        {
          id: 1,
          nome: 'Cliente Um',
          documento: null,
          telefone: null,
          email: null,
          cidade: 'Fortaleza',
          ativo: true,
          criadoEm: '2026-12-17T10:00:00Z',
        },
        {
          id: 2,
          nome: 'Cliente Dois',
          documento: null,
          telefone: null,
          email: null,
          cidade: 'Caucaia',
          ativo: true,
          criadoEm: '2026-12-17T10:00:00Z',
        },
      ],
      total: 2,
      page: 1,
      limit: 50,
    });

    let resolveSecond!: (value: unknown) => void;
    const secondPromise = new Promise((resolve) => {
      resolveSecond = resolve;
    });

    (getClientShipments as jest.Mock)
      .mockResolvedValueOnce([
        {
          id: 77,
          tipo: 'EXPEDICAO',
          loteId: 42,
          quantidade: 1.5,
          motivo: 'Picking',
          criadoEm: '2026-12-17T12:00:00Z',
          lote: {
            id: 42,
            numeroLote: 'L-CLI-1',
            produto: { id: 10, sku: 'PIG-1', descricao: 'Pigmento Um' },
          },
        },
      ])
      .mockReturnValueOnce(secondPromise);

    render(<CadastrosPage />);
    fireEvent.click(screen.getByRole('tab', { name: 'Clientes' }));
    expect(await screen.findByText('Cliente Um')).toBeInTheDocument();

    const buttons = screen.getAllByRole('button', { name: 'Lotes enviados' });
    fireEvent.click(buttons[0]);
    expect(await screen.findByText('Lote L-CLI-1')).toBeInTheDocument();

    // Troca para Cliente Dois: deve limpar L-CLI-1 imediatamente e mostrar loading
    fireEvent.click(buttons[1]);
    await waitFor(() => {
      expect(screen.queryByText('Lote L-CLI-1')).not.toBeInTheDocument();
      expect(
        screen.getByText('Carregando lotes enviados...'),
      ).toBeInTheDocument();
    });

    resolveSecond([
      {
        id: 88,
        tipo: 'EXPEDICAO',
        loteId: 43,
        quantidade: 2.25,
        motivo: 'Picking',
        criadoEm: '2026-12-18T12:00:00Z',
        lote: {
          id: 43,
          numeroLote: 'L-CLI-2',
          produto: { id: 11, sku: 'PIG-2', descricao: 'Pigmento Dois' },
        },
      },
    ]);

    expect(await screen.findByText('Lote L-CLI-2')).toBeInTheDocument();
  });
});
