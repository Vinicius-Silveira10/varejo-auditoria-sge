import { apiFetch } from '@/lib/api';
import {
  formatKg,
  type PaginatedResult,
  type ProductCatalogItem,
} from './cadastros.service';

export { formatKg };
export type StockProductItem = ProductCatalogItem;

export interface BatchAllocationItem {
  enderecoId: number;
  codigo?: string;
  zona?: string;
  quantidadeAlocada: number;
}

export interface StockBatchItem {
  id: number;
  numeroLote: string;
  produtoId: number;
  quantidade: number;
  validade: string | null;
  ativo: boolean;
  emInventario: boolean;
  produto?: {
    id: number;
    sku: string;
    descricao: string;
    categoria: string;
    tipoZonaRequerida: string;
  };
  alocacoes: BatchAllocationItem[];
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

export async function listStockProducts(params?: {
  search?: string;
  lowStock?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResult<StockProductItem>> {
  const page = params?.page ?? 1;
  const limit = params?.limit ?? 50;
  const qs = buildQuery({
    search: params?.search?.trim(),
    lowStock: params?.lowStock ? true : undefined,
    page,
    limit,
  });
  const res = (await apiFetch(
    `/products${qs}`,
  )) as Partial<PaginatedResult<StockProductItem>>;
  return {
    data: Array.isArray(res?.data) ? res.data : [],
    total: typeof res?.total === 'number' ? res.total : 0,
    page: typeof res?.page === 'number' ? res.page : page,
    limit: typeof res?.limit === 'number' ? res.limit : limit,
  };
}

export async function listProductBatches(params: {
  produtoId: number;
  onlyAvailable?: boolean;
  page?: number;
  limit?: number;
}): Promise<PaginatedResult<StockBatchItem>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 50;
  const qs = buildQuery({
    produtoId: params.produtoId,
    onlyAvailable: params.onlyAvailable ? true : undefined,
    page,
    limit,
  });
  const res = (await apiFetch(
    `/batches${qs}`,
  )) as Partial<PaginatedResult<StockBatchItem>>;
  return {
    data: Array.isArray(res?.data) ? res.data : [],
    total: typeof res?.total === 'number' ? res.total : 0,
    page: typeof res?.page === 'number' ? res.page : page,
    limit: typeof res?.limit === 'number' ? res.limit : limit,
  };
}
