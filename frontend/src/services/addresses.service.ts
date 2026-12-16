import { apiFetch } from '@/lib/api';

export interface CapacityAlert {
  id: number;
  codigo: string;
  zona: string;
  tipoZona?: string;
  capacidade: number;
  ocupado: number;
  percentualOcupacao: number;
}

export interface RegisterAddressPayload {
  codigo: string;
  zona: string;
  capacidade: number;
}

export interface AddressRecord {
  id: number;
  codigo: string;
  zona: string;
  capacidade: number;
  ocupado?: number;
  ativo?: boolean;
}

export interface AddressPutawaySuggestion {
  enderecoId: number;
  codigo: string;
  zona: string;
  tipoZona: string;
  score: number;
}

export interface SuggestPutawayResult {
  sugestoes: AddressPutawaySuggestion[];
  aviso?: string;
}

interface CapacityAlertsResponse {
  data?: CapacityAlert[];
}

interface AddressMutationResponse {
  message: string;
  data: AddressRecord;
}

interface SuggestPutawayApiResponse {
  data?: {
    sugestoes?: AddressPutawaySuggestion[];
    aviso?: string;
  };
}

export async function getCapacityAlerts(
  threshold = 0.9,
): Promise<CapacityAlert[]> {
  const response = (await apiFetch(
    `/addresses/alerts/capacity?threshold=${encodeURIComponent(String(threshold))}`,
  )) as CapacityAlertsResponse;
  return Array.isArray(response?.data) ? response.data : [];
}

export async function registerAddress(
  dto: RegisterAddressPayload,
): Promise<AddressMutationResponse> {
  const payload: RegisterAddressPayload = {
    codigo: dto.codigo,
    zona: dto.zona,
    capacidade: dto.capacidade,
  };
  return (await apiFetch('/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  })) as AddressMutationResponse;
}

export async function disableAddress(
  id: number,
): Promise<AddressMutationResponse> {
  return (await apiFetch(`/addresses/${id}/disable`, {
    method: 'PATCH',
  })) as AddressMutationResponse;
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
