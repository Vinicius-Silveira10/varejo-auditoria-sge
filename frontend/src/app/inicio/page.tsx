'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import {
  fetchHomeOverview,
  type HomeOverviewData,
} from '@/services/inicio.service';
import { AppShell } from '@/components/layout/AppShell';
import { HomeSummaryBar } from '@/components/inicio/HomeSummaryBar';
import { LowStockCard } from '@/components/inicio/LowStockCard';
import { PendingOrdersCard } from '@/components/inicio/PendingOrdersCard';
import { RecentMovementsCard } from '@/components/inicio/RecentMovementsCard';

export default function InicioPage() {
  const router = useRouter();
  const [authorized] = React.useState<boolean>(() => Boolean(getUser()));
  const [overview, setOverview] = React.useState<HomeOverviewData | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!authorized) {
      router.push('/login');
    }
  }, [authorized, router]);

  const handleRefresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchHomeOverview();
      setOverview(data);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!authorized) return;
    let active = true;
    void (async () => {
      try {
        const data = await fetchHomeOverview();
        if (active) setOverview(data);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authorized]);

  if (!authorized) {
    return null;
  }

  return (
    <AppShell title="Início">
      <div className="space-y-6">
        <HomeSummaryBar
          overview={overview}
          loading={loading}
          onRefresh={() => void handleRefresh()}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <LowStockCard
            state={overview?.lowStock ?? null}
            loading={loading}
            onRetry={() => void handleRefresh()}
          />

          <PendingOrdersCard
            state={overview?.pendingOrders ?? null}
            loading={loading}
            onRetry={() => void handleRefresh()}
          />

          <RecentMovementsCard
            kind="entries"
            state={overview?.recentEntries ?? null}
            loading={loading}
            onRetry={() => void handleRefresh()}
          />

          <RecentMovementsCard
            kind="exits"
            state={overview?.recentExits ?? null}
            loading={loading}
            onRetry={() => void handleRefresh()}
          />
        </div>
      </div>
    </AppShell>
  );
}
