import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import AuditPage from './page';
import { apiFetch, getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';

jest.mock('@/lib/api', () => ({
  API_URL: 'http://localhost:3333',
  apiFetch: jest.fn(),
  getUser: jest.fn(),
  removeUser: jest.fn(),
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
  usePathname: () => '/audit',
}));

function setRoleMock(perfil: 'OPERADOR' | 'GESTOR' | 'ADMIN') {
  (getUser as jest.Mock).mockReturnValue({
    id: 1,
    nome: perfil,
    perfil,
  });
  (hasRole as jest.Mock).mockImplementation((...roles: string[]) =>
    roles.includes(perfil),
  );
}

describe('AuditPage (/audit)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    setRoleMock('ADMIN');
    (apiFetch as jest.Mock).mockResolvedValue({});
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('redireciona para /login quando não há sessão ativa', async () => {
    (getUser as jest.Mock).mockReturnValue(null);
    (hasRole as jest.Mock).mockReturnValue(false);

    await act(async () => {
      render(<AuditPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('aplica RBAC estrito em 3 perfis (OPERADOR, GESTOR, ADMIN) sem disparar /audit/verify ao montar', async () => {
    // 1. OPERADOR
    setRoleMock('OPERADOR');
    const { unmount: unmountOp } = await act(async () => render(<AuditPage />));
    expect(
      screen.getByRole('heading', { name: 'Auditoria & Relatórios' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Verificação de Integridade da Cadeia'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Histórico de Custo Médio (CMP)'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('Governança, Exportação LGPD & Expurgo'),
    ).not.toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalled();
    unmountOp();

    // 2. GESTOR
    setRoleMock('GESTOR');
    const { unmount: unmountGestor } = await act(async () =>
      render(<AuditPage />),
    );
    expect(
      screen.getByText('Verificação de Integridade da Cadeia'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Histórico de Custo Médio (CMP)'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Governança, Exportação LGPD & Expurgo'),
    ).not.toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalled();
    unmountGestor();

    // 3. ADMIN
    setRoleMock('ADMIN');
    await act(async () => {
      render(<AuditPage />);
    });
    expect(
      screen.getByText('Verificação de Integridade da Cadeia'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Histórico de Custo Médio (CMP)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Governança, Exportação LGPD & Expurgo'),
    ).toBeInTheDocument();
  });

  it('verifica integridade sob demanda cobrindo INTEGRO, CORROMPIDO (com falhas) e erro', async () => {
    setRoleMock('OPERADOR');
    let mode: 'integro' | 'corrompido' | 'erro' = 'integro';

    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/audit/verify') {
        if (mode === 'integro') {
          return Promise.resolve({
            timestamp: '2026-12-16T18:00:00.000Z',
            status: 'INTEGRO',
            resultados: [
              {
                tabela: 'Movimentacao',
                totalRegistros: 120,
                integridadeOk: true,
                falhas: [],
              },
              {
                tabela: 'LogCusto',
                totalRegistros: 45,
                integridadeOk: true,
                falhas: [],
              },
            ],
          });
        }
        if (mode === 'corrompido') {
          return Promise.resolve({
            timestamp: '2026-12-16T18:05:00.000Z',
            status: 'CORROMPIDO',
            resultados: [
              {
                tabela: 'Movimentacao',
                totalRegistros: 120,
                integridadeOk: false,
                falhas: [
                  {
                    registroId: 77,
                    hashArmazenado: 'aaaa1111bbbb2222',
                    hashRecalculado: 'cccc3333dddd4444',
                    previousHashArmazenado: '0000',
                    previousHashEsperado: '0000',
                  },
                ],
              },
            ],
          });
        }
        return Promise.reject(new Error('Falha de conexão na verificação'));
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<AuditPage />);
    });

    // INTEGRO
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Verificar Integridade' }),
      );
    });
    expect(screen.getByText('INTEGRO')).toBeInTheDocument();
    expect(screen.getByText('Movimentacao')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();

    // CORROMPIDO
    mode = 'corrompido';
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Verificar Integridade' }),
      );
    });
    expect(screen.getByText('CORROMPIDO')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Registro #77');

    // ERRO
    mode = 'erro';
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Verificar Integridade' }),
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Falha de conexão na verificação',
    );
  });

  it('consulta histórico de CMP para GESTOR/ADMIN (sucesso, vazio e erro 400/404)', async () => {
    setRoleMock('GESTOR');
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint === '/costs/product/10') {
        return Promise.resolve({
          data: [
            {
              id: 1,
              produtoId: 10,
              custoAnterior: 20,
              custoNovo: 25,
              quantidadeAnterior: 10,
              quantidadeNova: 20,
              motivo: 'Entrada NF-e #55',
              criadoEm: '2026-12-10T10:00:00.000Z',
            },
          ],
        });
      }
      if (endpoint === '/costs/product/11') {
        return Promise.resolve({ data: [] });
      }
      if (endpoint === '/costs/product/999') {
        return Promise.reject(new Error('Produto com ID 999 não encontrado.'));
      }
      return Promise.resolve({});
    });

    await act(async () => {
      render(<AuditPage />);
    });

    const prodInput = screen.getByLabelText('ID do Produto');
    fireEvent.change(prodInput, { target: { value: '10' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });
    expect(screen.getByText('Entrada NF-e #55')).toBeInTheDocument();
    expect(screen.getByText(/25,00/)).toBeInTheDocument();

    fireEvent.change(prodInput, { target: { value: '11' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });
    expect(
      screen.getByText(
        'Nenhum histórico de custo médio encontrado para este produto.',
      ),
    ).toBeInTheDocument();

    fireEvent.change(prodInput, { target: { value: '999' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Produto com ID 999 não encontrado.',
    );
  });

  it('permite exportação CSV (sucesso e erro) e expurgo RN-REL-003 (bloqueio sem confirmação, erro 403 preservando data e sucesso) para ADMIN', async () => {
    setRoleMock('ADMIN');

    // Export CSV sucesso e erro
    const mockBlob = new Blob(['id,tipo\n1,ENTRADA'], { type: 'text/csv' });
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        blob: jest.fn().mockResolvedValue(mockBlob),
        headers: {
          get: jest.fn().mockReturnValue('attachment; filename=audit-log.csv'),
        },
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: jest.fn().mockResolvedValue({ message: 'Permissão negada' }),
      }) as unknown as typeof fetch;

    let failPurge = true;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (
          endpoint.startsWith('/audit/purge?dataLimite=') &&
          options?.method === 'DELETE'
        ) {
          if (failPurge) {
            return Promise.reject(
              new Error(
                'RN-REL-003: Retenção mínima obrigatória de 5 anos (403).',
              ),
            );
          }
          return Promise.resolve({
            message: 'Limpeza de logs de auditoria realizada com sucesso.',
            data: { movimentacoesRemovidas: 12, logsCustoRemovidos: 3 },
          });
        }
        return Promise.resolve({});
      },
    );

    await act(async () => {
      render(<AuditPage />);
    });

    // Export CSV sucesso
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Exportar CSV (LGPD)' }),
      );
    });
    expect(
      screen.getByText(/Arquivo audit-log\.csv exportado com sucesso/i),
    ).toBeInTheDocument();

    // Export CSV erro
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Exportar CSV (LGPD)' }),
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Permissão negada');

    // Expurgo: botão desabilitado sem confirmação
    const purgeButton = screen.getByRole('button', { name: 'Expurgar Logs' });
    expect(purgeButton).toBeDisabled();

    const dateInput = screen.getByLabelText('Data Limite') as HTMLInputElement;
    const confirmCheckbox = screen.getByLabelText(/Confirmo o expurgo/i);

    fireEvent.change(dateInput, { target: { value: '2025-01-01' } });
    fireEvent.click(confirmCheckbox);
    expect(purgeButton).not.toBeDisabled();

    // Erro 403 preserva dataLimite
    await act(async () => {
      fireEvent.click(purgeButton);
    });
    expect(screen.getByText(/RN-REL-003: Retenção mínima/i)).toBeInTheDocument();
    expect(dateInput.value).toBe('2025-01-01');

    // Sucesso com data válida
    failPurge = false;
    fireEvent.change(dateInput, { target: { value: '2020-01-01' } });
    await act(async () => {
      fireEvent.click(purgeButton);
    });
    expect(apiFetch).toHaveBeenCalledWith(
      '/audit/purge?dataLimite=2020-01-01',
      { method: 'DELETE' },
    );
    expect(
      screen.getByText(/Movimentações removidas: 12 \| Logs de custo removidos: 3/i),
    ).toBeInTheDocument();
  });
});
