'use client';

import * as React from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  findBatchByNumber,
  requestAdjustment,
  type ApprovalLevel,
  type BatchLookup,
} from '@/services/adjustments.service';

export interface RequestAdjustmentCardProps {
  onAdjustmentRequested?: () => void | Promise<void>;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function formatApprovalLevel(level: ApprovalLevel): {
  label: string;
  variant: 'info' | 'warning';
} {
  if (level === 'GESTOR_CONTROLADORIA') {
    return { label: 'ADMIN / Controladoria', variant: 'warning' };
  }
  return { label: 'GESTOR', variant: 'info' };
}

export function RequestAdjustmentCard({
  onAdjustmentRequested,
}: RequestAdjustmentCardProps) {
  const motivoId = React.useId();

  const [batchQuery, setBatchQuery] = React.useState('');
  const [lookingUp, setLookingUp] = React.useState(false);
  const [lookupError, setLookupError] = React.useState('');
  const [foundBatch, setFoundBatch] = React.useState<BatchLookup | null>(null);

  const [loteId, setLoteId] = React.useState('');
  const [quantidadeDelta, setQuantidadeDelta] = React.useState('');
  const [motivo, setMotivo] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successInfo, setSuccessInfo] = React.useState<{
    message: string;
    level: ApprovalLevel;
  } | null>(null);

  const handleLookupBatch = async () => {
    const trimmed = batchQuery.trim();
    if (!trimmed) {
      setLookupError('Informe o número do lote para buscar.');
      return;
    }

    setLookingUp(true);
    setLookupError('');
    setFoundBatch(null);

    try {
      const batch = await findBatchByNumber(trimmed);
      if (!batch) {
        setLookupError('Lote não encontrado.');
        return;
      }
      setFoundBatch(batch);
      setLoteId(String(batch.id));
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao buscar lote por etiqueta.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setLookupError(msg);
      }
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessInfo(null);

    const parsedLote = Number.parseInt(loteId, 10);
    const parsedDelta = Number.parseFloat(quantidadeDelta.replace(',', '.'));
    const trimmedMotivo = motivo.trim();

    if (Number.isNaN(parsedLote) || parsedLote < 1) {
      setErrorMsg('Informe um ID do Lote válido (>= 1).');
      return;
    }

    if (Number.isNaN(parsedDelta) || parsedDelta === 0) {
      setErrorMsg(
        'Informe uma Quantidade Delta diferente de zero (positiva ou negativa).',
      );
      return;
    }

    if (!trimmedMotivo) {
      setErrorMsg('Informe o motivo do ajuste (RN-AJU-001).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await requestAdjustment({
        loteId: parsedLote,
        quantidadeDelta: parsedDelta,
        motivo: trimmedMotivo,
      });

      const level = response.nivelAprovacaoExigido || 'GESTOR';
      const levelInfo = formatApprovalLevel(level);
      const msg = `Solicitação #${response.ajuste?.id ?? ''} criada. Alçada exigida: ${levelInfo.label}.`;

      setSuccessInfo({ message: msg, level });
      setLoteId('');
      setQuantidadeDelta('');
      setMotivo('');
      setFoundBatch(null);
      setBatchQuery('');

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );

      if (onAdjustmentRequested) {
        await onAdjustmentRequested();
      }
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao solicitar ajuste.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const successBadge = successInfo
    ? formatApprovalLevel(successInfo.level)
    : null;

  return (
    <Card
      title="Solicitar Ajuste de Estoque"
      subtitle="Abertura de solicitação de ajuste positivo ou negativo"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-subtle p-3 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="Buscar lote por etiqueta (opcional)"
                name="adjustmentBatchLookup"
                type="text"
                value={batchQuery}
                onChange={(e) => setBatchQuery(e.target.value)}
                placeholder="Ex: LOTE-ABC-123"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={lookingUp}
              onClick={() => void handleLookupBatch()}
              icon={<Search className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Buscar lote
            </Button>
          </div>

          {lookupError && (
            <StateMessage variant="error" message={lookupError} />
          )}

          {foundBatch && (
            <div className="rounded-lg border border-blue-200 bg-brand-soft px-3 py-2 text-xs text-ink tabular-nums">
              Lote <strong>{foundBatch.numeroLote}</strong> • ID{' '}
              <strong>#{foundBatch.id}</strong> • Saldo atual:{' '}
              <strong>{foundBatch.quantidade}</strong>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-blue-200 bg-brand-soft px-3.5 py-2.5 text-xs text-ink space-y-1">
          <p className="font-medium text-brand">Regras de Alçada e Auditoria</p>
          <p className="text-ink-muted">
            <strong>RN-AJU-004:</strong> ajustes acima de 2% ou R$ 1.000,00
            exigem alçada <strong>ADMIN / Controladoria</strong>.{' '}
            <strong>RN-AJU-005:</strong> ajuste manual não recalcula o Custo
            Médio Ponderado (CMP). <strong>RN-REL-004:</strong> quem solicita
            não pode aprovar.
          </p>
        </div>

        {errorMsg && (
          <StateMessage
            variant="error"
            title="Falha na solicitação"
            message={errorMsg}
          />
        )}

        {successInfo && successBadge && (
          <div className="space-y-2">
            <StateMessage
              variant="success"
              title="Ajuste solicitado"
              message={successInfo.message}
            />
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span>Alçada exigida:</span>
              <Badge variant={successBadge.variant}>{successBadge.label}</Badge>
            </div>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="ID do Lote"
              name="loteId"
              type="number"
              min={1}
              required
              value={loteId}
              onChange={(e) => setLoteId(e.target.value)}
              placeholder="Ex: 10"
            />

            <Input
              label="Quantidade Delta"
              name="quantidadeDelta"
              type="number"
              step="any"
              inputMode="decimal"
              required
              value={quantidadeDelta}
              onChange={(e) => setQuantidadeDelta(e.target.value)}
              placeholder="Ex: -2.5 ou 10"
              hint="Diferente de zero em kg (negativo ou positivo)"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={motivoId}
              className="block text-sm font-medium text-ink"
            >
              Motivo
            </label>
            <textarea
              id={motivoId}
              name="motivo"
              rows={3}
              required
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Descreva a causa do ajuste (avaria, quebra, sobra, etc.)"
              className="w-full rounded-lg border border-[#CBD5E1] bg-page px-3 py-2 text-sm text-ink placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            icon={<SlidersHorizontal className="h-4 w-4" />}
            className="w-full"
          >
            {submitting ? 'Enviando solicitação...' : 'Solicitar Ajuste'}
          </Button>
        </form>
      </div>
    </Card>
  );
}
