import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import MovementsPage from './page';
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
  usePathname: () => '/movements',
}));

const sampleHistory = [
  {
    id: 1,
    tipo: 'ENTRADA',
    loteId: 42,
    quantidade: 100,
    enderecoOrigemId: null,
    enderecoDestinoId: 5,
    motivo: 'Recebimento inicial',
    dataHora: '2026-12-11T10:00:00.000Z',
  },
  {
    id: 2,
    tipo: 'SAIDA',
    loteId: 42,
    quantidade: 20,
    enderecoOrigemId: 5,
    enderecoDestinoId: null,
    motivo: 'Transferência',
    dataHora: '2026-12-11T11:00:00.000Z',
  },
];

describe('MovementsPage (/movements)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockResolvedValue({ data: [] });
  });

  it('redireciona para /login quando não autenticado', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<MovementsPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('oculta painel Histórico por Lote para OPERADOR', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (hasRole as jest.Mock).mockReturnValue(false);

    await act(async () => {
      render(<MovementsPage />);
    });

    expect(
      screen.getByRole('heading', { name: 'Movimentações' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Histórico por Lote')).not.toBeInTheDocument();
  });

  it('busca lote por etiqueta, consulta histórico, registra movimentação e atualiza histórico do mesmo lote', async () => {
    let historyCalls = 0;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/batches/number/LOTE-42') {
          return Promise.resolve({
            data: { id: 42, numeroLote: 'LOTE-42', produtoId: 7, quantidade: 80 },
          });
        }
        if (endpoint === '/movements/batch/42') {
          historyCalls += 1;
          return Promise.resolve({ data: sampleHistory });
        }
        if (endpoint === '/movements' && options?.method === 'POST') {
          return Promise.resolve({
            message: 'Movimentação registrada com sucesso',
            data: { id: 3, tipo: 'EXPEDICAO', loteId: 42, quantidade: 10 },
          });
        }
        return Promise.resolve({ data: [] });
      },
    );

    const dispatchSpy = jest.spyOn(window, 'dispatchEvent');

    await act(async () => {
      render(<MovementsPage />);
    });

    // Consulta histórico do lote 42 primeiro
    fireEvent.change(screen.getByLabelText('ID do Lote para histórico'), {
      target: { value: '42' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });

    await waitFor(() => {
      expect(screen.getByText('Recebimento inicial')).toBeInTheDocument();
    });
    expect(historyCalls).toBe(1);

    // Busca auxiliar por etiqueta
    fireEvent.change(screen.getByLabelText('Buscar lote por etiqueta (opcional)'), {
      target: { value: 'LOTE-42' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Buscar lote' }));
    });

    const loteInput = screen.getByLabelText('ID do Lote') as HTMLInputElement;
    expect(loteInput.value).toBe('42');
    expect(screen.getByText(/Saldo atual:/)).toBeInTheDocument();

    // Registra movimentação no lote 42
    fireEvent.change(screen.getByLabelText('Tipo de Movimentação'), {
      target: { value: 'EXPEDICAO' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByLabelText('Endereço Origem (ID)'), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByLabelText('Motivo'), {
      target: { value: 'Saída loja 02' },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Registrar Movimentação' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/movements', {
      method: 'POST',
      body: JSON.stringify({
        tipo: 'EXPEDICAO',
        loteId: 42,
        quantidade: 10,
        enderecoOrigemId: 5,
        motivo: 'Saída loja 02',
      }),
    });

    // Campos limpos e histórico do mesmo lote atualizado automaticamente
    expect(loteInput.value).toBe('');
    expect(historyCalls).toBe(2);

    const toastEvent = dispatchSpy.mock.calls.find(
      (call) => call[0].type === 'custom-toast',
    );
    expect(toastEvent).toBeDefined();
  });

  it('preserva campos ao falhar por RN-TRV-002, RN-EXP-001, RN-INV-006 e RN-ARM-001/003', async () => {
    const errors = [
      'RN-TRV-002: Saldo insuficiente no lote.',
      'RN-EXP-001: Lote com validade mais próxima deve sair primeiro (FEFO).',
      'RN-INV-006: Lote bloqueado durante inventário.',
      'RN-ARM-003: Zona térmica incompatível com o endereço destino.',
    ];
    let idx = 0;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/movements' && options?.method === 'POST') {
          const msg = errors[idx++];
          return Promise.reject(new Error(msg));
        }
        return Promise.resolve({ data: [] });
      },
    );

    await act(async () => {
      render(<MovementsPage />);
    });

    const loteInput = screen.getByLabelText('ID do Lote') as HTMLInputElement;
    const qtyInput = screen.getByLabelText('Quantidade') as HTMLInputElement;
    const motivoInput = screen.getByLabelText('Motivo') as HTMLInputElement;

    fireEvent.change(loteInput, { target: { value: '42' } });
    fireEvent.change(qtyInput, { target: { value: '99' } });
    fireEvent.change(motivoInput, { target: { value: 'Teste regra' } });

    for (const expectedCode of [
      'RN-TRV-002',
      'RN-EXP-001',
      'RN-INV-006',
      'RN-ARM-003',
    ]) {
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Registrar Movimentação' }),
        );
      });
      expect(screen.getByRole('alert')).toHaveTextContent(expectedCode);
      expect(loteInput.value).toBe('42');
      expect(qtyInput.value).toBe('99');
      expect(motivoInput.value).toBe('Teste regra');
    }
  });

  it('exibe estados loading, error (404 + Tentar novamente) e empty no Histórico por Lote', async () => {
    let resolveLoading!: (value: unknown) => void;
    let mode: 'loading' | 'error' | 'empty' = 'loading';

    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/movements/batch/')) {
        if (mode === 'loading') {
          return new Promise((resolve) => {
            resolveLoading = resolve;
          });
        }
        if (mode === 'error') {
          return Promise.reject(new Error('Lote não encontrado (404)'));
        }
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });

    await act(async () => {
      render(<MovementsPage />);
    });

    fireEvent.change(screen.getByLabelText('ID do Lote para histórico'), {
      target: { value: '999' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));

    expect(screen.getByText('Carregando histórico...')).toBeInTheDocument();

    await act(async () => {
      resolveLoading({ data: [] });
    });

    await waitFor(() => {
      expect(
        screen.getByText('Nenhuma movimentação para este lote'),
      ).toBeInTheDocument();
    });

    // Agora simula 404 + Tentar novamente -> empty
    mode = 'error';
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });
    expect(screen.getByText('Lote não encontrado (404)')).toBeInTheDocument();

    mode = 'empty';
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );
    });
    expect(
      screen.getByText('Nenhuma movimentação para este lote'),
    ).toBeInTheDocument();
  });

  it('trata busca por etiqueta inexistente, erro RN-ARM-001 e nao recarrega historico quando outro lote e movimentado', async () => {
    let historyCallsFor42 = 0;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/batches/number/INEXISTENTE') {
          return Promise.resolve({});
        }
        if (endpoint === '/movements/batch/42') {
          historyCallsFor42 += 1;
          return Promise.resolve({ data: sampleHistory });
        }
        if (endpoint === '/movements' && options?.method === 'POST') {
          const parsed = JSON.parse(String(options.body));
          if (parsed.loteId === 77) {
            return Promise.reject(
              new Error('RN-ARM-001: Capacidade física do endereço excedida.'),
            );
          }
          return Promise.resolve({
            message: 'Movimentação registrada com sucesso',
            data: { id: 9, tipo: 'ENTRADA', loteId: parsed.loteId, quantidade: 5 },
          });
        }
        return Promise.resolve({ data: [] });
      },
    );

    await act(async () => {
      render(<MovementsPage />);
    });

    // Busca por etiqueta inexistente exibe alerta inline
    fireEvent.change(
      screen.getByLabelText('Buscar lote por etiqueta (opcional)'),
      { target: { value: 'INEXISTENTE' } },
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Buscar lote' }));
    });
    expect(screen.getByText('Lote não encontrado.')).toBeInTheDocument();

    // Consulta histórico do lote 42
    fireEvent.change(screen.getByLabelText('ID do Lote para histórico'), {
      target: { value: '42' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });
    expect(historyCallsFor42).toBe(1);

    // Erro RN-ARM-001 preserva campos preenchidos
    const loteInput = screen.getByLabelText('ID do Lote') as HTMLInputElement;
    const qtyInput = screen.getByLabelText('Quantidade') as HTMLInputElement;
    fireEvent.change(loteInput, { target: { value: '77' } });
    fireEvent.change(qtyInput, { target: { value: '500' } });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Registrar Movimentação' }),
      );
    });
    expect(
      screen.getByText('RN-ARM-001: Capacidade física do endereço excedida.'),
    ).toBeInTheDocument();
    expect(loteInput.value).toBe('77');

    // Movimentar outro lote (99) não deve refazer GET /movements/batch/42
    fireEvent.change(loteInput, { target: { value: '99' } });
    fireEvent.change(qtyInput, { target: { value: '5' } });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Registrar Movimentação' }),
      );
    });
    expect(historyCallsFor42).toBe(1);
  });
});
