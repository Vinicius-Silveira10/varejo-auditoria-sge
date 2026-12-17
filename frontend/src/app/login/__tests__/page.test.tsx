import React from 'react';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import LoginPage from '../page';
import { apiFetch, setUser } from '@/lib/api';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn(),
  setUser: jest.fn(),
}));

describe('LoginPage (T-020)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
  });

  it('renderiza cabeçalho, hero, rodapé e alterna entre as 3 abas de perfil', () => {
    render(<LoginPage />);

    expect(screen.getByText('SGE Fortal')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Gestão Logística & Auditoria de Estoque/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('© 2026 SGE Fortal. Todos os direitos reservados.'),
    ).toBeInTheDocument();

    const operadorTab = screen.getByRole('tab', { name: 'Operador' });
    const gestorTab = screen.getByRole('tab', { name: 'Gestor' });
    const adminTab = screen.getByRole('tab', { name: 'Admin' });

    expect(operadorTab).toHaveAttribute('aria-selected', 'true');
    expect(gestorTab).toHaveAttribute('aria-selected', 'false');
    expect(adminTab).toHaveAttribute('aria-selected', 'false');
    expect(
      screen.getByRole('heading', { name: 'Acesso do Operador' }),
    ).toBeInTheDocument();

    fireEvent.click(gestorTab);
    expect(gestorTab).toHaveAttribute('aria-selected', 'true');
    expect(operadorTab).toHaveAttribute('aria-selected', 'false');
    expect(
      screen.getByRole('heading', { name: 'Acesso do Gestor' }),
    ).toBeInTheDocument();

    fireEvent.click(adminTab);
    expect(adminTab).toHaveAttribute('aria-selected', 'true');
    expect(gestorTab).toHaveAttribute('aria-selected', 'false');
    expect(
      screen.getByRole('heading', { name: 'Acesso Administrativo' }),
    ).toBeInTheDocument();
  });

  it('deve realizar submit valido chamando apiFetch, setUser e redirecionando para /inicio sem salvar JWT no localStorage', async () => {
    const mockUser = {
      id: 1,
      nome: 'Admin Fortal',
      email: 'admin@fortal.com.br',
      perfil: 'ADMIN',
    };
    (apiFetch as jest.Mock).mockResolvedValueOnce({ user: mockUser });
    const toastSpy = jest.fn();
    window.addEventListener('custom-toast', toastSpy);

    render(<LoginPage />);

    fireEvent.click(screen.getByRole('tab', { name: 'Admin' }));
    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'admin@fortal.com.br' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'SenhaSegura123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: 'admin@fortal.com.br',
          senhaBruta: 'SenhaSegura123!',
        }),
      });
      expect(setUser).toHaveBeenCalledWith(mockUser);
      expect(mockPush).toHaveBeenCalledWith('/inicio');
    });

    expect(toastSpy).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('token')).toBeNull();
    expect(window.localStorage.getItem('accessToken')).toBeNull();
    window.removeEventListener('custom-toast', toastSpy);
  });

  it('deve alternar visibilidade da senha ao clicar no botao de toggle', () => {
    render(<LoginPage />);

    const passwordInput = screen.getByLabelText('Senha');
    expect(passwordInput).toHaveAttribute('type', 'password');

    const showBtn = screen.getByRole('button', { name: 'Mostrar senha' });
    fireEvent.click(showBtn);
    expect(passwordInput).toHaveAttribute('type', 'text');

    const hideBtn = screen.getByRole('button', { name: 'Ocultar senha' });
    fireEvent.click(hideBtn);
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('deve exibir erro inline de credenciais sem chamar setUser ou redirecionar', async () => {
    (apiFetch as jest.Mock).mockRejectedValueOnce(
      new Error('RN-USR-002: Credenciais inválidas'),
    );

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'errado@fortal.com.br' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'senha-errada' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('RN-USR-002: Credenciais inválidas');
    expect(setUser).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('não deve duplicar alerta inline quando ocorrer Rate limit atingido', async () => {
    (apiFetch as jest.Mock).mockRejectedValueOnce(
      new Error('Rate limit atingido'),
    );

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'admin@fortal.com.br' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('deve exibir estado loading durante o envio e restaurar o botao ao concluir', async () => {
    let resolveLogin!: (value: { user: { id: number } }) => void;
    const pendingPromise = new Promise<{ user: { id: number } }>((resolve) => {
      resolveLogin = resolve;
    });
    (apiFetch as jest.Mock).mockReturnValueOnce(pendingPromise);

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'admin@fortal.com.br' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'SenhaSegura123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    const loadingBtn = screen.getByRole('button', { name: 'Entrando...' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');

    await act(async () => {
      resolveLogin({ user: { id: 1 } });
      await pendingPromise;
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrar' })).not.toBeDisabled();
    });
  });
});
