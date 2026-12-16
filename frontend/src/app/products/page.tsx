'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import {
  ExpiryAlertsCard,
  type ExpiryWindowDays,
} from '@/components/products/ExpiryAlertsCard';
import { BatchLookupCard } from '@/components/products/BatchLookupCard';
import { RegisterProductCard } from '@/components/products/RegisterProductCard';
import { AbcAndDisableCard } from '@/components/products/AbcAndDisableCard';
import {
  getExpiryAlerts,
  type ExpiryAlert,
} from '@/services/products.service';

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export default function ProductsPage() {
  const router = useRouter();
  const canManageProducts = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );

  const [days, setDays] = React.useState<ExpiryWindowDays>(30);
  const [alerts, setAlerts] = React.useState<ExpiryAlert[]>([]);
  const [loadingAlerts, setLoadingAlerts] = React.useState(true);
  const [alertsError, setAlertsError] = React.useState<string | null>(null);

  const loadAlerts = React.useCallback(async (windowDays: ExpiryWindowDays) => {
    setLoadingAlerts(true);
    setAlertsError(null);
    try {
      const data = await getExpiryAlerts(windowDays);
      setAlerts(data);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao carregar alertas de vencimento.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setAlertsError(msg);
      }
    } finally {
      setLoadingAlerts(false);
    }
  }, []);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    let active = true;
    const syncAlerts = async () => {
      try {
        const data = await getExpiryAlerts(days);
        if (active) {
          setAlerts(data);
          setAlertsError(null);
        }
      } catch (error: unknown) {
        const msg = getErrorMessage(
          error,
          'Erro ao carregar alertas de vencimento.',
        );
        if (
          active &&
          msg !== 'Sessão expirada' &&
          msg !== 'Rate limit atingido'
        ) {
          setAlertsError(msg);
        }
      } finally {
        if (active) {
          setLoadingAlerts(false);
        }
      }
    };

    void syncAlerts();

    return () => {
      active = false;
    };
  }, [days, router]);

  const handleDaysChange = React.useCallback((nextDays: ExpiryWindowDays) => {
    setLoadingAlerts(true);
    setAlertsError(null);
    setDays(nextDays);
  }, []);

  return (
    <AppShell title="Produtos & Lotes">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <ExpiryAlertsCard
            alerts={alerts}
            days={days}
            loading={loadingAlerts}
            error={alertsError}
            onDaysChange={handleDaysChange}
            onRefresh={() => loadAlerts(days)}
          />

          {canManageProducts && <AbcAndDisableCard />}
        </div>

        <div className="space-y-6 lg:col-span-5">
          <BatchLookupCard />
          {canManageProducts && <RegisterProductCard />}
        </div>
      </div>
    </AppShell>
  );
}
