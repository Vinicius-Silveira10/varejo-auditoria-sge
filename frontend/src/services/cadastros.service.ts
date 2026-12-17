import { apiFetch } from '@/lib/api';

export type ThermalZone = 'SECO' | 'REFRIGERADO' | 'CONGELADO';

export interface ProductCatalogItem {
  id: number;
  sku: string;
  descricao: string;
  categoria: string;
  perecivel: boolean;
  tipoZonaRequerida: ThermalZone | string;
  custoMedio: number;
  ativo: boolean;
  curvaAbc?: string;
  saldoTotal: number;
  estoqueMinimo: number | null;
  estoqueBaixo: boolean;
}

export interface CreateProductInput {
  sku: string;
  descricao: string;
  categoria: string;
  perecivel: boolean;
  tipoZonaRequerida: ThermalZone;
  estoqueMinimo?: number;
}

export interface ClientItem {
  id: number;
  nome: string;
  documento: string | null;
  telefone: string | null;
  email: string | null;
  cidade: string | null;
  ativo: boolean;
  criadoEm: string;
}

export interface CreateClientInput {
  nome: string;
  documento?: string;
  telefone?: string;
  email?: string;
  cidade?: string;
}

export interface UpdateClientInput {
  nome?: string;
  documento?: string | null;
  telefone?: string | null;
  email?: string | null;
  cidade?: string | null;
  ativo?: boolean;
}

export interface ClientShipmentMovement {
  id: number;
  tipo: string;
  loteId: number;
  quantidade: number;
  motivo: string | null;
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
  pedido?: {
    id: number;
    codigoPedido: string;
    destino: string | null;
    cliente?: {
      id: number;
      nome: string;
    } | null;
  } | null;
}

export interface AddressCatalogItem {
  id: number;
  codigo: string;
  zona: string;
  tipoZona: ThermalZone | string;
  capacidade: number;
  ocupado: number;
  disponivel: number;
  ativo: boolean;
  bloqueado: boolean;
}

export interface CreateAddressInput {
  codigo: string;
  zona: string;
  capacidade: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

interface MutationResponse<T> {
  message?: string;
  data: T;
}

export function formatKg(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })} kg`;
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

export async function listProducts(
  search?: string,
  page = 1,
  limit = 50,
): Promise<PaginatedResult<ProductCatalogItem>> {
  const qs = buildQuery({ search: search?.trim(), page, limit });
  const res = (await apiFetch(
    `/products${qs}`,
  )) as Partial<PaginatedResult<ProductCatalogItem>>;
  return {
    data: Array.isArray(res?.data) ? res.data : [],
    total: typeof res?.total === 'number' ? res.total : 0,
    page: typeof res?.page === 'number' ? res.page : page,
    limit: typeof res?.limit === 'number' ? res.limit : limit,
  };
}

export async function createProduct(
  payload: CreateProductInput,
): Promise<MutationResponse<ProductCatalogItem>> {
  return (await apiFetch('/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as MutationResponse<ProductCatalogItem>;
}

export async function disableProduct(
  id: number,
): Promise<MutationResponse<ProductCatalogItem>> {
  return (await apiFetch(`/products/${id}/disable`, {
    method: 'PATCH',
  })) as MutationResponse<ProductCatalogItem>;
}

export async function listClients(
  search?: string,
  page = 1,
  limit = 50,
): Promise<PaginatedResult<ClientItem>> {
  const qs = buildQuery({
    search: search?.trim(),
    ativo: true,
    page,
    limit,
  });
  const res = (await apiFetch(
    `/clients${qs}`,
  )) as Partial<PaginatedResult<ClientItem>>;
  return {
    data: Array.isArray(res?.data) ? res.data : [],
    total: typeof res?.total === 'number' ? res.total : 0,
    page: typeof res?.page === 'number' ? res.page : page,
    limit: typeof res?.limit === 'number' ? res.limit : limit,
  };
}

export async function createClient(
  payload: CreateClientInput,
): Promise<MutationResponse<ClientItem>> {
  return (await apiFetch('/clients', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as MutationResponse<ClientItem>;
}

export async function updateClient(
  id: number,
  payload: UpdateClientInput,
): Promise<MutationResponse<ClientItem>> {
  return (await apiFetch(`/clients/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })) as MutationResponse<ClientItem>;
}

export async function disableClient(
  id: number,
): Promise<MutationResponse<ClientItem>> {
  return (await apiFetch(`/clients/${id}/disable`, {
    method: 'PATCH',
  })) as MutationResponse<ClientItem>;
}

export async function getClientShipments(
  clienteId: number,
  limit = 50,
): Promise<ClientShipmentMovement[]> {
  const qs = buildQuery({ clienteId, limit });
  const res = (await apiFetch(
    `/movements${qs}`,
  )) as Partial<PaginatedResult<ClientShipmentMovement>>;
  return Array.isArray(res?.data) ? res.data : [];
}

export async function listAddresses(
  search?: string,
  page = 1,
  limit = 50,
): Promise<PaginatedResult<AddressCatalogItem>> {
  const qs = buildQuery({ search: search?.trim(), page, limit });
  const res = (await apiFetch(
    `/addresses${qs}`,
  )) as Partial<PaginatedResult<AddressCatalogItem>>;
  return {
    data: Array.isArray(res?.data) ? res.data : [],
    total: typeof res?.total === 'number' ? res.total : 0,
    page: typeof res?.page === 'number' ? res.page : page,
    limit: typeof res?.limit === 'number' ? res.limit : limit,
  };
}

export async function createAddress(
  payload: CreateAddressInput,
): Promise<MutationResponse<AddressCatalogItem>> {
  return (await apiFetch('/addresses', {
    method: 'POST',
    body: JSON.stringify({
      codigo: payload.codigo,
      zona: payload.zona,
      capacidade: payload.capacidade,
    }),
  })) as MutationResponse<AddressCatalogItem>;
}

export async function disableAddress(
  id: number,
): Promise<MutationResponse<AddressCatalogItem>> {
  return (await apiFetch(`/addresses/${id}/disable`, {
    method: 'PATCH',
  })) as MutationResponse<AddressCatalogItem>;
}
