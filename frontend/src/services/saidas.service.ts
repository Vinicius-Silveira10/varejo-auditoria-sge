import { apiFetch } from '@/lib/api';
import {
  formatKg,
  type ClientItem,
  type PaginatedResult,
  type ProductCatalogItem,
} from './cadastros.service';
import type { StockBatchItem } from './estoque.service';

export { formatKg };
export type { ClientItem, ProductCatalogItem, StockBatchItem };

export type ExitOrderStatus = 'PENDENTE' | 'EXPEDIDO';

export interface ExitOrderItem {
  id: number;
  pedidoId: number;
  produtoId: number;
  loteId?: number | null;
  quantidadeSolicitada: number;
  quantidadeSeparada: number;
  produto?: {
    id: number;
    sku: string;
    descricao: string;
  };
  lote?: {
    id: number;
    numeroLote: string;
    validade: string | null;
  } | null;
}

export interface ExitOrder {
  id: number;
  codigoPedido: string;
  status: string;
  valorTotal: number;
  clienteId?: number | null;
  destino?: string | null;
  cliente?: {
    id: number;
    nome: string;
    documento: string | null;
    cidade: string | null;
  } | null;
  criadoEm: string;
  atualizadoEm: string;
  itens: ExitOrderItem[];
}

export interface CreateExitOrderPayload {
  codigoPedido: string;
  clienteId?: number;
  destino?: string;
  itens: Array<{
    produtoId: number;
    loteId?: number;
    quantidadeSolicitada: number;
  }>;
}

export function generateOrderCode(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  return `SAI-${y}${m}${d}-${hh}${mm}`;
}

function buildQuery(
  params: Record<string, string | number | boolean | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export async function listClientsForExit(
  search?: string,
  limit = 50,
): Promise<ClientItem[]> {
  const qs = buildQuery({
    search: search?.trim(),
    ativo: true,
    limit,
  });
  const res = (await apiFetch(
    `/clients${qs}`,
  )) as Partial<PaginatedResult<ClientItem>>;
  return Array.isArray(res?.data) ? res.data : [];
}

export async function listProductsForExit(
  search?: string,
  limit = 50,
): Promise<ProductCatalogItem[]> {
  const qs = buildQuery({
    search: search?.trim(),
    limit,
  });
  const res = (await apiFetch(
    `/products${qs}`,
  )) as Partial<PaginatedResult<ProductCatalogItem>>;
  return Array.isArray(res?.data) ? res.data : [];
}

export async function listAvailableBatchesForProduct(
  produtoId: number,
  limit = 50,
): Promise<StockBatchItem[]> {
  const qs = buildQuery({
    produtoId,
    onlyAvailable: true,
    limit,
  });
  const res = (await apiFetch(
    `/batches${qs}`,
  )) as Partial<PaginatedResult<StockBatchItem>>;
  return Array.isArray(res?.data) ? res.data : [];
}

export async function listExitOrders(
  status: ExitOrderStatus,
  limit = 50,
): Promise<ExitOrder[]> {
  const qs = buildQuery({ status, limit });
  const res = (await apiFetch(
    `/orders${qs}`,
  )) as Partial<PaginatedResult<ExitOrder>>;
  return Array.isArray(res?.data) ? res.data : [];
}

export async function createExitOrder(
  payload: CreateExitOrderPayload,
): Promise<{ message?: string; data: ExitOrder }> {
  return (await apiFetch('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as { message?: string; data: ExitOrder };
}

export async function dispatchExitOrder(
  orderId: number,
): Promise<{ message?: string; data: unknown }> {
  return (await apiFetch(`/orders/${orderId}/dispatch`, {
    method: 'POST',
  })) as { message?: string; data: unknown };
}

export async function cancelExitOrder(
  orderId: number,
): Promise<{ message?: string; data: { id: number; cancelled: true } }> {
  return (await apiFetch(`/orders/${orderId}`, {
    method: 'DELETE',
  })) as { message?: string; data: { id: number; cancelled: true } };
}
