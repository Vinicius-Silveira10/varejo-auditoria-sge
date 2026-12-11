import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import ReceiveBatchPage from './page';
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
  usePathname: () => '/',
}));

type SocketHandler = (payload?: unknown) => void;
const socketHandlers: Record<string, SocketHandler> = {};
const mockSocketDisconnect = jest.fn();

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({
    on: jest.fn((event: string, cb: SocketHandler) => {
      socketHandlers[event] = cb;
    }),
    disconnect: mockSocketDisconnect,
  })),
}));

const samplePendingBatches = [
  {
    loteId: 101,
    numeroLote: 'LOTE-PEND-01',
    produtoId: 12,
    produtoSku: 'SKU-012',
    produtoDescricao: 'Arroz Tipo 1 5kg',
    quantidadeTotal: 80,
    quantidadePendente: 80,
    validade: '2027-06-15T00:00:00.000Z',
  },
];

describe('ReceiveBatchPage (/)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(socketHandlers).forEach((key) => {
      delete socketHandlers[key];
    });
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Carlos',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/batches/pending-putaway') {
        return Promise.resolve({ data: samplePendingBatches });
      }
      return Promise.resolve({});
    });
  });

  it('redireciona para /login quando usuário não está autenticado', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('renderiza dentro do AppShell com título Recebimento e lista de lotes pendentes', async () => {
    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    expect(
      screen.getByRole('heading', { name: 'Recebimento' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/RN-REC-003/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/RN-REC-001/).length).toBeGreaterThanOrEqual(1);

    await waitFor(() => {
      expect(screen.getByText('LOTE-PEND-01')).toBeInTheDocument();
    });
    expect(screen.getByText('Arroz Tipo 1 5kg')).toBeInTheDocument();
  });

  it('envia POST /batches, exibe feedback/toast, limpa o formulário e atualiza pendentes', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/batches' && options?.method === 'POST') {
          return Promise.resolve({
            message: 'Lote recebido com sucesso',
            data: { id: 202, numeroLote: 'L-202', produtoId: 5, quantidade: 30 },
          });
        }
        if (endpoint === '/batches/pending-putaway') {
          return Promise.resolve({ data: samplePendingBatches });
        }
        return Promise.resolve({});
      },
    );

    const dispatchSpy = jest.spyOn(window, 'dispatchEvent');

    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    fireEvent.change(screen.getByLabelText('ID do Produto'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Número do Lote'), {
      target: { value: 'L-202' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade'), {
      target: { value: '30' },
    });
    fireEvent.change(screen.getByLabelText('Custo de Aquisição (R$)'), {
      target: { value: '18.75' },
    });
    fireEvent.change(screen.getByLabelText('Data de Validade'), {
      target: { value: '2027-02-20' },
    });
    fireEvent.change(screen.getByLabelText('ID da NF-e'), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByLabelText('Evidência (URL)'), {
      target: { value: 'https://cdn.local/lote-202.jpg' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar Recebimento' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/batches', {
      method: 'POST',
      body: JSON.stringify({
        produtoId: 5,
        numeroLote: 'L-202',
        quantidade: 30,
        custoAquisicao: 18.75,
        validade: '2027-02-20',
        evidenciaUrl: 'https://cdn.local/lote-202.jpg',
        notaFiscalId: 9,
      }),
    });

    expect(screen.getByText('Lote recebido com sucesso')).toBeInTheDocument();
    expect(
      (screen.getByLabelText('ID do Produto') as HTMLInputElement).value,
    ).toBe('');
    expect(
      (screen.getByLabelText('Número do Lote') as HTMLInputElement).value,
    ).toBe('');

    const toastEvent = dispatchSpy.mock.calls.find(
      (call) => call[0].type === 'custom-toast',
    );
    expect(toastEvent).toBeDefined();

    const pendingCalls = (apiFetch as jest.Mock).mock.calls.filter(
      (call) => call[0] === '/batches/pending-putaway',
    );
    expect(pendingCalls.length).toBeGreaterThanOrEqual(2);
  });

  it('exibe erro inline quando POST /batches falha por regra de negócio (RN-REC-003)', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/batches' && options?.method === 'POST') {
          return Promise.reject(
            new Error(
              'RN-REC-003: Produtos perecíveis exigem validade e evidência.',
            ),
          );
        }
        if (endpoint === '/batches/pending-putaway') {
          return Promise.resolve({ data: [] });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    fireEvent.change(screen.getByLabelText('ID do Produto'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Número do Lote'), {
      target: { value: 'L-PERECIVEL' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByLabelText('Custo de Aquisição (R$)'), {
      target: { value: '10.00' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar Recebimento' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent('RN-REC-003');
  });

  it('oculta seção de importação de XML NF-e para perfil OPERADOR', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (hasRole as jest.Mock).mockReturnValue(false);

    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    expect(screen.queryByText('Importar NF-e (XML)')).not.toBeInTheDocument();
  });

  it('permite importar XML NF-e para GESTOR/ADMIN, preencher notaFiscalId e tratar 409 RN-REC-002', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/nfe/process' && options?.method === 'POST') {
          const parsed = JSON.parse(String(options.body));
          if (parsed.xmlContent.includes('DUPLICADA')) {
            return Promise.reject(
              new Error('RN-REC-002: Chave de acesso já processada (409).'),
            );
          }
          return Promise.resolve({
            message: 'NF-e processada com divergências.',
            data: {
              notaFiscalId: 88,
              chaveAcesso: '35261200000000000100550010000000881000000088',
              status: 'DIVERGENTE',
              divergencias: ['Quantidade divergente acima de 2% no SKU-012'],
              lotesGerados: 0,
            },
          });
        }
        if (endpoint === '/batches/pending-putaway') {
          return Promise.resolve({ data: [] });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    const xmlTextarea = screen.getByLabelText('Conteúdo XML da NF-e');
    fireEvent.change(xmlTextarea, {
      target: { value: '<nfeProc>VALIDA</nfeProc>' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Processar XML' }));
    });

    expect(screen.getByText('DIVERGENTE')).toBeInTheDocument();
    expect(screen.getByText('NF-e #88')).toBeInTheDocument();
    expect(
      screen.getByText('Quantidade divergente acima de 2% no SKU-012'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Usar no formulário' }),
    );
    expect(
      (screen.getByLabelText('ID da NF-e') as HTMLInputElement).value,
    ).toBe('88');

    fireEvent.change(xmlTextarea, {
      target: { value: '<nfeProc>DUPLICADA</nfeProc>' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Processar XML' }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/NF-e duplicada/i);
    expect(screen.getByRole('alert')).toHaveTextContent(/RN-REC-002/);
  });

  it('trata estados empty, error (com Tentar novamente) e atualização via WebSocket batch:received', async () => {
    let shouldFail = true;
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/batches/pending-putaway') {
        if (shouldFail) {
          return Promise.reject(new Error('Falha ao consultar pendentes'));
        }
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    await waitFor(() => {
      expect(
        screen.getByText('Falha ao consultar pendentes'),
      ).toBeInTheDocument();
    });

    shouldFail = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText('Nenhum lote aguardando armazenagem'),
      ).toBeInTheDocument();
    });

    act(() => {
      socketHandlers['connect']?.();
    });
    expect(screen.getByText('Ao vivo')).toBeInTheDocument();

    const callsBeforeWs = (apiFetch as jest.Mock).mock.calls.filter(
      (c) => c[0] === '/batches/pending-putaway',
    ).length;

    await act(async () => {
      socketHandlers['dashboard:update']?.({ type: 'batch:received' });
    });

    const callsAfterWs = (apiFetch as jest.Mock).mock.calls.filter(
      (c) => c[0] === '/batches/pending-putaway',
    ).length;
    expect(callsAfterWs).toBe(callsBeforeWs + 1);

    // Eventos de outro domínio não devem disparar refresh de pendentes
    await act(async () => {
      socketHandlers['dashboard:update']?.({ type: 'order:picked' });
    });
    const callsAfterOtherEvent = (apiFetch as jest.Mock).mock.calls.filter(
      (c) => c[0] === '/batches/pending-putaway',
    ).length;
    expect(callsAfterOtherEvent).toBe(callsAfterWs);

    // Desconexão volta status para Offline e botão Atualizar refaz a busca
    act(() => {
      socketHandlers['disconnect']?.();
    });
    expect(screen.getByText('Offline')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Atualizar lotes pendentes' }),
      );
    });
    const callsAfterManualRefresh = (apiFetch as jest.Mock).mock.calls.filter(
      (c) => c[0] === '/batches/pending-putaway',
    ).length;
    expect(callsAfterManualRefresh).toBe(callsAfterWs + 1);
  });

  it('permite upload de arquivo .xml para NF-e CONFERIDO e preserva campos do formulário em erro RN-REC-001', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/nfe/process' && options?.method === 'POST') {
          return Promise.resolve({
            message: 'NF-e conferida com sucesso.',
            data: {
              notaFiscalId: 91,
              chaveAcesso: '35261200000000000100550010000000911000000091',
              status: 'CONFERIDO',
              divergencias: [],
              lotesGerados: 3,
            },
          });
        }
        if (endpoint === '/batches' && options?.method === 'POST') {
          return Promise.reject(
            new Error('RN-REC-001: Divergência física acima da tolerância de 2%.'),
          );
        }
        if (endpoint === '/batches/pending-putaway') {
          return Promise.resolve({ data: [] });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<ReceiveBatchPage />);
    });

    const xmlFile = {
      name: 'nota-91.xml',
      text: jest.fn().mockResolvedValue('<nfeProc>CONFERIDA</nfeProc>'),
    };
    const fileInput = screen.getByLabelText('Carregar arquivo .xml');
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [xmlFile] } });
    });

    expect(
      (screen.getByLabelText('Conteúdo XML da NF-e') as HTMLTextAreaElement)
        .value,
    ).toBe('<nfeProc>CONFERIDA</nfeProc>');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Processar XML' }));
    });

    expect(screen.getByText('CONFERIDO')).toBeInTheDocument();
    expect(screen.getByText('NF-e #91')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    // Submete lote com erro RN-REC-001 e garante que o formulário não foi limpo
    fireEvent.change(screen.getByLabelText('ID do Produto'), {
      target: { value: '7' },
    });
    fireEvent.change(screen.getByLabelText('Número do Lote'), {
      target: { value: 'L-DIV-01' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade'), {
      target: { value: '120' },
    });
    fireEvent.change(screen.getByLabelText('Custo de Aquisição (R$)'), {
      target: { value: '9.90' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Confirmar Recebimento' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/RN-REC-001/);
    expect(
      (screen.getByLabelText('Número do Lote') as HTMLInputElement).value,
    ).toBe('L-DIV-01');
  });
});
