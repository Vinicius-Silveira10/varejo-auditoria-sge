import { apiFetch } from '@/lib/api';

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

export interface PutawaySuggestion {
  enderecoId: number;
  codigo: string;
  zona: string;
  tipoZona: string;
  score: number;
}

export interface SuggestPutawayResult {
  sugestoes: PutawaySuggestion[];
  aviso?: string;
}

export interface ExecutePutawayPayload {
  loteId: number;
  enderecoDestinoId: number;
  quantidade: number;
}

export interface ExecutePutawayResponse {
  message: string;
  data: unknown;
}

interface PendingPutawayResponse {
  data?: PendingPutawayBatch[];
}

interface SuggestPutawayApiResponse {
  message?: string;
  data?: {
    sugestoes?: PutawaySuggestion[];
    aviso?: string;
  };
}

export async function fetchPendingPutawayBatches(): Promise<
  PendingPutawayBatch[]
> {
  const response = (await apiFetch(
    '/batches/pending-putaway',
  )) as PendingPutawayResponse;
  return Array.isArray(response?.data) ? response.data : [];
}

export async function suggestPutaway(
  produtoId: number,
  quantidade: number,
): Promise<SuggestPutawayResult> {
  const response = (await apiFetch(
    `/addresses/suggest-putaway?produtoId=${produtoId}&quantidade=${quantidade}`,
  )) as SuggestPutawayApiResponse;

  return {
    sugestoes: Array.isArray(response?.data?.sugestoes)
      ? response.data.sugestoes
      : [],
    aviso: response?.data?.aviso ?? '',
  };
}

export async function executePutaway(
  payload: ExecutePutawayPayload,
): Promise<ExecutePutawayResponse> {
  return (await apiFetch('/addresses/putaway', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as ExecutePutawayResponse;
}
