'use client';

import * as React from 'react';
import { Check, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import type {
  AdjustmentRecord,
  AdjustmentStatus,
} from '@/services/adjustments.service';

export interface ApprovalsQueueCardProps {
  adjustments: AdjustmentRecord[];
  activeStatus: AdjustmentStatus;
  currentUserId: number | null;
  loading: boolean;
  error: string | null;
  processingId: number | null;
  actionError: string;
  actionSuccess: string;
  onStatusChange: (status: AdjustmentStatus) => void;
  onRefresh: () => void | Promise<void>;
  onDecision: (ajusteId: number, aprovado: boolean) => void | Promise<void>;
}

const STATUS_FILTERS: AdjustmentStatus[] = [
  'PENDENTE',
  'APROVADO',
  'REJEITADO',
];

function getStatusBadgeVariant(status: string): BadgeVariant {
  switch (status) {
    case 'PENDENTE':
      return 'warning';
    case 'APROVADO':
      return 'success';
    case 'REJEITADO':
      return 'danger';
    default:
      return 'neutral';
  }
}

function getApprovalBadge(level?: string): {
  label: string;
  variant: 'info' | 'warning';
} {
  if (level === 'GESTOR_CONTROLADORIA') {
    return { label: 'ADMIN / Controladoria', variant: 'warning' };
  }
  return { label: 'GESTOR', variant: 'info' };
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function ApprovalsQueueCard({
  adjustments,
  activeStatus,
  currentUserId,
  loading,
  error,
  processingId,
  actionError,
  actionSuccess,
  onStatusChange,
  onRefresh,
  onDecision,
}: ApprovalsQueueCardProps) {
  return (
    <Card
      title="Fila de Aprovações"
      subtitle="Avaliação de ajustes conforme alçada (RN-AJU-004) e segregação (RN-REL-004)"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info" className="tabular-nums">
            {adjustments.length}
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => void onRefresh()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            aria-label="Atualizar fila de aprovações"
          >
            Atualizar
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Filtrar ajustes por status"
        >
          {STATUS_FILTERS.map((status) => {
            const isActive = activeStatus === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={isActive}
                onClick={() => onStatusChange(status)}
                className={[
                  'min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                  isActive
                    ? 'border-brand bg-brand text-white'
                    : 'border-[#CBD5E1] bg-page text-ink hover:bg-subtle',
                ].join(' ')}
              >
                {status}
              </button>
            );
          })}
        </div>

        {actionError && (
          <StateMessage
            variant="error"
            title="Ação bloqueada"
            message={actionError}
          />
        )}

        {actionSuccess && (
          <StateMessage
            variant="success"
            title="Decisão registrada"
            message={actionSuccess}
          />
        )}

        {loading && adjustments.length === 0 ? (
          <StateMessage variant="loading" message="Carregando ajustes..." />
        ) : error ? (
          <StateMessage
            variant="error"
            title="Erro ao carregar ajustes"
            message={error}
            actionLabel="Tentar novamente"
            onAction={() => void onRefresh()}
          />
        ) : adjustments.length === 0 ? (
          <StateMessage
            variant="empty"
            title="Sem solicitações"
            message="Nenhum ajuste encontrado neste status"
          />
        ) : (
          <ul className="divide-y divide-border">
            {adjustments.map((item) => {
              const approvalBadge = getApprovalBadge(
                item.nivelAprovacaoExigido,
              );
              const isSelfRequest =
                currentUserId !== null && item.solicitanteId === currentUserId;
              const isPending = item.statusAprovacao === 'PENDENTE';
              const isProcessing = processingId === item.id;

              const productLabel = item.lote?.produto
                ? `${item.lote.produto.descricao} (${item.lote.produto.sku})`
                : `Lote #${item.loteId}`;
              const batchLabel = item.lote?.numeroLote
                ? item.lote.numeroLote
                : `Lote #${item.loteId}`;

              return (
                <li
                  key={item.id}
                  className="py-3.5 first:pt-0 last:pb-0 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">
                          Ajuste #{item.id} — {batchLabel}
                        </span>
                        <Badge
                          variant={getStatusBadgeVariant(item.statusAprovacao)}
                        >
                          {item.statusAprovacao}
                        </Badge>
                        <Badge variant={approvalBadge.variant}>
                          {approvalBadge.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-muted">{productLabel}</p>
                    </div>

                    <div className="text-right text-xs tabular-nums">
                      <p
                        className={[
                          'font-semibold',
                          item.quantidadeDelta < 0
                            ? 'text-[#DC2626]'
                            : 'text-[#16A34A]',
                        ].join(' ')}
                      >
                        Delta:{' '}
                        {item.quantidadeDelta > 0
                          ? `+${item.quantidadeDelta}`
                          : item.quantidadeDelta}
                      </p>
                      <p className="text-ink-muted">
                        Valor: {formatCurrency(item.valorDelta)}
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-ink">{item.motivo}</p>

                  {isPending && (
                    <div className="space-y-2 pt-1">
                      {isSelfRequest && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-[#B45309]">
                          <ShieldAlert
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            RN-REL-004: Segregação de funções — o solicitante
                            não pode aprovar ou rejeitar o próprio ajuste.
                          </span>
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          loading={isProcessing}
                          disabled={isSelfRequest || processingId !== null}
                          onClick={() => void onDecision(item.id, true)}
                          icon={<Check className="h-3.5 w-3.5" />}
                        >
                          Aprovar
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={isProcessing}
                          disabled={isSelfRequest || processingId !== null}
                          onClick={() => void onDecision(item.id, false)}
                          icon={<X className="h-3.5 w-3.5" />}
                        >
                          Rejeitar
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
