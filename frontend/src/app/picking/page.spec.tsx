import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import PickingPage from './page';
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
  usePathname: () => '/picking',
}));

const pendingOrder = {
  id: 101,
  codigoPedido: 'PED-101',
  status: 'PENDENTE',
  createdAt: '2026-12-11T10:00:00.000Z',
  itens: [
    { id: 1, produtoId: 50, quantidadeSolicitada: 10, quantidadeSeparada: 0 },
  ],
};

const separacaoOrder = {
  id: 102,
  codigoPedido: 'PED-102',
  status: 'SEPARACAO',
  createdAt: '2026-12-11T10:30:00.000Z',
  itens: [
    { id: 2, produtoId: 51, quantidadeSolicitada: 5, quantidadeSeparada: 5 },
  ],
};

const conferidoOrder = {
  id: 103,
  codigoPedido: 'PED-103',
  status: 'CONFERIDO',
  createdAt: '2026-12-11T11:00:00.000Z',
  itens: [
    { id: 3, produtoId: 52, quantidadeSolicitada: 8, quantidadeSeparada: 8 },
  ],
};

describe('PickingPage (/picking)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/orders?status=PENDENTE')) {
        return Promise.resolve({ data: [pendingOrder] });
      }
      if (endpoint.startsWith('/orders?status=SEPARACAO')) {
        return Promise.resolve({ data: [separacaoOrder] });
      }
      if (endpoint.startsWith('/orders?status=CONFERIDO')) {
        return Promise.resolve({ data: [conferidoOrder] });
      }
      if (endpoint.startsWith('/orders?status=EXPEDIDO')) {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({});
    });
  });

  it('redireciona para /login quando usuário não está autenticado', async () => {
    (getUser as jest.Mock).mockReturnValue(null);

    await act(async () => {
      render(<PickingPage />);
    });

    expect(mockPush).toHaveBeenCalledWith('/login');
  });

  it('exibe fila de pedidos por status com estados loading, error (Tentar novamente) e empty', async () => {
    let shouldFail = true;
    (apiFetch as jest.Mock).mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/orders?status=PENDENTE')) {
        if (shouldFail) {
          return Promise.reject(new Error('Falha ao listar pedidos'));
        }
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });

    render(<PickingPage />);
    expect(screen.getByText('Carregando pedidos...')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Falha ao listar pedidos')).toBeInTheDocument();
    });

    shouldFail = false;
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText('Nenhum pedido encontrado neste status'),
      ).toBeInTheDocument();
    });
  });

  it('executa fluxo completo FEFO -> Dupla Conferência (RN-EXP-003) -> Fechar/Expedir Pedido', async () => {
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint.startsWith('/orders?status=PENDENTE')) {
          return Promise.resolve({ data: [pendingOrder] });
        }
        if (endpoint === '/orders/101/pick' && options?.method === 'POST') {
          return Promise.resolve({
            message: 'Picking do pedido #101 realizado com sucesso.',
            data: {},
          });
        }
        if (endpoint === '/orders/101/verify' && options?.method === 'PATCH') {
          return Promise.resolve({
            message: 'Pedido conferido com sucesso',
            data: {},
          });
        }
        if (endpoint === '/orders/101/close' && options?.method === 'PATCH') {
          return Promise.resolve({
            message: 'Pedido expedido com sucesso.',
            data: {},
          });
        }
        return Promise.resolve({ data: [] });
      },
    );

    const dispatchSpy = jest.spyOn(window, 'dispatchEvent');

    await act(async () => {
      render(<PickingPage />);
    });

    expect(
      screen.getByRole('heading', { name: 'Expedição' }),
    ).toBeInTheDocument();

    // Seleciona pedido PENDENTE
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar Separação' }));

    // Inicia separação FEFO no painel operacional
    const startButtons = screen.getAllByRole('button', {
      name: 'Iniciar Separação',
    });
    await act(async () => {
      fireEvent.click(startButtons[startButtons.length - 1]);
    });

    expect(apiFetch).toHaveBeenCalledWith('/orders/101/pick', {
      method: 'POST',
    });

    // Etapa 2: Dupla Conferência — bloqueia conferentes iguais preservando campos
    const conf1Input = screen.getByLabelText(
      'Conferente 1 (ID)',
    ) as HTMLInputElement;
    const conf2Input = screen.getByLabelText(
      'Conferente 2 (ID)',
    ) as HTMLInputElement;

    fireEvent.change(conf1Input, { target: { value: '10' } });
    fireEvent.change(conf2Input, { target: { value: '10' } });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Finalizar Conferência' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      /RN-EXP-003: Os dois conferentes devem ser distintos/i,
    );
    expect(conf1Input.value).toBe('10');
    expect(conf2Input.value).toBe('10');
    expect(apiFetch).not.toHaveBeenCalledWith(
      '/orders/101/verify',
      expect.anything(),
    );

    // Preenche conferentes distintos e envia PATCH /verify
    fireEvent.change(conf2Input, { target: { value: '22' } });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Finalizar Conferência' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/orders/101/verify', {
      method: 'PATCH',
      body: JSON.stringify({ conferente1Id: 10, conferente2Id: 22 }),
    });

    // Etapa 3: Fechar / Expedir Pedido
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Fechar / Expedir Pedido' }),
      );
    });

    expect(apiFetch).toHaveBeenCalledWith('/orders/101/close', {
      method: 'PATCH',
    });
    expect(
      screen.getByText('Nenhum pedido selecionado'),
    ).toBeInTheDocument();

    const toastEvent = dispatchSpy.mock.calls.find(
      (call) => call[0].type === 'custom-toast',
    );
    expect(toastEvent).toBeDefined();
  });

  it('permite retomar pedidos em SEPARACAO e CONFERIDO diretamente pela fila', async () => {
    await act(async () => {
      render(<PickingPage />);
    });

    // Filtro SEPARACAO
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SEPARACAO' }));
    });

    await waitFor(() => {
      expect(screen.getByText('PED-102 (#102)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Conferir' }));
    expect(screen.getByLabelText('Conferente 1 (ID)')).toBeInTheDocument();

    // Filtro CONFERIDO
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'CONFERIDO' }));
    });

    await waitFor(() => {
      expect(screen.getByText('PED-103 (#103)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Expedir' }));
    expect(
      screen.getByRole('button', { name: 'Fechar / Expedir Pedido' }),
    ).toBeInTheDocument();
  });

  it('oculta card Novo Pedido para OPERADOR e permite criação para GESTOR/ADMIN', async () => {
    (getUser as jest.Mock).mockReturnValue({
      id: 2,
      nome: 'Operador',
      perfil: 'OPERADOR',
    });
    (hasRole as jest.Mock).mockReturnValue(false);

    const { unmount } = await act(async () => render(<PickingPage />));
    expect(
      screen.queryByText('Novo Pedido de Expedição'),
    ).not.toBeInTheDocument();
    unmount();

    // Agora como GESTOR
    (getUser as jest.Mock).mockReturnValue({
      id: 1,
      nome: 'Gestor',
      perfil: 'GESTOR',
    });
    (hasRole as jest.Mock).mockReturnValue(true);
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint === '/orders' && options?.method === 'POST') {
          return Promise.resolve({
            message: 'Pedido criado com sucesso',
            data: { id: 200, codigoPedido: 'PED-200', status: 'PENDENTE', createdAt: '', itens: [] },
          });
        }
        if (endpoint.startsWith('/orders?status=PENDENTE')) {
          return Promise.resolve({ data: [pendingOrder] });
        }
        return Promise.resolve({ data: [] });
      },
    );

    await act(async () => {
      render(<PickingPage />);
    });

    expect(screen.getByText('Novo Pedido de Expedição')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Código do Pedido'), {
      target: { value: 'PED-200' },
    });
    fireEvent.change(screen.getByLabelText('Produto (ID) #1'), {
      target: { value: '15' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade #1'), {
      target: { value: '4' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar item' }));
    fireEvent.change(screen.getByLabelText('Produto (ID) #2'), {
      target: { value: '16' },
    });
    fireEvent.change(screen.getByLabelText('Quantidade #2'), {
      target: { value: '8' },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Criar Pedido' }));
    });

    expect(apiFetch).toHaveBeenCalledWith('/orders', {
      method: 'POST',
      body: JSON.stringify({
        codigoPedido: 'PED-200',
        itens: [
          { produtoId: 15, quantidadeSolicitada: 4 },
          { produtoId: 16, quantidadeSolicitada: 8 },
        ],
      }),
    });
    expect(screen.getByText('Pedido criado com sucesso')).toBeInTheDocument();

    // Testa adicionar/remover item e recolher card de Novo Pedido
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar item' }));
    expect(screen.getByLabelText('Produto (ID) #2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remover item 2' }));
    expect(screen.queryByLabelText('Produto (ID) #2')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Recolher' }));
    expect(
      screen.queryByLabelText('Código do Pedido'),
    ).not.toBeInTheDocument();
  });

  it('exibe StateMessage inline em erros RN-EXP-007/RN-INV-006/RN-TRV-002 no picking e RN-EXP-002 no verify/close preservando campos', async () => {
    let pickAttempt = 0;
    (apiFetch as jest.Mock).mockImplementation(
      (endpoint: string, options?: RequestInit) => {
        if (endpoint.startsWith('/orders?status=PENDENTE')) {
          return Promise.resolve({ data: [pendingOrder] });
        }
        if (endpoint.startsWith('/orders?status=SEPARACAO')) {
          return Promise.resolve({ data: [separacaoOrder] });
        }
        if (endpoint.startsWith('/orders?status=EXPEDIDO')) {
          return Promise.resolve({
            data: [
              {
                id: 104,
                codigoPedido: 'PED-104',
                status: 'EXPEDIDO',
                createdAt: '2026-12-11T12:00:00.000Z',
                itens: [
                  {
                    id: 4,
                    produtoId: 53,
                    quantidadeSolicitada: 2,
                    quantidadeSeparada: 2,
                  },
                ],
              },
            ],
          });
        }
        if (endpoint === '/orders/101/pick' && options?.method === 'POST') {
          pickAttempt += 1;
          if (pickAttempt === 1) {
            return Promise.reject(
              new Error('RN-EXP-007: Lote vencido detectado na separação FEFO'),
            );
          }
          if (pickAttempt === 2) {
            return Promise.reject(
              new Error('RN-INV-006: Lote bloqueado em inventário'),
            );
          }
          return Promise.reject(
            new Error('RN-TRV-002: Saldo insuficiente para separação'),
          );
        }
        if (endpoint === '/orders/102/verify' && options?.method === 'PATCH') {
          return Promise.reject(
            new Error('RN-EXP-002: Pedido já foi conferido por outro operador'),
          );
        }
        return Promise.resolve({ data: [] });
      },
    );

    await act(async () => {
      render(<PickingPage />);
    });

    // Seleciona PED-101 e testa erros RN-EXP-007, RN-INV-006 e RN-TRV-002
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar Separação' }));
    const pickButtons = screen.getAllByRole('button', {
      name: 'Iniciar Separação',
    });
    const panelPickBtn = pickButtons[pickButtons.length - 1];

    await act(async () => {
      fireEvent.click(panelPickBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/RN-EXP-007/);

    await act(async () => {
      fireEvent.click(panelPickBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/RN-INV-006/);

    await act(async () => {
      fireEvent.click(panelPickBtn);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/RN-TRV-002/);

    // Muda para SEPARACAO e valida preservação de campos em erro RN-EXP-002 no verify
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'SEPARACAO' }));
    });
    await waitFor(() => {
      expect(screen.getByText('PED-102 (#102)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Conferir' }));
    const conf1Input = screen.getByLabelText(
      'Conferente 1 (ID)',
    ) as HTMLInputElement;
    const conf2Input = screen.getByLabelText(
      'Conferente 2 (ID)',
    ) as HTMLInputElement;
    fireEvent.change(conf1Input, { target: { value: '11' } });
    fireEvent.change(conf2Input, { target: { value: '22' } });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Finalizar Conferência' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/RN-EXP-002/);
    expect(conf1Input.value).toBe('11');
    expect(conf2Input.value).toBe('22');

    // Muda para EXPEDIDO e valida visualização somente leitura
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'EXPEDIDO' }));
    });
    await waitFor(() => {
      expect(screen.getByText('PED-104 (#104)')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Visualizar' }));
    expect(screen.getByText('Pedido Expedido')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Fechar / Expedir Pedido' }),
    ).not.toBeInTheDocument();
  });
});
