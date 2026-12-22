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

function toPaginated<T>(
  raw: unknown,
): { data: T[]; total: number } {
  const res = raw as Partial<PaginatedResult<T>> | undefined;
  const data = Array.isArray(res?.data) ? res.data : [];
  const total = typeof res?.total === 'number' ? res.total : data.length;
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

export async function fetchHomeOverview(): Promise<HomeOverviewData> {
  const [lowStockRes, pendingOrdersRes, recentEntriesRes, recentExitsRes] =
    await Promise.allSettled([
      apiFetch('/products?lowStock=true&limit=10').then((raw) =>
        toPaginated<HomeLowStockProduct>(raw),
      ),
      apiFetch('/orders?status=PENDENTE&limit=10').then((raw) =>
        toPaginated<HomePendingOrder>(raw),
      ),
      apiFetch('/movements?tipo=ENTRADA&limit=5').then((raw) =>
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
    recentExits: toBlockState(
      recentExitsRes,
      'Erro ao carregar últimas saídas.',
    ),
  };
}
