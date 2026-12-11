import { apiFetch } from '@/lib/api';

export interface ReceiveBatchPayload {
  produtoId: number;
  numeroLote: string;
  quantidade: number;
  custoAquisicao: number;
  validade?: string;
  evidenciaUrl?: string;
  notaFiscalId?: number;
}

export interface ReceiveBatchResult {
  message: string;
  data: {
    id: number;
    numeroLote: string;
    produtoId: number;
    quantidade: number;
    [key: string]: unknown;
  };
}

export interface PendingPutawayBatch {
  loteId: number;
  numeroLote: string;
  produtoId: number;
  produtoSku: string;
  produtoDescricao: string;
  quantidadeTotal: number;
  quantidadePendente: number;
  validade: string | null;
}

export interface ProcessNfeResult {
  message: string;
  data: {
    notaFiscalId: number;
    chaveAcesso: string;
    status: 'CONFERIDO' | 'DIVERGENTE' | string;
    divergencias: Array<Record<string, unknown> | string>;
    lotesGerados: number;
  };
}

interface PendingPutawayResponse {
  data?: PendingPutawayBatch[];
}

export async function receiveBatch(
  payload: ReceiveBatchPayload,
): Promise<ReceiveBatchResult> {
  return (await apiFetch('/batches', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as ReceiveBatchResult;
}

export async function fetchPendingPutawayBatches(): Promise<
  PendingPutawayBatch[]
> {
  const response = (await apiFetch(
    '/batches/pending-putaway',
  )) as PendingPutawayResponse;
  return Array.isArray(response?.data) ? response.data : [];
}

export async function processNfeXml(
  xmlContent: string,
): Promise<ProcessNfeResult> {
  return (await apiFetch('/nfe/process', {
    method: 'POST',
    body: JSON.stringify({ xmlContent }),
  })) as ProcessNfeResult;
}
