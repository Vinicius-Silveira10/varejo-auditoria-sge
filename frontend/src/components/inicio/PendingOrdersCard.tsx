'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  formatKg,
  type HomeBlockState,
  type HomePendingOrder,
} from '@/services/inicio.service';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface PendingOrdersCardProps {
  state: HomeBlockState<HomePendingOrder> | null;
  loading: boolean;
  onRetry: () => void;
}

export function PendingOrdersCard({
  state,
  loading,
  onRetry,
}: PendingOrdersCardProps) {
  return (
    <Card
      title="Pedidos a Enviar"
      subtitle="Saídas pendentes aguardando despacho"
      action={
        <Link
          href="/saidas"
          className="text-xs font-medium text-brand hover:underline"
        >
          Ir para Saídas
        </Link>
      }
    >
      {loading && !state ? (
        <StateMessage
          variant="loading"
          message="Carregando pedidos a enviar..."
        />
      ) : !state || state.status === 'error' ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar os pedidos a enviar"
          message={state?.error ?? 'Erro ao consultar pedidos.'}
          actionLabel="Tentar novamente"
          onAction={onRetry}
        />
      ) : state.data.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Nenhum pedido aguardando envio"
          message="Todos os pedidos pendentes já foram despachados."
        />
      ) : (
        <ul className="divide-y divide-border">
          {state.data.map((order) => {
            const totalKg = order.itens.reduce(
              (acc, item) => acc + item.quantidadeSolicitada,
              0,
            );
            return (
              <li
                key={order.id}
                className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-ink">
                      {order.codigoPedido}
                    </p>
                    <Badge variant="warning">A enviar</Badge>
                  </div>
                  <p className="truncate text-xs text-ink-muted">
                    {order.cliente?.nome ?? 'Sem cliente'}
                    {order.destino ? ` · ${order.destino}` : ''} ·{' '}
                    {order.itens.length}{' '}
                    {order.itens.length === 1 ? 'item' : 'itens'}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                  {formatKg(totalKg)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
