'use client';

import * as React from 'react';
import {
  formatKg,
  type RecentEntryMovement,
} from '@/services/entradas.service';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface RecentEntriesCardProps {
  entries: RecentEntryMovement[];
  loading: boolean;
  error: string;
  onRetry: () => void;
}

function formatDateTimeBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RecentEntriesCard({
  entries,
  loading,
  error,
  onRetry,
}: RecentEntriesCardProps) {
  return (
    <Card
      title="Últimas Entradas"
      subtitle="Movimentações recentes de recebimento"
      action={<Badge variant="success">{entries.length}</Badge>}
    >
      {loading ? (
        <StateMessage
          variant="loading"
          message="Carregando últimas entradas..."
        />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Erro ao carregar últimas entradas"
          message={error}
          actionLabel="Tentar novamente"
          onAction={onRetry}
        />
      ) : entries.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Nenhuma entrada recente"
          message="Os recebimentos lançados aparecerão aqui."
        />
      ) : (
        <ul className="divide-y divide-border">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {entry.lote?.produto?.descricao ?? 'Produto'}
                </p>
                <p className="truncate text-xs text-ink-muted">
                  {entry.lote?.numeroLote
                    ? `Lote ${entry.lote.numeroLote}`
                    : 'Recebimento'}{' '}
                  · {formatDateTimeBr(entry.criadoEm)}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-success tabular-nums">
                +{formatKg(entry.quantidade)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
