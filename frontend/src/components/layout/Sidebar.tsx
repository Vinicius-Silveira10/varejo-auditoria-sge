'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArchiveRestore,
  ArrowLeftRight,
  Box,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FolderOpen,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  { label: 'Início', href: '/inicio', icon: Home },
  { label: 'Entradas', href: '/entradas', icon: PackagePlus },
  { label: 'Saídas', href: '/saidas', icon: PackageMinus },
  { label: 'Estoque', href: '/estoque', icon: Warehouse },
  { label: 'Cadastros', href: '/cadastros', icon: FolderOpen },
];

export const ADVANCED_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Recebimento', href: '/', icon: PackageCheck },
  { label: 'Armazenagem', href: '/putaway', icon: ArchiveRestore },
  { label: 'Expedição', href: '/picking', icon: Truck },
  { label: 'Movimentações', href: '/movements', icon: ArrowLeftRight },
  { label: 'Produtos & Lotes', href: '/products', icon: Boxes },
  { label: 'Endereços', href: '/addresses', icon: MapPin },
  { label: 'Inventário', href: '/inventory', icon: ClipboardCheck },
  {
    label: 'Ajustes & Aprovações',
    href: '/adjustments',
    icon: SlidersHorizontal,
  },
  { label: 'Auditoria & Relatórios', href: '/audit', icon: ShieldCheck },
];

export const SIDEBAR_GROUPS: NavGroup[] = [
  {
    title: 'Principal',
    items: PRIMARY_NAV_ITEMS,
  },
  {
    title: 'Avançado',
    items: ADVANCED_NAV_ITEMS,
  },
];

export interface SidebarUser {
  nome?: string;
  email?: string;
  perfil?: string;
}

export interface SidebarProps {
  user?: SidebarUser | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
}

function isItemActive(pathname: string, href: string): boolean {
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isAdvancedRoute(pathname: string): boolean {
  return ADVANCED_NAV_ITEMS.some((item) => isItemActive(pathname, item.href));
}

export function Sidebar({
  user,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
}: SidebarProps) {
  const pathname = usePathname() ?? '/inicio';
  const [advancedOverride, setAdvancedOverride] = React.useState<{
    pathname: string;
    open: boolean;
  } | null>(null);

  const advancedOpen =
    advancedOverride?.pathname === pathname
      ? advancedOverride.open
      : isAdvancedRoute(pathname);

  const handleToggleAdvanced = () => {
    setAdvancedOverride({ pathname, open: !advancedOpen });
  };

  React.useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const renderNavItem = (
    item: NavItem,
    showLabels: boolean,
    isMobileDrawer: boolean,
  ) => {
    const active = isItemActive(pathname, item.href);
    const Icon = item.icon;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={isMobileDrawer ? onCloseMobile : undefined}
          aria-current={active ? 'page' : undefined}
          aria-label={!showLabels ? item.label : undefined}
          title={!showLabels ? item.label : undefined}
          className={[
            'relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
            active
              ? 'bg-sidebar-active font-semibold text-sidebar-active-ink'
              : 'text-sidebar-ink hover:bg-sidebar-hover hover:text-ink',
            !showLabels ? 'justify-center px-2' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {active && (
            <span
              aria-hidden="true"
              className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-sidebar-active-ink"
            />
          )}
          <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {showLabels && <span className="truncate">{item.label}</span>}
        </Link>
      </li>
    );
  };

  const renderNavContent = (isMobileDrawer: boolean) => {
    const showLabels = isMobileDrawer || !collapsed;
    const advancedListId = isMobileDrawer
      ? 'sidebar-advanced-nav-mobile'
      : 'sidebar-advanced-nav-desktop';

    return (
      <div className="flex h-full flex-col border-r border-border bg-sidebar text-sidebar-ink">
        {/* Topo da Sidebar */}
        <div className="flex h-14 items-center justify-between border-b border-border px-3">
          <Link
            href="/inicio"
            onClick={isMobileDrawer ? onCloseMobile : undefined}
            className={[
              'flex items-center gap-2.5 overflow-hidden rounded-lg px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
              !showLabels ? 'mx-auto' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            title="SGE Fortal"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
              <Box className="h-5 w-5" aria-hidden="true" />
            </div>
            {showLabels && (
              <span className="truncate text-base font-semibold tracking-tight text-ink">
                SGE Fortal
              </span>
            )}
          </Link>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fechar menu"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navegação principal (5 abas) + grupo recolhível Avançado */}
        <nav
          aria-label="Navegação principal"
          className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4"
        >
          <ul className="space-y-1">
            {PRIMARY_NAV_ITEMS.map((item) =>
              renderNavItem(item, showLabels, isMobileDrawer),
            )}
          </ul>

          <div className="border-t border-border pt-3">
            <button
              type="button"
              onClick={handleToggleAdvanced}
              aria-expanded={advancedOpen}
              aria-controls={advancedListId}
              aria-label={!showLabels ? 'Avançado' : undefined}
              title={!showLabels ? 'Avançado' : undefined}
              className={[
                'flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider text-sidebar-muted transition-colors cursor-pointer',
                'hover:bg-sidebar-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                showLabels ? 'justify-between gap-2' : 'justify-center px-2',
              ].join(' ')}
            >
              {showLabels ? (
                <>
                  <span className="truncate">Avançado</span>
                  <ChevronDown
                    className={[
                      'h-4 w-4 shrink-0 transition-transform duration-150',
                      advancedOpen ? 'rotate-180' : '',
                    ].join(' ')}
                    aria-hidden="true"
                  />
                </>
              ) : (
                <SlidersHorizontal
                  className="h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>

            {advancedOpen && (
              <ul id={advancedListId} className="mt-1 space-y-1">
                {ADVANCED_NAV_ITEMS.map((item) =>
                  renderNavItem(item, showLabels, isMobileDrawer),
                )}
              </ul>
            )}
          </div>
        </nav>

        {/* Rodapé do usuário + Sair + Recolher */}
        <div className="space-y-1 border-t border-border p-3">
          {showLabels && user && (
            <div className="mb-2 px-2">
              <p className="truncate text-sm font-medium text-ink">
                {user.nome || user.email || 'Usuário'}
              </p>
              {user.perfil && (
                <p className="truncate text-xs text-sidebar-muted">
                  {user.perfil}
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onLogout}
            aria-label={!showLabels ? 'Sair' : undefined}
            title={!showLabels ? 'Sair' : undefined}
            className={[
              'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-muted transition-colors cursor-pointer',
              'hover:bg-sidebar-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
              !showLabels ? 'justify-center px-2' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
            {showLabels && <span>Sair</span>}
          </button>

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
              title={collapsed ? 'Expandir menu' : 'Recolher menu'}
              className={[
                'hidden lg:flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-muted transition-colors cursor-pointer',
                'hover:bg-sidebar-hover hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                collapsed ? 'justify-center px-2' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {collapsed ? (
                <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              ) : (
                <>
                  <ChevronLeft
                    className="h-5 w-5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Recolher</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop fixa */}
      <aside
        className={[
          'hidden lg:block shrink-0 transition-[width] duration-200',
          collapsed ? 'w-[72px]' : 'w-64',
        ].join(' ')}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Drawer Mobile / Tablet */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-900/50 transition-opacity"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu lateral"
            className="relative z-50 w-72 max-w-[85vw] shadow-xl"
          >
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
