'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArchiveRestore,
  ArrowLeftRight,
  Box,
  Boxes,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  MapPin,
  PackageCheck,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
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

export const SIDEBAR_GROUPS: NavGroup[] = [
  {
    title: 'Visão Geral',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'Operação',
    items: [
      { label: 'Recebimento', href: '/', icon: PackageCheck },
      { label: 'Armazenagem', href: '/putaway', icon: ArchiveRestore },
      { label: 'Expedição', href: '/picking', icon: Truck },
      { label: 'Movimentações', href: '/movements', icon: ArrowLeftRight },
    ],
  },
  {
    title: 'Catálogo & Estoque',
    items: [
      { label: 'Produtos & Lotes', href: '/products', icon: Boxes },
      { label: 'Endereços', href: '/addresses', icon: MapPin },
    ],
  },
  {
    title: 'Controle & Auditoria',
    items: [
      { label: 'Inventário', href: '/inventory', icon: ClipboardCheck },
      {
        label: 'Ajustes & Aprovações',
        href: '/adjustments',
        icon: SlidersHorizontal,
      },
      { label: 'Auditoria & Relatórios', href: '/audit', icon: ShieldCheck },
    ],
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

export function Sidebar({
  user,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
}: SidebarProps) {
  const pathname = usePathname() ?? '/';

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

  const renderNavContent = (isMobileDrawer: boolean) => {
    const showLabels = isMobileDrawer || !collapsed;

    return (
      <div className="flex h-full flex-col border-r border-border bg-sidebar text-sidebar-ink">
        {/* Topo da Sidebar */}
        <div className="flex h-14 items-center justify-between border-b border-border px-3">
          <Link
            href="/"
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

        {/* Navegação agrupada */}
        <nav
          aria-label="Navegação principal"
          className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
        >
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              {showLabels && (
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted">
                  {group.title}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = isItemActive(pathname, item.href);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={isMobileDrawer ? onCloseMobile : undefined}
                        aria-current={active ? 'page' : undefined}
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
                        {showLabels && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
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
