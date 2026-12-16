'use client';

import * as React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  verifyAuditChain,
  type AuditVerifyResponse,
} from '@/services/audit.service';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('pt-BR');
}

export function AuditChainCard() {
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [result, setResult] = React.useState<AuditVerifyResponse | null>(null);

  const handleVerify = async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const response = await verifyAuditChain();
      setResult(response);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao verificar integridade da cadeia de auditoria.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const isIntact = result?.status === 'INTEGRO';

  return (
    <Card
      title="Verificação de Integridade da Cadeia"
      subtitle="Auditoria criptográfica SHA-256 (Movimentacao e LogCusto) sob demanda"
    >
      <div className="space-y-4">
        <Button
          type="button"
          variant="primary"
          loading={loading}
          onClick={() => void handleVerify()}
          icon={<ShieldCheck className="h-4 w-4" />}
          className="w-full"
        >
          {loading ? 'Verificando cadeia...' : 'Verificar Integridade'}
        </Button>

        {loading ? (
          <StateMessage
            variant="loading"
            message="Verificando hashes da cadeia de auditoria..."
          />
        ) : errorMsg ? (
          <StateMessage
            variant="error"
            title="Falha na verificação"
            message={errorMsg}
            actionLabel="Tentar novamente"
            onAction={() => void handleVerify()}
          />
        ) : !result ? (
          <StateMessage
            variant="empty"
            title="Verificação sob demanda"
            message="Clique em Verificar Integridade para validar a cadeia de hashes SHA-256."
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-subtle p-3.5">
              <div className="flex items-center gap-2">
                <Badge variant={isIntact ? 'success' : 'danger'}>
                  {result.status}
                </Badge>
                <span className="text-xs text-ink-muted tabular-nums">
                  Verificado em: {formatTimestamp(result.timestamp)}
                </span>
              </div>
            </div>

            <ul className="divide-y divide-border rounded-xl border border-border px-3">
              {result.resultados.map((tableRes) => (
                <li key={tableRes.tabela} className="py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {tableRes.tabela}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-ink-muted tabular-nums">
                        Registros:{' '}
                        <strong className="text-ink">
                          {tableRes.totalRegistros}
                        </strong>
                      </span>
                      <Badge
                        variant={tableRes.integridadeOk ? 'success' : 'danger'}
                      >
                        {tableRes.integridadeOk ? 'OK' : 'FALHA'}
                      </Badge>
                    </div>
                  </div>

                  {!tableRes.integridadeOk && tableRes.falhas.length > 0 && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-[#FEF2F2] p-3 text-xs text-[#B91C1C] space-y-1"
                    >
                      <p className="font-semibold">
                        Falhas detectadas ({tableRes.falhas.length}):
                      </p>
                      <ul className="list-disc pl-4 space-y-1 tabular-nums">
                        {tableRes.falhas.map((fail) => (
                          <li key={`${tableRes.tabela}-${fail.registroId}`}>
                            Registro #{fail.registroId}: hash divergente
                            (armazenado:{' '}
                            <code>{fail.hashArmazenado.slice(0, 12)}</code>,
                            recalculado:{' '}
                            <code>{fail.hashRecalculado.slice(0, 12)}</code>)
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
