import { apiFetch } from '@/lib/api';
import {
  formatKg,
  type ClientShipmentMovement,
  type PaginatedResult,
  type ProductCatalogItem,
} from './cadastros.service';
import type { ExitOrder } from './saidas.service';

export { formatKg };
export type HomeLowStockProduct = ProductCatalogItem;
export type HomePendingOrder = ExitOrder;
export type HomeMovementItem = ClientShipmentMovement;

export type HomeBlockState<T> =
  | { status: 'ok'; data: T[]; total: number }
  | { status: 'error'; error: string };

export interface HomeOverviewData {
  lowStock: HomeBlockState<HomeLowStockProduct>;
  pendingOrders: HomeBlockState<HomePendingOrder>;
  recentEntries: HomeBlockState<HomeMovementItem>;
  recentExits: HomeBlockState<HomeMovementItem>;
}

type PaginatedWithMeta<T> = Partial<PaginatedResult<T>> & {
  meta?: { total?: unknown };
};

function toPaginated<T>(raw: unknown): { data: T[]; total: number } {
  const res = raw as PaginatedWithMeta<T> | undefined;
  const data = Array.isArray(res?.data) ? res.data : [];
  const total =
    typeof res?.total === 'number'
      ? res.total
      : typeof res?.meta?.total === 'number'
        ? res.meta.total
        : data.length;
  return { data, total };
}

function toBlockState<T>(
  settled: PromiseSettledResult<{ data: T[]; total: number }>,
  fallbackMessage: string,
): HomeBlockState<T> {
  if (settled.status === 'fulfilled') {
    return {
      status: 'ok',
      data: settled.value.data,
      total: settled.value.total,
    };
  }
  return {
    status: 'error',
    error:
      settled.reason instanceof Error
        ? settled.reason.message
        : fallbackMessage,
  };
}

function mergeRecentExits(
  expedicaoRes: PromiseSettledResult<{
    data: HomeMovementItem[];
    total: number;
  }>,
  saidaRes: PromiseSettledResult<{
    data: HomeMovementItem[];
    total: number;
  }>,
): HomeBlockState<HomeMovementItem> {
  const fulfilled = [expedicaoRes, saidaRes].filter(
    (
      res,
    ): res is PromiseFulfilledResult<{
      data: HomeMovementItem[];
      total: number;
    }> => res.status === 'fulfilled',
  );

  if (fulfilled.length === 0) {
    const firstReason =
      expedicaoRes.status === 'rejected'
        ? expedicaoRes.reason
        : saidaRes.status === 'rejected'
          ? saidaRes.reason
          : null;
    return {
      status: 'error',
      error:
        firstReason instanceof Error
          ? firstReason.message
          : 'Erro ao carregar últimas saídas.',
    };
  }

  const byId = new Map<number, HomeMovementItem>();
  let total = 0;

  for (const res of fulfilled) {
    total += res.value.total;
    for (const item of res.value.data) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
  }

  const data = Array.from(byId.values())
    .sort((a, b) => {
      const timeA = Date.parse(a.criadoEm) || 0;
      const timeB = Date.parse(b.criadoEm) || 0;
      if (timeB !== timeA) return timeB - timeA;
      return b.id - a.id;
    })
    .slice(0, 5);

  return { status: 'ok', data, total };
}

export async function fetchHomeOverview(): Promise<HomeOverviewData> {
  const [
    lowStockRes,
    pendingOrdersRes,
    recentEntriesRes,
    recentExpedicoesRes,
    recentSaidasRes,
  ] = await Promise.allSettled([
    apiFetch('/products?lowStock=true&limit=10').then((raw) =>
      toPaginated<HomeLowStockProduct>(raw),
    ),
    apiFetch('/orders?status=PENDENTE&limit=10').then((raw) =>
      toPaginated<HomePendingOrder>(raw),
    ),
    apiFetch('/movements?tipo=ENTRADA&limit=5').then((raw) =>
      toPaginated<HomeMovementItem>(raw),
    ),
    apiFetch('/movements?tipo=EXPEDICAO&limit=5').then((raw) =>
      toPaginated<HomeMovementItem>(raw),
    ),
    apiFetch('/movements?tipo=SAIDA&limit=5').then((raw) =>
      toPaginated<HomeMovementItem>(raw),
    ),
  ]);

  return {
    lowStock: toBlockState(
      lowStockRes,
      'Erro ao carregar alertas de estoque baixo.',
    ),
    pendingOrders: toBlockState(
      pendingOrdersRes,
      'Erro ao carregar pedidos a enviar.',
    ),
    recentEntries: toBlockState(
      recentEntriesRes,
      'Erro ao carregar últimas entradas.',
    ),
    recentExits: mergeRecentExits(recentExpedicoesRes, recentSaidasRes),
  };
}
