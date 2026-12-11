'use client';

import * as React from 'react';
import { History } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import type { MovementRecord } from '@/services/movements.service';

export interface BatchMovementsHistoryCardProps {
  queryLoteId: string;
  consultedLoteId: number | null;
  movements: MovementRecord[];
  loading: boolean;
  error: string | null;
  onQueryChange: (value: string) => void;
  onConsult: (loteId: number) => void | Promise<void>;
  onRetry: () => void | Promise<void>;
}

function getMovementBadgeVariant(tipo: string): BadgeVariant {
  switch (tipo) {
    case 'ENTRADA':
      return 'success';
    case 'SAIDA':
      return 'danger';
    case 'EXPEDICAO':
      return 'info';
    case 'AJUSTE':
      return 'warning';
    case 'INVENTARIO':
    default:
      return 'neutral';
  }
}

function formatDateTime(dateStr?: string): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('pt-BR');
}

export function BatchMovementsHistoryCard({
  queryLoteId,
  consultedLoteId,
  movements,
  loading,
  error,
  onQueryChange,
  onConsult,
  onRetry,
}: BatchMovementsHistoryCardProps) {
  const [validationError, setValidationError] = React.useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError('');

    const parsed = Number.parseInt(queryLoteId, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
      setValidationError('Informe um ID do lote válido (>= 1).');
      return;
    }

    await onConsult(parsed);
  };

  return (
    <Card
      title="Histórico por Lote"
      subtitle="Rastreabilidade de movimentações (GESTOR / ADMIN)"
      action={<Badge variant="info">GESTOR / ADMIN</Badge>}
    >
      <div className="space-y-4">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <Input
              label="ID do Lote para histórico"
              name="historyLoteId"
              type="number"
              min={1}
              value={queryLoteId}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Ex: 10"
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            loading={loading}
            icon={<History className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Consultar
          </Button>
        </form>

        {validationError && (
          <StateMessage variant="error" message={validationError} />
        )}

        {loading ? (
          <StateMessage variant="loading" message="Carregando histórico..." />
        ) : error ? (
          <StateMessage
            variant="error"
            title="Erro ao consultar histórico"
            message={error}
            actionLabel="Tentar novamente"
            onAction={() => void onRetry()}
          />
        ) : consultedLoteId === null ? (
          <StateMessage
            variant="empty"
            title="Nenhuma consulta realizada"
            message="Informe o ID de um lote acima e clique em Consultar."
          />
        ) : movements.length === 0 ? (
          <StateMessage
            variant="empty"
            title="Sem registros"
            message="Nenhuma movimentação para este lote"
          />
        ) : (
          <ul className="divide-y divide-border">
            {movements.map((mov) => {
              const timestamp = formatDateTime(mov.dataHora ?? mov.createdAt);
              const hasRoute =
                mov.enderecoOrigemId != null || mov.enderecoDestinoId != null;

              return (
                <li key={mov.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={getMovementBadgeVariant(mov.tipo)}>
                      {mov.tipo}
                    </Badge>
                    <span className="text-sm font-semibold text-ink tabular-nums">
                      Qtd: {mov.quantidade}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted tabular-nums">
                    {timestamp && <span>{timestamp}</span>}
                    {hasRoute && (
                      <span>
                        Origem:{' '}
                        {mov.enderecoOrigemId != null
                          ? `#${mov.enderecoOrigemId}`
                          : '—'}{' '}
                        → Destino:{' '}
                        {mov.enderecoDestinoId != null
                          ? `#${mov.enderecoDestinoId}`
                          : '—'}
                      </span>
                    )}
                  </div>

                  {mov.motivo && (
                    <p className="text-xs text-ink-muted">{mov.motivo}</p>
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
