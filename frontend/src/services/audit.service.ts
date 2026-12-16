import { API_URL, apiFetch, removeUser } from '@/lib/api';

export interface AuditFailure {
  registroId: number;
  hashArmazenado: string;
  hashRecalculado: string;
  previousHashArmazenado: string | null;
  previousHashEsperado: string | null;
}

export interface AuditTableResult {
  tabela: string;
  totalRegistros: number;
  integridadeOk: boolean;
  falhas: AuditFailure[];
}

export interface AuditVerifyResponse {
  timestamp: string;
  status: 'INTEGRO' | 'CORROMPIDO' | string;
  resultados: AuditTableResult[];
}

export interface CostHistoryRecord {
  id: number;
  produtoId: number;
  custoAnterior: number;
  custoNovo: number;
  quantidadeAnterior: number;
  quantidadeNova: number;
  motivo?: string | null;
  criadoEm?: string;
  notaFiscalId?: number | null;
}

export interface ExportCsvResult {
  blob: Blob;
  filename: string;
}

export interface PurgeAuditResponse {
  message: string;
  data: {
    movimentacoesRemovidas: number;
    logsCustoRemovidos: number;
  };
}

interface CostHistoryApiResponse {
  data?: CostHistoryRecord[];
}

function extractFilename(contentDisposition: string | null): string {
  if (!contentDisposition) return 'audit-log.csv';
  const match = /filename="?([^";]+)"?/i.exec(contentDisposition);
  return match?.[1]?.trim() || 'audit-log.csv';
}

export async function verifyAuditChain(): Promise<AuditVerifyResponse> {
  return (await apiFetch('/audit/verify')) as AuditVerifyResponse;
}

export async function getProductCostHistory(
  produtoId: number,
): Promise<CostHistoryRecord[]> {
  const response = (await apiFetch(
    `/costs/product/${produtoId}`,
  )) as CostHistoryApiResponse;
  return Array.isArray(response?.data) ? response.data : [];
}

export async function exportAuditCsv(): Promise<ExportCsvResult> {
  const response = await fetch(`${API_URL}/audit/export`, {
    method: 'GET',
    credentials: 'include',
  });

  if (response.status === 401) {
    removeUser();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('api-error', {
          detail: {
            status: 401,
            message: 'Sua sessão expirou, faça login novamente',
          },
        }),
      );
    }
    throw new Error('Sessão expirada');
  }

  if (response.status === 429) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('api-error', {
          detail: {
            status: 429,
            message: 'Muitas requisições. Aguarde um instante.',
          },
        }),
      );
    }
    throw new Error('Rate limit atingido');
  }

  if (response.status === 403) {
    const errorData = await response.json().catch(() => null);
    throw new Error(
      errorData?.message || 'Apenas ADMIN pode exportar logs de auditoria.',
    );
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.message || `Erro HTTP ${response.status}`);
  }

  const blob = await response.blob();
  const filename = extractFilename(response.headers.get('Content-Disposition'));
  return { blob, filename };
}

export async function purgeAuditLogs(
  dataLimite: string,
): Promise<PurgeAuditResponse> {
  return (await apiFetch(
    `/audit/purge?dataLimite=${encodeURIComponent(dataLimite)}`,
    { method: 'DELETE' },
  )) as PurgeAuditResponse;
}
