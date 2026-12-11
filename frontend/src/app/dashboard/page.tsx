'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import { Activity, CheckCircle2, Gauge, PackageOpen } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { StateMessage } from '@/components/ui/StateMessage';
import { KpiCard, type KpiTone } from '@/components/dashboard/KpiCard';
import { RealtimeStatusBar } from '@/components/dashboard/RealtimeStatusBar';
import { DashboardCharts } from '@/components/dashboard/DashboardCharts';
import {
  OperationalAttentionCard,
  QuickIndicatorsCard,
  StockHealthCard,
} from '@/components/dashboard/DashboardSidePanels';
import {
  fetchDashboardSnapshot,
  type DashboardSnapshot,
} from '@/services/dashboard.service';

const INITIAL_SNAPSHOT: DashboardSnapshot = {
  acuracia: null,
  otif: null,
  ocupacao: null,
  pedidosPendentes: null,
  recontagens: null,
  rupturas: null,
  deadStock: null,
  shrinkage: null,
  failedCount: 0,
};

function getPercentTone(value: number | null): KpiTone {
  if (value === null) return 'default';
  if (value >= 98) return 'success';
  if (value >= 95) return 'warning';
  return 'danger';
}

function getOccupationTone(value: number | null): KpiTone {
  if (value === null) return 'default';
  if (value <= 80) return 'info';
  if (value <= 90) return 'warning';
  return 'danger';
}

function formatCurrency(value: number | null): string {
  if (value === null) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Math.abs(value));
}

export default function DashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [wsConnected, setWsConnected] = React.useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = React.useState<string | null>(null);
  const [snapshot, setSnapshot] =
    React.useState<DashboardSnapshot>(INITIAL_SNAPSHOT);

  const applySnapshot = React.useCallback((next: DashboardSnapshot) => {
    setSnapshot(next);
    setLastUpdatedAt(
      new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    );
    setLoading(false);
    setRefreshing(false);
  }, []);

  const handleManualRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await fetchDashboardSnapshot();
      applySnapshot(next);
    } finally {
      setRefreshing(false);
    }
  }, [applySnapshot]);

  React.useEffect(() => {
    if (!hasRole('GESTOR', 'ADMIN')) {
      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'error', message: 'Acesso restrito' },
        }),
      );
      router.push('/');
      return;
    }

    let active = true;
    const syncDashboard = async () => {
      const next = await fetchDashboardSnapshot();
      if (active) {
        applySnapshot(next);
      }
    };

    void syncDashboard();

    // Polling de fallback a cada 30s (ADR-DASH-002)
    const interval = setInterval(() => {
      void syncDashboard();
    }, 30000);

    const socket = io(API_URL, {
      withCredentials: true,
    });

    socket.on('connect', () => {
      setWsConnected(true);
    });

    socket.on('disconnect', () => {
      setWsConnected(false);
    });

    socket.on('dashboard:update', () => {
      void syncDashboard();
    });

    return () => {
      active = false;
      clearInterval(interval);
      socket.disconnect();
    };
  }, [applySnapshot, router]);

  if (loading) {
    return (
      <AppShell title="Dashboard Gerencial">
        <StateMessage variant="loading" message="Carregando KPIs..." />
      </AppShell>
    );
  }

  const partialFailure = snapshot.failedCount > 0;
  const formatMetric = (
    val: number | null,
    suffix = '',
  ): string | number => {
    if (val === null) return partialFailure ? '—' : `0${suffix}`;
    return suffix ? `${val}${suffix}` : val;
  };

  return (
    <AppShell title="Dashboard Gerencial">
      <RealtimeStatusBar
        wsConnected={wsConnected}
        lastUpdatedAt={lastUpdatedAt}
        refreshing={refreshing}
        onRefresh={() => void handleManualRefresh()}
      />

      {partialFailure && (
        <StateMessage
          variant="error"
          title="Falha ao carregar parte dos indicadores"
          message={`${snapshot.failedCount} endpoint(s) indisponível(is). Os demais KPIs seguem atualizados.`}
          actionLabel="Tentar novamente"
          onAction={() => void handleManualRefresh()}
          className="mb-6"
        />
      )}

      <section aria-label="KPIs Operacionais">
        <h2 className="mb-4 text-lg font-semibold text-ink">Visão Geral</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Acurácia"
            value={formatMetric(snapshot.acuracia, '%')}
            tone={getPercentTone(snapshot.acuracia)}
            icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
          />
          <KpiCard
            title="OTIF"
            value={formatMetric(snapshot.otif, '%')}
            tone={getPercentTone(snapshot.otif)}
            icon={<Activity className="h-[18px] w-[18px]" />}
          />
          <KpiCard
            title="Ocupação Global"
            value={formatMetric(snapshot.ocupacao, '%')}
            tone={getOccupationTone(snapshot.ocupacao)}
            icon={<Gauge className="h-[18px] w-[18px]" />}
          />
          <KpiCard
            title="Pedidos Pendentes"
            value={formatMetric(snapshot.pedidosPendentes)}
            tone="info"
            icon={<PackageOpen className="h-[18px] w-[18px]" />}
          />
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <DashboardCharts snapshot={snapshot} />
          <OperationalAttentionCard
            pedidosPendentes={snapshot.pedidosPendentes}
            recontagens={snapshot.recontagens}
            partialFailure={partialFailure}
          />
        </div>

        <div className="space-y-6 lg:col-span-4">
          <QuickIndicatorsCard
            acuracia={snapshot.acuracia}
            otif={snapshot.otif}
            ocupacao={snapshot.ocupacao}
            partialFailure={partialFailure}
          />
          <StockHealthCard
            snapshot={snapshot}
            partialFailure={partialFailure}
            formatCurrency={formatCurrency}
          />
        </div>
      </div>
    </AppShell>
  );
}
