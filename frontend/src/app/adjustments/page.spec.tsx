import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import AdjustmentsPage from './page';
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
  usePathname: () => '/adjustments',
}));

const pendingOtherUser = {
  id: 11,
  loteId: 42,
  quantidadeDelta: -10,
  motivo: 'Quebra no transporte',
  valorDelta: -1500,
  saldoTeorico: 50,
  statusAprovacao: 'PENDENTE',
  solicitanteId: 9,
  nivelAprovacaoExigido: 'GESTOR_CONTROLADORIA',
  lote: {
    numeroLote: 'LOTE-42',
    produto: { sku: 'SKU-42', descricao: 'Azeite Extra Virgem' },
  },
};

const pendingSelfUser = {
  id: 12,
  loteId: 43,
  quantidadeDelta: 5,
  motivo: 'Sobra de inventário',
  valorDelta: 100,
  saldoTeorico: 200,
  statusAprovacao: 'PENDENTE',
  solicitanteId: 1,
  nivelAprovacaoExigido: 'GESTOR',
  lote: {
    numeroLote: 'LOTE-43',
    produto: { sku: 'SKU-43', descricao: 'Arroz 5kg' },
  },
};

describe('AdjustmentsPage (/adjustments)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/adjustments/pending?status=PENDENTE') {
        return Promise.resolve([pendingOtherUser, pendingSelfUser]);
      }
      if (endpoint.startsWith('/adjustments/pending?status=')) {
        return Promise.resolve([]);
      }
      return Promise.resolve({});
    });
  });

  it('redireciona para /login quando não há sessão ativa', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<AdjustmentsPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('oculta Fila de Aprovações para OPERADOR e não chama /adjustments/pending nem /adjustments/approve', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (hasRole as jest.Mock).mockReturnValue(false);

    await act(async () => {
      render(<AdjustmentsPage />);
    });

    expect(
      screen.getByRole('heading', { name: 'Ajustes & Aprovações' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Solicitar Ajuste de Estoque'),
    ).toBeInTheDocument();

    expect(screen.queryByText('Fila de Aprovações')).not.toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalledWith(
      expect.stringContaining('/adjustments/pending'),
    );
    expect(apiFetch).not.toHaveBeenCalledWith(
      '/adjustments/approve',
      expect.anything(),
    );
  });

  it('busca lote por etiqueta (sucesso e 404), solicita ajuste com alçada GESTOR_CONTROLADORIA e preserva campos em erro', async () => {
    let failRequest = true;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/adjustments/pending?status=PENDENTE') {
          return Promise.resolve([]);
        }
        if (endpoint === '/batches/number/LOTE-42') {
          return Promise.resolve({
            data: { id: 42, numeroLote: 'LOTE-42', produtoId: 1, quantidade: 50 },
          });
        }
        if (endpoint === '/batches/number/NAO-EXISTE') {
          return Promise.reject(new Error('Lote não encontrado.'));
        }
        if (endpoint === '/adjustments/request' && options?.method === 'POST') {
          if (failRequest) {
            return Promise.reject(
              new Error('RN-INV-006: Lote bloqueado para inventário.'),
            );
          }
          return Promise.resolve({
            ajuste: { id: 99, loteId: 42, quantidadeDelta: -10 },
            nivelAprovacaoExigido: 'GESTOR_CONTROLADORIA',
          });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<AdjustmentsPage />);
    });

    const lookupInput = screen.getByLabelText(
      'Buscar lote por etiqueta (opcional)',
    );
    fireEvent.change(lookupInput, { target: { value: 'NAO-EXISTE' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Buscar lote' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Lote não encontrado.');

    fireEvent.change(lookupInput, { target: { value: 'LOTE-42' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Buscar lote' }));
    });

    const loteInput = screen.getByLabelText('ID do Lote') as HTMLInputElement;
    expect(loteInput.value).toBe('42');

    const deltaInput = screen.getByLabelText(
      'Quantidade Delta',
    ) as HTMLInputElement;
    const motivoInput = screen.getByLabelText('Motivo') as HTMLTextAreaElement;

    fireEvent.change(deltaInput, { target: { value: '-10' } });
    fireEvent.change(motivoInput, { target: { value: 'Avaria grave' } });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Solicitar Ajuste' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent('RN-INV-006');
    expect(loteInput.value).toBe('42');
    expect(deltaInput.value).toBe('-10');
    expect(motivoInput.value).toBe('Avaria grave');

    failRequest = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Solicitar Ajuste' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/adjustments/request', {
      method: 'POST',
      body: JSON.stringify({
        loteId: 42,
        quantidadeDelta: -10,
        motivo: 'Avaria grave',
      }),
    });
    expect(
      screen.getByText(/Alçada exigida: ADMIN \/ Controladoria/i),
    ).toBeInTheDocument();
    expect(loteInput.value).toBe('');
  });

  it('filtra fila por status, aplica segregação RN-REL-004, aprova/rejeita e trata erros RN-TRV-002/RN-INV-006/409', async () => {
    let approveMode: 'ok' | 'trv' | 'conflict' = 'ok';
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/adjustments/pending?status=PENDENTE') {
          return Promise.resolve([pendingOtherUser, pendingSelfUser]);
        }
        if (endpoint === '/adjustments/pending?status=APROVADO') {
          return Promise.resolve([]);
        }
        if (endpoint === '/adjustments/approve' && options?.method === 'POST') {
          if (approveMode === 'trv') {
            return Promise.reject(
              new Error('RN-TRV-002: Saldo insuficiente no lote.'),
            );
          }
          if (approveMode === 'conflict') {
            return Promise.reject(
              new Error('409 Conflict: Ajuste já processado.'),
            );
          }
          return Promise.resolve({
            message: 'Ajuste #11 aprovado com sucesso.',
            statusAprovacao: 'APROVADO',
          });
        }
        return Promise.resolve([]);
      },
    );

    await act(async () => {
      render(<AdjustmentsPage />);
    });

    await waitFor(() => {
      expect(screen.getByText('Ajuste #11 — LOTE-42')).toBeInTheDocument();
    });
    const controladoriaMatches = screen.getAllByText('ADMIN / Controladoria');
    const controladoriaBadge = controladoriaMatches.find(
      (el) => el.tagName === 'SPAN',
    );
    expect(controladoriaBadge).toBeDefined();
    expect(controladoriaBadge).toHaveClass('bg-[#FFFBEB]', 'text-[#B45309]');
    expect(screen.getByText(/RN-REL-004: Segregação de funções/i)).toBeInTheDocument();

    // Botões do ajuste #12 (próprio solicitante id=1) devem estar desabilitados
    const approveButtons = screen.getAllByRole('button', { name: 'Aprovar' });
    const rejectButtons = screen.getAllByRole('button', { name: 'Rejeitar' });
    expect(approveButtons[0]).not.toBeDisabled();
    expect(approveButtons[1]).toBeDisabled();
    expect(rejectButtons[1]).toBeDisabled();

    // Erro RN-TRV-002
    approveMode = 'trv';
    await act(async () => {
      fireEvent.click(approveButtons[0]);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('RN-TRV-002');

    // Erro 409 Conflict
    approveMode = 'conflict';
    await act(async () => {
      fireEvent.click(rejectButtons[0]);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('409 Conflict');

    // Aprovação com sucesso
    approveMode = 'ok';
    await act(async () => {
      fireEvent.click(approveButtons[0]);
    });
    expect(apiFetch).toHaveBeenCalledWith('/adjustments/approve', {
      method: 'POST',
      body: JSON.stringify({ ajusteId: 11, aprovado: true }),
    });
    expect(
      screen.getByText('Ajuste #11 aprovado com sucesso.'),
    ).toBeInTheDocument();

    // Troca de filtro para APROVADO -> empty state
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'APROVADO' }));
    });
    expect(apiFetch).toHaveBeenCalledWith(
      '/adjustments/pending?status=APROVADO',
    );
    expect(
      screen.getByText('Nenhum ajuste encontrado neste status'),
    ).toBeInTheDocument();
  });
});
