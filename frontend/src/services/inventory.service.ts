import { apiFetch } from '@/lib/api';

export interface StartCountResponse {
  id: number;
  loteId?: number;
  status?: string;
  [key: string]: unknown;
}

export interface RegisterCountPayload {
  contagemId: number;
  quantidadeFisica: number;
  isRecontagem?: boolean;
}

export interface RegisterCountResponse {
  contagem?: {
    id: number;
    status?: string;
    [key: string]: unknown;
  };
  precisaRecontagem?: boolean;
  message?: string;
  [key: string]: unknown;
}

export interface AccuracyReport {
  totalItensContados: number;
  totalTeorico: number;
  totalFisico: number;
  acuraciaPercentual: number;
  perdaFinanceiraTotal: number;
}

export interface InventoryValueItem {
  produtoId: number;
  sku: string;
  descricao: string;
  quantidadeTotal: number;
  custoMedio: number;
  valorTotal: number;
}

export interface InventoryValueReport {
  itens: InventoryValueItem[];
  valorTotalGeral: number;
}

interface AccuracyReportApiResponse {
  data?: AccuracyReport;
}

interface ValueReportApiResponse {
  data?: InventoryValueReport;
}

export async function startCount(loteId: number): Promise<StartCountResponse> {
  return (await apiFetch('/inventory/start', {
    method: 'POST',
    body: JSON.stringify({ loteId }),
  })) as StartCountResponse;
}

export async function registerCount(
  dto: RegisterCountPayload,
): Promise<RegisterCountResponse> {
  const payload: RegisterCountPayload = {
    contagemId: dto.contagemId,
    quantidadeFisica: dto.quantidadeFisica,
    ...(dto.isRecontagem ? { isRecontagem: true } : {}),
  };

  return (await apiFetch('/inventory/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as RegisterCountResponse;
}

export async function getAccuracyReport(): Promise<AccuracyReport> {
  const response = (await apiFetch(
    '/inventory/report/accuracy',
  )) as AccuracyReportApiResponse;
  return (
    response?.data ?? {
      totalItensContados: 0,
      totalTeorico: 0,
      totalFisico: 0,
      acuraciaPercentual: 100,
      perdaFinanceiraTotal: 0,
    }
  );
}

export async function getValueReport(): Promise<InventoryValueReport> {
  const response = (await apiFetch(
    '/inventory/report/value',
  )) as ValueReportApiResponse;
  return {
    itens: Array.isArray(response?.data?.itens) ? response.data.itens : [],
    valorTotalGeral: response?.data?.valorTotalGeral ?? 0,
  };
}
