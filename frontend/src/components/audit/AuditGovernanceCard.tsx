'use client';

import * as React from 'react';
import { Download, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import { exportAuditCsv, purgeAuditLogs } from '@/services/audit.service';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function AuditGovernanceCard() {
  const confirmId = React.useId();

  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState('');
  const [exportSuccess, setExportSuccess] = React.useState('');

  const [dataLimite, setDataLimite] = React.useState('');
  const [confirmPurge, setConfirmPurge] = React.useState(false);
  const [purging, setPurging] = React.useState(false);
  const [purgeError, setPurgeError] = React.useState('');
  const [purgeResult, setPurgeResult] = React.useState<{
    message: string;
    movimentacoesRemovidas: number;
    logsCustoRemovidos: number;
  } | null>(null);

  const handleExportCsv = async () => {
    setExporting(true);
    setExportError('');
    setExportSuccess('');

    try {
      const { blob, filename } = await exportAuditCsv();

      if (
        typeof window !== 'undefined' &&
        typeof URL.createObjectURL === 'function'
      ) {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(objectUrl);
      }

      const msg = `Arquivo ${filename} exportado com sucesso (LGPD).`;
      setExportSuccess(msg);
      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao exportar CSV de auditoria.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setExportError(msg);
      }
    } finally {
      setExporting(false);
    }
  };

  const handlePurge = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPurgeError('');
    setPurgeResult(null);

    if (!dataLimite) {
      setPurgeError('Informe a Data Limite para o expurgo.');
      return;
    }

    if (!confirmPurge) {
      setPurgeError(
        'Marque a caixa de confirmação obrigatória antes de expurgar logs.',
      );
      return;
    }

    setPurging(true);
    try {
      const response = await purgeAuditLogs(dataLimite);
      const movs = response.data?.movimentacoesRemovidas ?? 0;
      const logs = response.data?.logsCustoRemovidos ?? 0;
      const msg =
        response.message || 'Limpeza de logs de auditoria realizada com sucesso.';

      setPurgeResult({
        message: msg,
        movimentacoesRemovidas: movs,
        logsCustoRemovidos: logs,
      });
      setConfirmPurge(false);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao expurgar logs de auditoria.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setPurgeError(msg);
      }
    } finally {
      setPurging(false);
    }
  };

  return (
    <Card
      title="Governança, Exportação LGPD & Expurgo"
      subtitle="Ações administrativas de conformidade (exclusivo ADMIN)"
      action={<Badge variant="warning">ADMIN</Badge>}
    >
      <div className="space-y-6">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-ink">
            Exportação de Logs (LGPD)
          </h3>
          <p className="text-xs text-ink-muted">
            Gera o arquivo <code>audit-log.csv</code> com pseudonimização
            SHA-256 para auditorias externas.
          </p>

          {exportError && (
            <StateMessage
              variant="error"
              title="Erro na exportação"
              message={exportError}
            />
          )}

          {exportSuccess && (
            <StateMessage
              variant="success"
              title="Exportação concluída"
              message={exportSuccess}
            />
          )}

          <Button
            type="button"
            variant="secondary"
            loading={exporting}
            onClick={() => void handleExportCsv()}
            icon={<Download className="h-4 w-4" />}
            className="w-full"
          >
            {exporting ? 'Exportando CSV...' : 'Exportar CSV (LGPD)'}
          </Button>
        </div>

        <div className="border-t border-border pt-5 space-y-3">
          <h3 className="text-sm font-semibold text-ink">
            Expurgo de Logs de Auditoria
          </h3>
          <p className="text-xs text-ink-muted">
            Regra <strong>RN-REL-003</strong>: retenção mínima obrigatória de 5
            anos. O servidor bloqueia datas dentro do período legal de guarda.
          </p>

          {purgeError && (
            <StateMessage
              variant="error"
              title="Expurgo bloqueado"
              message={purgeError}
            />
          )}

          {purgeResult && (
            <StateMessage
              variant="success"
              title="Expurgo concluído"
              message={`${purgeResult.message} Movimentações removidas: ${purgeResult.movimentacoesRemovidas} | Logs de custo removidos: ${purgeResult.logsCustoRemovidos}.`}
            />
          )}

          <form onSubmit={(e) => void handlePurge(e)} className="space-y-3">
            <Input
              label="Data Limite"
              name="purgeDataLimite"
              type="date"
              required
              value={dataLimite}
              onChange={(e) => setDataLimite(e.target.value)}
            />

            <label
              htmlFor={confirmId}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-[#CBD5E1] bg-page px-3 py-2 text-xs font-medium text-ink hover:bg-subtle"
            >
              <input
                id={confirmId}
                type="checkbox"
                checked={confirmPurge}
                onChange={(e) => setConfirmPurge(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              />
              <span>
                Confirmo o expurgo irreversível de logs anteriores à data limite
                (RN-REL-003).
              </span>
            </label>

            <Button
              type="submit"
              variant="danger"
              loading={purging}
              disabled={!confirmPurge || purging}
              icon={<Trash2 className="h-4 w-4" />}
              className="w-full"
            >
              {purging ? 'Expurgando logs...' : 'Expurgar Logs'}
            </Button>
          </form>
        </div>
      </div>
    </Card>
  );
}
