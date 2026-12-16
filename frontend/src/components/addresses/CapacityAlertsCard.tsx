'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import type { CapacityAlert } from '@/services/addresses.service';

export type CapacityThreshold = 0.7 | 0.8 | 0.9 | 1;

export interface CapacityAlertsCardProps {
  alerts: CapacityAlert[];
  threshold: CapacityThreshold;
  loading: boolean;
  error: string | null;
  disablingId: number | null;
  actionError: string;
  actionSuccess: string;
  onThresholdChange: (threshold: CapacityThreshold) => void;
  onRefresh: () => void | Promise<void>;
  onDisableAddress: (id: number) => void | Promise<void>;
}

const THRESHOLD_OPTIONS: Array<{ value: CapacityThreshold; label: string }> = [
  { value: 0.7, label: '70%' },
  { value: 0.8, label: '80%' },
  { value: 0.9, label: '90%' },
  { value: 1, label: '100%' },
];

function getOccupationBadgeVariant(pct: number): BadgeVariant {
  if (pct <= 80) return 'info';
  if (pct <= 90) return 'warning';
  return 'danger';
}

function getOccupationBarColor(pct: number): string {
  if (pct <= 80) return '#2563EB';
  if (pct <= 90) return '#D97706';
  return '#DC2626';
}

export function CapacityAlertsCard({
  alerts,
  threshold,
  loading,
  error,
  disablingId,
  actionError,
  actionSuccess,
  onThresholdChange,
  onRefresh,
  onDisableAddress,
}: CapacityAlertsCardProps) {
  return (
    <Card
      title="Alertas de Capacidade"
      subtitle="Endereços com ocupação acima do limiar selecionado (GESTOR / ADMIN)"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info" className="tabular-nums">
            {alerts.length}
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => void onRefresh()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            aria-label="Atualizar alertas de capacidade"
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
          aria-label="Filtrar limiar de ocupação"
        >
          {THRESHOLD_OPTIONS.map((option) => {
            const isActive = threshold === option.value;
            return (
              <button
                key={option.label}
                type="button"
                aria-pressed={isActive}
                onClick={() => onThresholdChange(option.value)}
                className={[
                  'min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                  isActive
                    ? 'border-brand bg-brand text-white'
                    : 'border-[#CBD5E1] bg-page text-ink hover:bg-subtle',
                ].join(' ')}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {actionError && (
          <StateMessage
            variant="error"
            title="Desativação bloqueada"
            message={actionError}
          />
        )}

        {actionSuccess && (
          <StateMessage
            variant="success"
            title="Endereço atualizado"
            message={actionSuccess}
          />
        )}

        {loading && alerts.length === 0 ? (
          <StateMessage
            variant="loading"
            message="Carregando alertas de capacidade..."
          />
        ) : error ? (
          <StateMessage
            variant="error"
            title="Erro ao carregar alertas"
            message={error}
            actionLabel="Tentar novamente"
            onAction={() => void onRefresh()}
          />
        ) : alerts.length === 0 ? (
          <StateMessage
            variant="empty"
            title="Capacidade sob controle"
            message="Nenhum endereço acima deste limiar"
          />
        ) : (
          <ul className="divide-y divide-border">
            {alerts.map((addr) => {
              const pct = Math.max(0, Math.min(100, addr.percentualOcupacao));
              return (
                <li
                  key={addr.id}
                  className="py-3 first:pt-0 last:pb-0 space-y-2"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold text-ink">
                        {addr.codigo}
                      </span>
                      <Badge variant="neutral">Zona {addr.zona}</Badge>
                      <Badge
                        variant={getOccupationBadgeVariant(
                          addr.percentualOcupacao,
                        )}
                        className="tabular-nums"
                      >
                        {addr.percentualOcupacao}%
                      </Badge>
                    </div>

                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      loading={disablingId === addr.id}
                      disabled={disablingId !== null}
                      onClick={() => void onDisableAddress(addr.id)}
                      className="w-full sm:w-auto shrink-0"
                    >
                      Desativar
                    </Button>
                  </div>

                  <div className="flex items-center justify-between text-xs text-ink-muted tabular-nums">
                    <span>
                      Ocupação:{' '}
                      <strong className="text-ink">
                        {addr.ocupado} / {addr.capacidade}
                      </strong>
                    </span>
                    <span>ID #{addr.id}</span>
                  </div>

                  <div
                    role="progressbar"
                    aria-label={`Ocupação de ${addr.codigo}`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 w-full overflow-hidden rounded-full bg-subtle"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: getOccupationBarColor(
                          addr.percentualOcupacao,
                        ),
                      }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
