'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  formatKg,
  type HomeBlockState,
  type HomeMovementItem,
} from '@/services/inicio.service';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface RecentMovementsCardProps {
  kind: 'entries' | 'exits';
  state: HomeBlockState<HomeMovementItem> | null;
  loading: boolean;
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

export function RecentMovementsCard({
  kind,
  state,
  loading,
  onRetry,
}: RecentMovementsCardProps) {
  const isEntry = kind === 'entries';
  const title = isEntry ? 'Últimas Entradas' : 'Últimas Saídas';
  const subtitle = isEntry
    ? 'Recebimentos recentes em kg'
    : 'Saídas recentes com lote e cliente';
  const href = isEntry ? '/entradas' : '/saidas';
  const linkLabel = isEntry ? 'Ver entradas' : 'Ver saídas';

  return (
    <Card
      title={title}
      subtitle={subtitle}
      action={
        <Link href={href} className="text-xs font-medium text-brand hover:underline">
          {linkLabel}
        </Link>
      }
    >
      {loading && !state ? (
        <StateMessage
          variant="loading"
          message={`Carregando ${title.toLowerCase()}...`}
        />
      ) : !state || state.status === 'error' ? (
        <StateMessage
          variant="error"
          title={`Não foi possível carregar ${title.toLowerCase()}`}
          message={state?.error ?? 'Erro ao consultar movimentações.'}
          actionLabel="Tentar novamente"
          onAction={onRetry}
        />
      ) : state.data.length === 0 ? (
        <StateMessage
          variant="empty"
          title={
            isEntry ? 'Nenhuma entrada recente' : 'Nenhuma saída recente'
          }
          message={
            isEntry
              ? 'Os próximos recebimentos aparecerão aqui.'
              : 'As próximas saídas registradas aparecerão aqui.'
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {state.data.map((mov) => (
            <li
              key={mov.id}
              className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-ink">
                    {mov.lote?.produto?.descricao ?? 'Pigmento'}
                  </p>
                  {mov.lote?.numeroLote && (
                    <Badge variant="info">Lote {mov.lote.numeroLote}</Badge>
                  )}
                </div>
                <p className="truncate text-xs text-ink-muted">
                  {formatDateTimeBr(mov.criadoEm)}
                  {!isEntry && mov.pedido?.cliente?.nome
                    ? ` · ${mov.pedido.cliente.nome}`
                    : ''}
                  {!isEntry && mov.pedido?.codigoPedido
                    ? ` · ${mov.pedido.codigoPedido}`
                    : ''}
                </p>
              </div>
              <span
                className={`shrink-0 text-sm font-semibold tabular-nums ${
                  isEntry ? 'text-success' : 'text-ink'
                }`}
              >
                {isEntry ? '+' : '-'}
                {formatKg(mov.quantidade)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
