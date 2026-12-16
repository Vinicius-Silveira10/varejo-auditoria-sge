import { apiFetch } from '@/lib/api';

export type AdjustmentStatus = 'PENDENTE' | 'APROVADO' | 'REJEITADO';
export type ApprovalLevel = 'GESTOR' | 'GESTOR_CONTROLADORIA' | string;

export interface RequestAdjustmentPayload {
  loteId: number;
  quantidadeDelta: number;
  motivo: string;
}

export interface AdjustmentRecord {
  id: number;
  loteId: number;
  quantidadeDelta: number;
  motivo: string;
  valorDelta: number;
  saldoTeorico: number;
  statusAprovacao: AdjustmentStatus | string;
  solicitanteId: number;
  aprovadorId?: number | null;
  criadoEm?: string;
  nivelAprovacaoExigido?: ApprovalLevel;
  lote?: {
    numeroLote: string;
    produto?: {
      sku: string;
      descricao: string;
    };
  };
}

export interface RequestAdjustmentResponse {
  ajuste: AdjustmentRecord;
  nivelAprovacaoExigido: ApprovalLevel;
}

export interface ApproveAdjustmentResponse {
  message?: string;
  statusAprovacao?: string;
  [key: string]: unknown;
}

export interface BatchLookup {
  id: number;
  numeroLote: string;
  produtoId: number;
  quantidade: number;
  validade?: string | null;
  [key: string]: unknown;
}

interface BatchLookupApiResponse {
  data?: BatchLookup;
}

export async function requestAdjustment(
  dto: RequestAdjustmentPayload,
): Promise<RequestAdjustmentResponse> {
  return (await apiFetch('/adjustments/request', {
    method: 'POST',
    body: JSON.stringify(dto),
  })) as RequestAdjustmentResponse;
}

export async function listAdjustments(
  status: AdjustmentStatus = 'PENDENTE',
): Promise<AdjustmentRecord[]> {
  const response = (await apiFetch(
    `/adjustments/pending?status=${encodeURIComponent(status)}`,
  )) as AdjustmentRecord[] | { data?: AdjustmentRecord[] };

  if (Array.isArray(response)) {
    return response;
  }
  if (response && Array.isArray(response.data)) {
    return response.data;
  }
  return [];
}

export async function approveAdjustment(
  ajusteId: number,
  aprovado: boolean,
): Promise<ApproveAdjustmentResponse> {
  return (await apiFetch('/adjustments/approve', {
    method: 'POST',
    body: JSON.stringify({ ajusteId, aprovado }),
  })) as ApproveAdjustmentResponse;
}

export async function findBatchByNumber(
  batchNumber: string,
): Promise<BatchLookup | null> {
  const trimmed = batchNumber.trim();
  const response = (await apiFetch(
    `/batches/number/${encodeURIComponent(trimmed)}`,
  )) as BatchLookupApiResponse;
  return response?.data ?? null;
}
