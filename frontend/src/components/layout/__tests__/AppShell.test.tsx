import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AppShell } from '../AppShell';
import { ADVANCED_NAV_ITEMS, PRIMARY_NAV_ITEMS } from '../Sidebar';
import { apiFetch, removeUser } from '@/lib/api';

const mockPush = jest.fn();
let mockPathname = '/inicio';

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

describe('AppShell & Sidebar (T-031)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPathname = '/inicio';
    window.localStorage.setItem(
      'user',
      JSON.stringify({ nome: 'Maria Gestora', perfil: 'GESTOR' }),
    );
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('deve renderizar as 5 abas principais, logo para /inicio e grupo Avancado fechado por padrao', () => {
    render(
      <AppShell title="Início">
        <div>Conteudo da pagina</div>
      </AppShell>,
    );

    expect(screen.getByRole('heading', { name: 'Início' })).toBeInTheDocument();
    expect(screen.getByText('Conteudo da pagina')).toBeInTheDocument();

    const logoLink = screen.getByTitle('SGE Fortal');
    expect(logoLink).toHaveAttribute('href', '/inicio');

    for (const item of PRIMARY_NAV_ITEMS) {
      expect(
        screen.getByRole('link', { name: item.label }),
      ).toBeInTheDocument();
    }

    const activeLink = screen.getByRole('link', { name: 'Início' });
    expect(activeLink).toHaveAttribute('aria-current', 'page');

    // Grupo Avançado fechado por padrão em rota principal
    const advancedBtn = screen.getByRole('button', { name: 'Avançado' });
    expect(advancedBtn).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('link', { name: 'Dashboard' }),
    ).not.toBeInTheDocument();

    // Ao clicar em Avançado, exibe todas as 10 rotas legadas
    fireEvent.click(advancedBtn);
    expect(advancedBtn).toHaveAttribute('aria-expanded', 'true');
    for (const item of ADVANCED_NAV_ITEMS) {
      expect(
        screen.getByRole('link', { name: item.label }),
      ).toBeInTheDocument();
    }
  });

  it('deve expandir automaticamente o grupo Avancado quando pathname for rota legada', () => {
    mockPathname = '/dashboard';

    render(
      <AppShell title="Dashboard Gerencial">
        <div>Conteudo</div>
      </AppShell>,
    );

    const advancedBtn = screen.getByRole('button', { name: 'Avançado' });
    expect(advancedBtn).toHaveAttribute('aria-expanded', 'true');

    const activeLink = screen.getByRole('link', { name: 'Dashboard' });
    expect(activeLink).toHaveAttribute('aria-current', 'page');
    expect(activeLink).toHaveClass(
      'bg-sidebar-active',
      'font-semibold',
      'text-sidebar-active-ink',
    );
  });

  it('deve recolher e expandir a sidebar no desktop atualizando aria-expanded e titles', () => {
    render(
      <AppShell title="Início">
        <div>Conteudo</div>
      </AppShell>,
    );

    const collapseBtn = screen.getByRole('button', { name: 'Recolher menu' });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(collapseBtn);

    const expandBtn = screen.getByRole('button', { name: 'Expandir menu' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTitle('Início')).toBeInTheDocument();
    expect(screen.getByTitle('Avançado')).toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(
      screen.getByRole('button', { name: 'Recolher menu' }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('deve abrir o drawer no mobile e fechar com Escape e com o botao Fechar menu', () => {
    render(
      <AppShell title="Início">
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
      <AppShell title="Início">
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

  it('deve aplicar sidebar branca, canvas bg-subtle e topbar sem overflow no botao Sair (T-021/T-031)', () => {
    const { container } = render(
      <AppShell title="Início">
        <div>Conteudo</div>
      </AppShell>,
    );

    const sidebarContainer = container.querySelector('.bg-sidebar');
    expect(sidebarContainer).toHaveClass('border-r', 'border-border');

    const header = container.querySelector('header');
    expect(header).toHaveClass('w-full', 'overflow-x-clip');

    const topbarLogoutBtn = screen.getByRole('button', {
      name: 'Sair do sistema',
    });
    expect(topbarLogoutBtn).toHaveClass('shrink-0', 'whitespace-nowrap');

    const mainEl = container.querySelector('main');
    expect(mainEl).toHaveClass('bg-subtle');

    // Garante que não há botões falsos (dark mode ou notificações) na Topbar
    expect(
      screen.queryByRole('button', { name: /notifica/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /\btema\b|dark/i }),
    ).not.toBeInTheDocument();
  });
});
