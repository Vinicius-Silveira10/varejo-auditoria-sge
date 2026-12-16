'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import type { ExpiryAlert } from '@/services/products.service';

export type ExpiryWindowDays = 7 | 15 | 30 | 60;

export interface ExpiryAlertsCardProps {
  alerts: ExpiryAlert[];
  days: ExpiryWindowDays;
  loading: boolean;
  error: string | null;
  onDaysChange: (days: ExpiryWindowDays) => void;
  onRefresh: () => void | Promise<void>;
}

const WINDOW_OPTIONS: ExpiryWindowDays[] = [7, 15, 30, 60];

function getFefoBadge(diasParaVencer: number): {
  variant: BadgeVariant;
  label: string;
} {
  if (diasParaVencer <= 0) {
    return { variant: 'danger', label: 'Vencido' };
  }
  if (diasParaVencer <= 7) {
    return { variant: 'danger', label: `${diasParaVencer}d (Crítico)` };
  }
  if (diasParaVencer <= 15) {
    return { variant: 'warning', label: `${diasParaVencer}d (Atenção)` };
  }
  return { variant: 'info', label: `${diasParaVencer}d` };
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'Sem validade';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'Sem validade';
  return parsed.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

export function ExpiryAlertsCard({
  alerts,
  days,
  loading,
  error,
  onDaysChange,
  onRefresh,
}: ExpiryAlertsCardProps) {
  const sortedAlerts = React.useMemo(
    () => [...alerts].sort((a, b) => a.diasParaVencer - b.diasParaVencer),
    [alerts],
  );

  return (
    <Card
      title="Alertas de Vencimento (FEFO)"
      subtitle="Lotes ordenados por menor prazo de validade (RN-EXP-001)"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info" className="tabular-nums">
            {sortedAlerts.length}
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => void onRefresh()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            aria-label="Atualizar alertas de vencimento"
          >
            Atualizar
          </Button>
        </div>
      }
    >
      <div
        className="mb-4 flex flex-wrap gap-2"
        role="group"
        aria-label="Janela de vencimento em dias"
      >
        {WINDOW_OPTIONS.map((option) => {
          const isActive = days === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={isActive}
              onClick={() => onDaysChange(option)}
              className={[
                'min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                isActive
                  ? 'border-brand bg-brand text-white'
                  : 'border-[#CBD5E1] bg-page text-ink hover:bg-subtle',
              ].join(' ')}
            >
              {option}d
            </button>
          );
        })}
      </div>

      {loading && sortedAlerts.length === 0 ? (
        <StateMessage
          variant="loading"
          message="Carregando alertas de vencimento..."
        />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Erro ao carregar alertas"
          message={error}
          actionLabel="Tentar novamente"
          onAction={() => void onRefresh()}
        />
      ) : sortedAlerts.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Sem alertas críticos"
          message="Nenhum lote próximo do vencimento nesta janela"
        />
      ) : (
        <ul className="divide-y divide-border">
          {sortedAlerts.map((alert) => {
            const fefo = getFefoBadge(alert.diasParaVencer);
            return (
              <li
                key={alert.loteId}
                className="py-3 first:pt-0 last:pb-0 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {alert.numeroLote}
                    </span>
                    {alert.sku && <Badge variant="neutral">{alert.sku}</Badge>}
                  </div>
                  <p className="truncate text-xs text-ink-muted">
                    {alert.descricao || `Lote #${alert.loteId}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted tabular-nums">
                    <span>
                      Qtd: <strong className="text-ink">{alert.quantidade}</strong>
                    </span>
                    <span>Validade: {formatDate(alert.validade)}</span>
                  </div>
                </div>

                <Badge variant={fefo.variant} className="w-fit shrink-0 tabular-nums">
                  {fefo.label}
                </Badge>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
