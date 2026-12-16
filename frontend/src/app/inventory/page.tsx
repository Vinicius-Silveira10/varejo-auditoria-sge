'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { StartCountCard } from '@/components/inventory/StartCountCard';
import { RegisterCountCard } from '@/components/inventory/RegisterCountCard';
import { InventoryReportsCard } from '@/components/inventory/InventoryReportsCard';
import {
  getAccuracyReport,
  getValueReport,
  type AccuracyReport,
  type InventoryValueReport,
} from '@/services/inventory.service';

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

export default function InventoryPage() {
  const router = useRouter();
  const canManageInventory = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );

  const [contagemId, setContagemId] = React.useState('');

  const [accuracy, setAccuracy] = React.useState<AccuracyReport | null>(null);
  const [valueReport, setValueReport] =
    React.useState<InventoryValueReport | null>(null);
  const [loadingReports, setLoadingReports] = React.useState(true);
  const [accuracyFailed, setAccuracyFailed] = React.useState(false);
  const [valueFailed, setValueFailed] = React.useState(false);

  const loadReports = React.useCallback(async () => {
    setLoadingReports(true);
    const [accRes, valRes] = await Promise.allSettled([
      getAccuracyReport(),
      getValueReport(),
    ]);

    if (accRes.status === 'fulfilled') {
      setAccuracy(accRes.value);
      setAccuracyFailed(false);
    } else {
      setAccuracy(null);
      setAccuracyFailed(true);
    }

    if (valRes.status === 'fulfilled') {
      setValueReport(valRes.value);
      setValueFailed(false);
    } else {
      setValueReport(null);
      setValueFailed(true);
    }

    setLoadingReports(false);
  }, []);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    if (!canManageInventory) {
      return;
    }

    let active = true;
    const syncReports = async () => {
      const [accRes, valRes] = await Promise.allSettled([
        getAccuracyReport(),
        getValueReport(),
      ]);

      if (!active) return;

      if (accRes.status === 'fulfilled') {
        setAccuracy(accRes.value);
        setAccuracyFailed(false);
      } else {
        setAccuracy(null);
        setAccuracyFailed(true);
      }

      if (valRes.status === 'fulfilled') {
        setValueReport(valRes.value);
        setValueFailed(false);
      } else {
        setValueReport(null);
        setValueFailed(true);
      }

      setLoadingReports(false);
    };

    void syncReports();

    return () => {
      active = false;
    };
  }, [canManageInventory, router]);

  return (
    <AppShell title="Inventário">
      {canManageInventory ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <StartCountCard
              onUseCountId={(id) => setContagemId(String(id))}
            />
            <RegisterCountCard
              contagemId={contagemId}
              onContagemIdChange={setContagemId}
              onCountRegistered={loadReports}
            />
          </div>

          <div className="space-y-6 lg:col-span-7">
            <InventoryReportsCard
              accuracy={accuracy}
              valueReport={valueReport}
              loading={loadingReports}
              accuracyFailed={accuracyFailed}
              valueFailed={valueFailed}
              onRefresh={loadReports}
            />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl">
          <RegisterCountCard
            contagemId={contagemId}
            onContagemIdChange={setContagemId}
          />
        </div>
      )}
    </AppShell>
  );
}
