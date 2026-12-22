import { apiFetch } from '@/lib/api';
import {
  formatKg,
  type AddressCatalogItem,
  type PaginatedResult,
  type ProductCatalogItem,
} from './cadastros.service';
import type {
  PendingPutawayBatch,
  ProcessNfeResult,
  ReceiveBatchPayload,
  ReceiveBatchResult,
} from './receiving.service';

export { formatKg };
export type {
  AddressCatalogItem,
  PendingPutawayBatch,
  ProcessNfeResult,
  ProductCatalogItem,
  ReceiveBatchPayload,
  ReceiveBatchResult,
};

export interface RecentEntryMovement {
  id: number;
  tipo: string;
  loteId: number;
  quantidade: number;
  motivo: string | null;
  enderecoDestinoId: number | null;
  criadoEm: string;
  lote?: {
    id: number;
    numeroLote: string;
    produto?: {
      id: number;
      sku: string;
      descricao: string;
    };
  };
}

export interface AllocateBatchPayload {
  loteId: number;
  enderecoDestinoId: number;
  quantidade: number;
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

export async function listProductsForEntry(
  search?: string,
  limit = 50,
): Promise<ProductCatalogItem[]> {
  const qs = buildQuery({ search: search?.trim(), limit });
  const res = (await apiFetch(
    `/products${qs}`,
  )) as Partial<PaginatedResult<ProductCatalogItem>>;
  return Array.isArray(res?.data) ? res.data : [];
}

export async function listAddressesForEntry(
  limit = 50,
): Promise<AddressCatalogItem[]> {
  const qs = buildQuery({ limit });
  const res = (await apiFetch(
    `/addresses${qs}`,
  )) as Partial<PaginatedResult<AddressCatalogItem>>;
  return Array.isArray(res?.data) ? res.data : [];
}

export async function createEntryBatch(
  payload: ReceiveBatchPayload,
): Promise<ReceiveBatchResult> {
  return (await apiFetch('/batches', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as ReceiveBatchResult;
}

export async function allocateBatchToAddress(
  payload: AllocateBatchPayload,
): Promise<{ data: unknown }> {
  return (await apiFetch('/addresses/putaway', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as { data: unknown };
}

export async function processNfeXmlEntry(
  xmlContent: string,
): Promise<ProcessNfeResult> {
  return (await apiFetch('/nfe/process', {
    method: 'POST',
    body: JSON.stringify({ xmlContent }),
  })) as ProcessNfeResult;
}

export async function listPendingDockBatches(): Promise<PendingPutawayBatch[]> {
  const res = (await apiFetch('/batches/pending-putaway')) as {
    data?: PendingPutawayBatch[];
  };
  return Array.isArray(res?.data) ? res.data : [];
}

export async function listRecentEntries(
  limit = 10,
): Promise<RecentEntryMovement[]> {
  const qs = buildQuery({ tipo: 'ENTRADA', limit });
  const res = (await apiFetch(
    `/movements${qs}`,
  )) as Partial<PaginatedResult<RecentEntryMovement>>;
  return Array.isArray(res?.data) ? res.data : [];
}
