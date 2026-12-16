'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { AuditChainCard } from '@/components/audit/AuditChainCard';
import { CostHistoryCard } from '@/components/audit/CostHistoryCard';
import { AuditGovernanceCard } from '@/components/audit/AuditGovernanceCard';

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

export default function AuditPage() {
  const router = useRouter();
  const canViewCosts = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );
  const canGovernAudit = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('ADMIN'),
    () => false,
  );

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
    }
  }, [router]);

  return (
    <AppShell title="Auditoria & Relatórios">
      {canViewCosts ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <AuditChainCard />
            {canGovernAudit && <AuditGovernanceCard />}
          </div>

          <div className="lg:col-span-7">
            <CostHistoryCard />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-3xl">
          <AuditChainCard />
        </div>
      )}
    </AppShell>
  );
}
