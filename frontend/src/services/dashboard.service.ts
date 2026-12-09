import { apiFetch } from '@/lib/api';

interface AccuracyResponse {
  acuraciaPercentual?: number;
}

interface OtifResponse {
  onTimePercentual?: number;
}

interface OccupationResponse {
  totalGlobal?: {
    percentual?: number;
  };
}

interface KpisResponse {
  totalRecontagens?: number;
}

interface RealtimeResponse {
  pickingPendente?: number;
}

interface RupturesResponse {
  rupturasCurvaA?: number;
}

interface DeadStockResponse {
  parados90Dias?: number;
}

interface ShrinkageResponse {
  perdasAjustes?: number;
}

export interface DashboardSnapshot {
  acuracia: number | null;
  otif: number | null;
  ocupacao: number | null;
  pedidosPendentes: number | null;
  recontagens: number | null;
  rupturas: number | null;
  deadStock: number | null;
  shrinkage: number | null;
  failedCount: number;
}

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot> {
  const results = await Promise.allSettled([
    apiFetch('/dashboards/accuracy') as Promise<AccuracyResponse>,
    apiFetch('/dashboards/otif') as Promise<OtifResponse>,
    apiFetch('/dashboards/occupation') as Promise<OccupationResponse>,
    apiFetch('/dashboards/kpis') as Promise<KpisResponse>,
    apiFetch('/dashboards/realtime') as Promise<RealtimeResponse>,
    apiFetch('/dashboards/kpi/ruptures') as Promise<RupturesResponse>,
    apiFetch('/dashboards/kpi/dead-stock') as Promise<DeadStockResponse>,
    apiFetch('/dashboards/kpi/shrinkage') as Promise<ShrinkageResponse>,
  ]);

  const [
    accuracyRes,
    otifRes,
    occRes,
    kpisRes,
    realtimeRes,
    rupturesRes,
    deadStockRes,
    shrinkageRes,
  ] = results;

  const failedCount = results.filter((r) => r.status === 'rejected').length;

  return {
    acuracia:
      accuracyRes.status === 'fulfilled'
        ? (accuracyRes.value?.acuraciaPercentual ?? null)
        : null,
    otif:
      otifRes.status === 'fulfilled'
        ? (otifRes.value?.onTimePercentual ?? null)
        : null,
    ocupacao:
      occRes.status === 'fulfilled'
        ? (occRes.value?.totalGlobal?.percentual ?? null)
        : null,
    recontagens:
      kpisRes.status === 'fulfilled'
        ? (kpisRes.value?.totalRecontagens ?? null)
        : null,
    pedidosPendentes:
      realtimeRes.status === 'fulfilled'
        ? (realtimeRes.value?.pickingPendente ?? null)
        : null,
    rupturas:
      rupturesRes.status === 'fulfilled'
        ? (rupturesRes.value?.rupturasCurvaA ?? null)
        : null,
    deadStock:
      deadStockRes.status === 'fulfilled'
        ? (deadStockRes.value?.parados90Dias ?? null)
        : null,
    shrinkage:
      shrinkageRes.status === 'fulfilled'
        ? (shrinkageRes.value?.perdasAjustes ?? null)
        : null,
    failedCount,
  };
}
