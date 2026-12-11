'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import type { Order, OrderStatus } from '@/services/picking.service';

export interface OrdersQueueProps {
  orders: Order[];
  activeStatus: OrderStatus;
  selectedOrderId: number | null;
  loading: boolean;
  error: string | null;
  onStatusChange: (status: OrderStatus) => void;
  onRefresh: () => void | Promise<void>;
  onSelectOrder: (order: Order) => void;
}

const ORDER_STATUSES: OrderStatus[] = [
  'PENDENTE',
  'SEPARACAO',
  'CONFERIDO',
  'EXPEDIDO',
];

function getStatusBadgeVariant(status: string): BadgeVariant {
  switch (status) {
    case 'PENDENTE':
      return 'warning';
    case 'SEPARACAO':
    case 'CONFERIDO':
      return 'info';
    case 'EXPEDIDO':
      return 'success';
    default:
      return 'neutral';
  }
}

function getActionLabel(status: string): string {
  switch (status) {
    case 'PENDENTE':
      return 'Iniciar Separação';
    case 'SEPARACAO':
      return 'Conferir';
    case 'CONFERIDO':
      return 'Expedir';
    default:
      return 'Visualizar';
  }
}

export function OrdersQueue({
  orders,
  activeStatus,
  selectedOrderId,
  loading,
  error,
  onStatusChange,
  onRefresh,
  onSelectOrder,
}: OrdersQueueProps) {
  return (
    <Card
      title="Fila de Pedidos"
      subtitle="Filtre por status para iniciar ou retomar a expedição"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info" className="tabular-nums">
            {orders.length}
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => void onRefresh()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            aria-label="Atualizar fila de pedidos"
          >
            Atualizar
          </Button>
        </div>
      }
    >
      <div
        className="mb-4 flex flex-wrap gap-2"
        role="group"
        aria-label="Filtrar pedidos por status"
      >
        {ORDER_STATUSES.map((status) => {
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

      {loading && orders.length === 0 ? (
        <StateMessage variant="loading" message="Carregando pedidos..." />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Erro ao carregar pedidos"
          message={error}
          actionLabel="Tentar novamente"
          onAction={() => void onRefresh()}
        />
      ) : orders.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Sem pedidos neste status"
          message="Nenhum pedido encontrado neste status"
        />
      ) : (
        <ul className="divide-y divide-border">
          {orders.map((order) => {
            const isSelected = order.id === selectedOrderId;
            const itemCount = Array.isArray(order.itens)
              ? order.itens.length
              : 0;

            return (
              <li
                key={order.id}
                className={[
                  'py-3 first:pt-2 last:pb-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between transition-colors',
                  isSelected
                    ? 'rounded-lg border border-brand bg-brand-soft px-3'
                    : 'px-1',
                ].join(' ')}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {order.codigoPedido
                        ? `${order.codigoPedido} (#${order.id})`
                        : `Pedido #${order.id}`}
                    </span>
                    <Badge variant={getStatusBadgeVariant(order.status)}>
                      {order.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-muted tabular-nums">
                    Itens no pedido: <strong className="text-ink">{itemCount}</strong>
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={isSelected ? 'primary' : 'secondary'}
                  onClick={() => onSelectOrder(order)}
                  className="w-full sm:w-auto shrink-0"
                >
                  {getActionLabel(order.status)}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
