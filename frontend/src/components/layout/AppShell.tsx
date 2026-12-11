'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, removeUser } from '@/lib/api';
import { Sidebar, type SidebarUser } from './Sidebar';
import { Topbar } from './Topbar';

export interface AppShellProps {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function getRawUserSnapshot(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('user');
}

function getServerUserSnapshot(): string | null {
  return null;
}

export function AppShell({ title, actions, children }: AppShellProps) {
  const router = useRouter();
  const rawUser = React.useSyncExternalStore(
    subscribeStorage,
    getRawUserSnapshot,
    getServerUserSnapshot,
  );
  const user = React.useMemo<SidebarUser | null>(() => {
    if (!rawUser) return null;
    try {
      return JSON.parse(rawUser) as SidebarUser;
    } catch {
      return null;
    }
  }, [rawUser]);

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleLogout = React.useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Sessão já expirada ou backend indisponível — prosseguir com limpeza local
    } finally {
      removeUser();
      setMobileOpen(false);
      router.push('/login');
    }
  }, [router]);

  return (
    <div className="flex min-h-screen bg-page text-ink">
      <Sidebar
        user={user}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={title}
          user={user}
          actions={actions}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 bg-subtle p-4 sm:p-6">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
