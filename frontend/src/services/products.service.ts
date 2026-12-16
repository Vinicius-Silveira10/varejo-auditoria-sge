import { apiFetch } from '@/lib/api';

export type ThermalZone = 'SECO' | 'REFRIGERADO' | 'CONGELADO';
export type AbcCurve = 'A' | 'B' | 'C' | string;

export interface ExpiryAlert {
  loteId: number;
  numeroLote: string;
  sku?: string;
  descricao?: string;
  quantidade: number;
  validade: string | null;
  diasParaVencer: number;
}

export interface BatchDetails {
  id: number;
  numeroLote: string;
  produtoId: number;
  quantidade: number;
  validade: string | null;
  produto?: {
    sku?: string;
    descricao?: string;
  };
  [key: string]: unknown;
}

export interface RegisterProductPayload {
  sku: string;
  descricao: string;
  categoria: string;
  perecivel: boolean;
  tipoZonaRequerida: ThermalZone;
}

export interface ProductRecord {
  id: number;
  sku: string;
  descricao: string;
  categoria: string;
  perecivel: boolean;
  tipoZonaRequerida: ThermalZone | string;
  curvaAbc?: AbcCurve | null;
  ativo?: boolean;
}

interface ExpiryAlertsResponse {
  data?: ExpiryAlert[];
}

interface BatchByNumberResponse {
  data?: BatchDetails;
}

interface ProductMutationResponse {
  message: string;
  data: ProductRecord;
}

interface ClassifyAbcResponse {
  message: string;
  data?: ProductRecord[];
}

export async function getExpiryAlerts(days = 30): Promise<ExpiryAlert[]> {
  const response = (await apiFetch(
    `/batches/alerts/expiry?days=${encodeURIComponent(String(days))}`,
  )) as ExpiryAlertsResponse;
  return Array.isArray(response?.data) ? response.data : [];
}

export async function getBatchByNumber(
  batchNumber: string,
): Promise<BatchDetails | null> {
  const trimmed = batchNumber.trim();
  const response = (await apiFetch(
    `/batches/number/${encodeURIComponent(trimmed)}`,
  )) as BatchByNumberResponse;
  return response?.data ?? null;
}

export async function registerProduct(
  dto: RegisterProductPayload,
): Promise<ProductMutationResponse> {
  return (await apiFetch('/products', {
    method: 'POST',
    body: JSON.stringify(dto),
  })) as ProductMutationResponse;
}

export async function disableProduct(
  id: number,
): Promise<ProductMutationResponse> {
  return (await apiFetch(`/products/${id}/disable`, {
    method: 'PATCH',
  })) as ProductMutationResponse;
}

export async function classifyAbc(
  dias = 30,
): Promise<{ message: string; data: ProductRecord[] }> {
  const response = (await apiFetch('/products/classify-abc', {
    method: 'POST',
    body: JSON.stringify({ dias }),
  })) as ClassifyAbcResponse;

  return {
    message: response?.message || 'Classificação ABC recalculada com sucesso',
    data: Array.isArray(response?.data) ? response.data : [],
  };
}
