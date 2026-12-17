'use client';

import * as React from 'react';
import { LogOut, Menu } from 'lucide-react';
import type { SidebarUser } from './Sidebar';

export interface TopbarProps {
  title: string;
  user?: SidebarUser | null;
  actions?: React.ReactNode;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
}

export function Topbar({
  title,
  user,
  actions,
  onOpenMobileMenu,
  onLogout,
}: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 w-full items-center justify-between gap-3 overflow-x-clip border-b border-border bg-page px-4 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu"
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <h1 className="truncate text-base font-semibold text-ink sm:text-lg">
          {title}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {actions}

        {user && (
          <div className="hidden md:flex min-w-0 items-center gap-2 text-right">
            <span className="max-w-[140px] truncate text-sm font-medium text-ink lg:max-w-[200px]">
              {user.nome || user.email}
            </span>
            {user.perfil && (
              <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">
                {user.perfil}
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          aria-label="Sair do sistema"
          className="inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Sair</span>
        </button>
      </div>
    </header>
  );
}
