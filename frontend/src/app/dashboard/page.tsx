'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import {
  Activity,
  AlertTriangle,
  ArchiveX,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Gauge,
  PackageOpen,
} from 'lucide-react';
import { API_URL } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { StateMessage } from '@/components/ui/StateMessage';
import { KpiCard, type KpiTone } from '@/components/dashboard/KpiCard';
import { RealtimeStatusBar } from '@/components/dashboard/RealtimeStatusBar';
import { DashboardCharts } from '@/components/dashboard/DashboardCharts';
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
          <KpiCard
            title="Recontagens"
            value={formatMetric(snapshot.recontagens)}
            tone={(snapshot.recontagens ?? 0) > 0 ? 'warning' : 'info'}
            icon={<ClipboardList className="h-[18px] w-[18px]" />}
          />
        </div>
      </section>

      <section aria-label="Saúde do Estoque" className="mt-8">
        <h2 className="mb-4 text-lg font-semibold text-ink">
          Saúde do Estoque (Auditoria)
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <KpiCard
            title="Rupturas (Curva A)"
            value={
              snapshot.rupturas === 0
                ? 'Nenhuma ruptura de Curva A no momento'
                : formatMetric(snapshot.rupturas)
            }
            tone={(snapshot.rupturas ?? 0) > 0 ? 'danger' : 'success'}
            isPositiveEmpty={snapshot.rupturas === 0}
            subtext="Baseado em saldo contábil — não reflete disponibilidade física imediata"
            icon={<AlertTriangle className="h-[18px] w-[18px]" />}
          />
          <KpiCard
            title="Dead Stock (>90 dias)"
            value={
              snapshot.deadStock === 0
                ? 'Estoque circulando de forma saudável'
                : formatMetric(snapshot.deadStock)
            }
            tone={(snapshot.deadStock ?? 0) > 0 ? 'warning' : 'success'}
            isPositiveEmpty={snapshot.deadStock === 0}
            icon={<ArchiveX className="h-[18px] w-[18px]" />}
          />
          <KpiCard
            title="Perdas Financeiras (Shrinkage)"
            value={
              snapshot.shrinkage === null && partialFailure
                ? '—'
                : formatCurrency(snapshot.shrinkage)
            }
            tone={
              snapshot.shrinkage !== null && Math.abs(snapshot.shrinkage) > 0
                ? 'danger'
                : 'default'
            }
            icon={<DollarSign className="h-[18px] w-[18px]" />}
          />
        </div>
      </section>

      <DashboardCharts snapshot={snapshot} />
    </AppShell>
  );
}
