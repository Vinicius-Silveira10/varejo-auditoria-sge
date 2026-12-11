import { apiFetch } from '@/lib/api';

export type MovementType =
  | 'ENTRADA'
  | 'SAIDA'
  | 'AJUSTE'
  | 'INVENTARIO'
  | 'EXPEDICAO';

export interface RegisterMovementPayload {
  tipo: MovementType;
  loteId: number;
  quantidade: number;
  enderecoOrigemId?: number;
  enderecoDestinoId?: number;
  motivo?: string;
}

export interface BatchLookupResult {
  id: number;
  numeroLote: string;
  produtoId: number;
  quantidade: number;
  validade?: string | null;
  [key: string]: unknown;
}

export interface MovementRecord {
  id: number;
  tipo: MovementType | string;
  loteId: number;
  quantidade: number;
  enderecoOrigemId?: number | null;
  enderecoDestinoId?: number | null;
  motivo?: string | null;
  dataHora?: string;
  createdAt?: string;
}

interface RegisterMovementResponse {
  message: string;
  data: MovementRecord;
}

interface BatchMovementsResponse {
  data?: MovementRecord[];
}

interface BatchLookupResponse {
  data?: BatchLookupResult;
}

export async function registerMovement(
  payload: RegisterMovementPayload,
): Promise<RegisterMovementResponse> {
  return (await apiFetch('/movements', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as RegisterMovementResponse;
}

export async function fetchBatchMovements(
  loteId: number,
): Promise<MovementRecord[]> {
  const response = (await apiFetch(
    `/movements/batch/${loteId}`,
  )) as BatchMovementsResponse;
  return Array.isArray(response?.data) ? response.data : [];
}

export async function findBatchByNumber(
  batchNumber: string,
): Promise<BatchLookupResult | null> {
  const trimmed = batchNumber.trim();
  const response = (await apiFetch(
    `/batches/number/${encodeURIComponent(trimmed)}`,
  )) as BatchLookupResponse;
  return response?.data ?? null;
}
