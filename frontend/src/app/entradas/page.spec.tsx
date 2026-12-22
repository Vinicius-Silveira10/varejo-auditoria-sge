import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EntradasPage from './page';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import {
  allocateBatchToAddress,
  createEntryBatch,
  listAddressesForEntry,
  listPendingDockBatches,
  listProductsForEntry,
  listRecentEntries,
  processNfeXmlEntry,
} from '@/services/entradas.service';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/entradas',
}));

jest.mock('@/lib/api', () => ({
  getUser: jest.fn(),
  apiFetch: jest.fn().mockResolvedValue({}),
  removeUser: jest.fn(),
}));

jest.mock('@/lib/auth', () => ({
  hasRole: jest.fn(),
}));

jest.mock('@/services/entradas.service', () => {
  const actual = jest.requireActual('@/services/entradas.service');
  return {
    ...actual,
    listProductsForEntry: jest.fn(),
    listAddressesForEntry: jest.fn(),
    createEntryBatch: jest.fn(),
    allocateBatchToAddress: jest.fn(),
    processNfeXmlEntry: jest.fn(),
    listPendingDockBatches: jest.fn(),
    listRecentEntries: jest.fn(),
  };
});

describe('EntradasPage (/entradas T-034)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor Fortal',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);

    (listProductsForEntry as jest.Mock).mockResolvedValue([
      {
        id: 10,
        sku: 'PIG-AZUL',
        descricao: 'Pigmento Azul Ultramar',
        categoria: 'Pigmentos',
        perecivel: false,
        tipoZonaRequerida: 'SECO',
        custoMedio: 40,
        ativo: true,
        saldoTotal: 10.5,
        estoqueMinimo: 5,
        estoqueBaixo: false,
      },
      {
        id: 11,
        sku: 'PIG-PEREC',
        descricao: 'Pigmento Orgânico Perecível',
        categoria: 'Pigmentos',
        perecivel: true,
        tipoZonaRequerida: 'REFRIGERADO',
        custoMedio: 60,
        ativo: true,
        saldoTotal: 2,
        estoqueMinimo: 5,
        estoqueBaixo: true,
      },
    ]);
    (listAddressesForEntry as jest.Mock).mockResolvedValue([
      {
        id: 5,
        codigo: 'A-01-01',
        zona: 'Zona Seca',
        tipoZona: 'SECO',
        capacidade: 100,
        ocupado: 20,
        disponivel: 80,
        ativo: true,
        bloqueado: false,
      },
    ]);
    (listPendingDockBatches as jest.Mock).mockResolvedValue([
      {
        loteId: 70,
        numeroLote: 'L-DOCA-70',
        produtoId: 10,
        produtoSku: 'PIG-AZUL',
        produtoDescricao: 'Pigmento Azul Ultramar',
        quantidadeTotal: 5.5,
        quantidadePendente: 5.5,
        validade: null,
      },
    ]);
    (listRecentEntries as jest.Mock).mockResolvedValue([
      {
        id: 900,
        tipo: 'ENTRADA',
        loteId: 70,
        quantidade: 5.5,
        motivo: 'Recebimento',
        enderecoDestinoId: null,
        criadoEm: '2026-12-22T14:00:00Z',
        lote: {
          id: 70,
          numeroLote: 'L-DOCA-70',
          produto: {
            id: 10,
            sku: 'PIG-AZUL',
            descricao: 'Pigmento Azul Ultramar',
          },
        },
      },
    ]);
  });

  it('deve redirecionar para /login quando nao houver sessao', async () => {
    (getUser as jest.Mock).mockReturnValue(null);
    render(<EntradasPage />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/login');
    });
  });

  it('deve registrar entrada com endereco direto (POST /batches + POST /addresses/putaway)', async () => {
    (createEntryBatch as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 88, numeroLote: 'L-2026-88', produtoId: 10, quantidade: 12.5 },
    });
    (allocateBatchToAddress as jest.Mock).mockResolvedValueOnce({
      data: { id: 901 },
    });

    render(<EntradasPage />);

    const productSelect = await screen.findByLabelText('Pigmento / Produto');
    await waitFor(() => {
      expect(productSelect).not.toBeDisabled();
    });

    fireEvent.change(productSelect, { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Número do Lote'), {
      target: { value: 'L-2026-88' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade (kg)'), {
      target: { value: '12.5' },
    });
    fireEvent.change(screen.getByLabelText('Custo de Aquisição (R$)'), {
      target: { value: '45.90' },
    });
    fireEvent.change(screen.getByLabelText('Endereço (opcional)'), {
      target: { value: '5' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Registrar Entrada' }));

    await waitFor(() => {
      expect(createEntryBatch).toHaveBeenCalledWith({
        produtoId: 10,
        numeroLote: 'L-2026-88',
        quantidade: 12.5,
        custoAquisicao: 45.9,
      });
      expect(allocateBatchToAddress).toHaveBeenCalledWith({
        loteId: 88,
        enderecoDestinoId: 5,
        quantidade: 12.5,
      });
    });

    expect(
      await screen.findByText(
        'Entrada registrada e lote alocado no endereço com sucesso.',
      ),
    ).toBeInTheDocument();
  });

  it('deve exibir alerta ambar quando POST /batches cria o lote mas POST /addresses/putaway falha', async () => {
    (createEntryBatch as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: { id: 89, numeroLote: 'L-DOCA-89', produtoId: 10, quantidade: 2.5 },
    });
    (allocateBatchToAddress as jest.Mock).mockRejectedValueOnce(
      new Error('RN-ARM-001: Capacidade excedida.'),
    );

    render(<EntradasPage />);

    const productSelect = await screen.findByLabelText('Pigmento / Produto');
    await waitFor(() => expect(productSelect).not.toBeDisabled());

    fireEvent.change(productSelect, { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Número do Lote'), {
      target: { value: 'L-DOCA-89' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade (kg)'), {
      target: { value: '2.5' },
    });
    fireEvent.change(screen.getByLabelText('Custo de Aquisição (R$)'), {
      target: { value: '30' },
    });
    fireEvent.change(screen.getByLabelText('Endereço (opcional)'), {
      target: { value: '5' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Registrar Entrada' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('L-DOCA-89');
    expect(alert).toHaveTextContent('RN-ARM-001');
  });

  it('deve ocultar card XML NF-e para OPERADOR e exibir/processar NF-e para GESTOR/ADMIN', async () => {
    (hasRole as jest.Mock).mockReturnValueOnce(false);
    const { unmount } = render(<EntradasPage />);
    expect(screen.queryByText('Importar XML NF-e')).not.toBeInTheDocument();
    unmount();

    (hasRole as jest.Mock).mockReturnValue(true);
    (processNfeXmlEntry as jest.Mock).mockResolvedValueOnce({
      message: 'ok',
      data: {
        notaFiscalId: 12,
        chaveAcesso: '123',
        status: 'CONFERIDO',
        divergencias: [],
        lotesGerados: 2,
      },
    });

    render(<EntradasPage />);
    expect(screen.getByText('Importar XML NF-e')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Ou cole o conteúdo XML da NF-e'), {
      target: { value: '<nfeProc><NFe /></nfeProc>' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Processar NF-e' }));

    expect(await screen.findByText('CONFERIDO')).toBeInTheDocument();
    expect(screen.getByText('Lotes gerados: 2')).toBeInTheDocument();
  });

  it('deve alocar lote em doca rapidamente por codigo/zona e listar ultimas entradas', async () => {
    (allocateBatchToAddress as jest.Mock).mockResolvedValueOnce({
      data: { id: 902 },
    });

    render(<EntradasPage />);

    expect(await screen.findByText('L-DOCA-70')).toBeInTheDocument();
    expect(screen.getByText('+5,5 kg')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Alocar' }));
    fireEvent.change(screen.getByLabelText('Escolher endereço'), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => {
      expect(allocateBatchToAddress).toHaveBeenCalledWith({
        loteId: 70,
        enderecoDestinoId: 5,
        quantidade: 5.5,
      });
    });
  });
});
