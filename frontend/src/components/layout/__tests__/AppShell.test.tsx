import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AppShell } from '../AppShell';
import { SIDEBAR_GROUPS } from '../Sidebar';
import { apiFetch, removeUser } from '@/lib/api';

const mockPush = jest.fn();
let mockPathname = '/dashboard';

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
  usePathname: () => mockPathname,
}));

jest.mock('@/lib/api', () => ({
  apiFetch: jest.fn().mockResolvedValue({}),
  removeUser: jest.fn(),
}));

describe('AppShell & Sidebar (T-014)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPathname = '/dashboard';
    window.localStorage.setItem(
      'user',
      JSON.stringify({ nome: 'Maria Gestora', perfil: 'GESTOR' }),
    );
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('deve renderizar todos os grupos e abas e destacar a aba ativa com aria-current="page"', () => {
    render(
      <AppShell title="Painel Principal">
        <div>Conteudo da pagina</div>
      </AppShell>,
    );

    expect(
      screen.getByRole('heading', { name: 'Painel Principal' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Conteudo da pagina')).toBeInTheDocument();

    for (const group of SIDEBAR_GROUPS) {
      expect(screen.getByText(group.title)).toBeInTheDocument();
      for (const item of group.items) {
        expect(
          screen.getByRole('link', { name: item.label }),
        ).toBeInTheDocument();
      }
    }

    const activeLink = screen.getByRole('link', { name: 'Dashboard' });
    expect(activeLink).toHaveAttribute('aria-current', 'page');

    const inactiveLink = screen.getByRole('link', { name: 'Recebimento' });
    expect(inactiveLink).not.toHaveAttribute('aria-current');
  });

  it('deve recolher e expandir a sidebar no desktop atualizando aria-expanded e titles', () => {
    render(
      <AppShell title="Dashboard">
        <div>Conteudo</div>
      </AppShell>,
    );

    const collapseBtn = screen.getByRole('button', { name: 'Recolher menu' });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Visão Geral')).toBeInTheDocument();

    fireEvent.click(collapseBtn);

    const expandBtn = screen.getByRole('button', { name: 'Expandir menu' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Visão Geral')).not.toBeInTheDocument();
    expect(screen.getByTitle('Dashboard')).toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(
      screen.getByRole('button', { name: 'Recolher menu' }),
    ).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Visão Geral')).toBeInTheDocument();
  });

  it('deve abrir o drawer no mobile e fechar com Escape e com o botao Fechar menu', () => {
    render(
      <AppShell title="Dashboard">
        <div>Conteudo</div>
      </AppShell>,
    );

    expect(
      screen.queryByRole('dialog', { name: 'Menu lateral' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(
      screen.getByRole('dialog', { name: 'Menu lateral' }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: 'Menu lateral' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(
      screen.getByRole('dialog', { name: 'Menu lateral' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fechar menu' }));
    expect(
      screen.queryByRole('dialog', { name: 'Menu lateral' }),
    ).not.toBeInTheDocument();
  });

  it('deve executar logout via /auth/logout, removeUser e redirecionar para /login', async () => {
    render(
      <AppShell title="Dashboard">
        <div>Conteudo</div>
      </AppShell>,
    );

    const logoutBtn = screen.getByRole('button', { name: 'Sair' });
    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith('/auth/logout', { method: 'POST' });
      expect(removeUser).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith('/login');
    });
  });

  it('deve aplicar sidebar branca, canvas bg-subtle e topbar limpa sem botoes falsos (T-021)', () => {
    const { container } = render(
      <AppShell title="Dashboard">
        <div>Conteudo</div>
      </AppShell>,
    );

    const sidebarContainer = container.querySelector('.bg-sidebar');
    expect(sidebarContainer).toHaveClass('border-r', 'border-border');

    const activeLink = screen.getByRole('link', { name: 'Dashboard' });
    expect(activeLink).toHaveClass(
      'bg-sidebar-active',
      'text-sidebar-active-ink',
    );

    const main = container.querySelector('main');
    expect(main).toHaveClass('bg-subtle');

    expect(
      screen.queryByRole('button', { name: /notifica/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /\b(tema|escuro|dark|modo escuro)\b/i }),
    ).not.toBeInTheDocument();
  });
});
