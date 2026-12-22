'use client';

import * as React from 'react';
import { RefreshCw, Send } from 'lucide-react';
import {
  cancelExitOrder,
  dispatchExitOrder,
  formatKg,
  type ExitOrder,
  type ExitOrderStatus,
} from '@/services/saidas.service';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface ExitOrdersQueueCardProps {
  activeStatus: ExitOrderStatus;
  orders: ExitOrder[];
  loading: boolean;
  error: string;
  onStatusChange: (status: ExitOrderStatus) => void;
  onRefresh: () => void;
  onOrderMutated: () => Promise<void> | void;
}

function formatDateTimeBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ExitOrdersQueueCard({
  activeStatus,
  orders,
  loading,
  error,
  onStatusChange,
  onRefresh,
  onOrderMutated,
}: ExitOrdersQueueCardProps) {
  const [dispatchingId, setDispatchingId] = React.useState<number | null>(null);
  const [confirmCancelId, setConfirmCancelId] = React.useState<number | null>(
    null,
  );
  const [cancellingId, setCancellingId] = React.useState<number | null>(null);
  const [actionError, setActionError] = React.useState('');
  const [actionSuccess, setActionSuccess] = React.useState('');

  const handleDispatch = async (order: ExitOrder) => {
    setActionError('');
    setActionSuccess('');
    setDispatchingId(order.id);
    try {
      await dispatchExitOrder(order.id);
      setActionSuccess(
        `Pedido "${order.codigoPedido}" marcado como Enviado e baixado do estoque.`,
      );
      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: `Pedido ${order.codigoPedido} enviado com sucesso!`,
          },
        }),
      );
      await onOrderMutated();
    } catch (err: unknown) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Erro ao marcar pedido como enviado.',
      );
    } finally {
      setDispatchingId(null);
    }
  };

  const handleConfirmCancel = async (order: ExitOrder) => {
    setActionError('');
    setActionSuccess('');
    setCancellingId(order.id);
    try {
      await cancelExitOrder(order.id);
      setConfirmCancelId(null);
      setActionSuccess(`Pedido "${order.codigoPedido}" cancelado com sucesso.`);
      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: `Pedido ${order.codigoPedido} cancelado.`,
          },
        }),
      );
      await onOrderMutated();
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao cancelar pedido.',
      );
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <Card
      title="Fila de Saídas"
      subtitle="Despacho direto sem dupla conferência ou cancelamento seguro de pendentes"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info">{orders.length}</Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            loading={loading}
            aria-label="Atualizar fila de saídas"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      }
    >
      {/* Abas A enviar | Enviados */}
      <div
        role="tablist"
        aria-label="Status dos pedidos de saída"
        className="mb-4 inline-flex gap-1 rounded-xl border border-border bg-subtle p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeStatus === 'PENDENTE'}
          onClick={() => {
            setConfirmCancelId(null);
            setActionError('');
            setActionSuccess('');
            onStatusChange('PENDENTE');
          }}
          className={[
            'min-h-11 rounded-lg px-4 py-2 text-sm transition-colors cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
            activeStatus === 'PENDENTE'
              ? 'bg-white font-semibold text-brand shadow-xs'
              : 'text-ink-muted hover:text-ink',
          ].join(' ')}
        >
          A enviar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeStatus === 'EXPEDIDO'}
          onClick={() => {
            setConfirmCancelId(null);
            setActionError('');
            setActionSuccess('');
            onStatusChange('EXPEDIDO');
          }}
          className={[
            'min-h-11 rounded-lg px-4 py-2 text-sm transition-colors cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
            activeStatus === 'EXPEDIDO'
              ? 'bg-white font-semibold text-brand shadow-xs'
              : 'text-ink-muted hover:text-ink',
          ].join(' ')}
        >
          Enviados
        </button>
      </div>

      {actionError && (
        <div className="mb-4">
          <StateMessage variant="error" message={actionError} />
        </div>
      )}
      {actionSuccess && (
        <div className="mb-4">
          <StateMessage variant="success" message={actionSuccess} />
        </div>
      )}

      {loading ? (
        <StateMessage variant="loading" message="Carregando pedidos..." />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar os pedidos"
          message={error}
          actionLabel="Tentar novamente"
          onAction={onRefresh}
        />
      ) : orders.length === 0 ? (
        <StateMessage
          variant="empty"
          title={
            activeStatus === 'PENDENTE'
              ? 'Nenhum pedido aguardando envio'
              : 'Nenhum pedido enviado encontrado'
          }
          message={
            activeStatus === 'PENDENTE'
              ? 'Crie uma nova saída ao lado para preparar o envio.'
              : 'Os pedidos marcados como enviados aparecerão aqui.'
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {orders.map((order) => {
            const isConfirmingCancel = confirmCancelId === order.id;
            return (
              <li key={order.id} className="space-y-3 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {order.codigoPedido}
                      </span>
                      <Badge
                        variant={
                          order.status === 'EXPEDIDO' ? 'success' : 'warning'
                        }
                      >
                        {order.status === 'EXPEDIDO' ? 'Enviado' : 'A enviar'}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-muted">
                      {order.cliente?.nome
                        ? `Cliente: ${order.cliente.nome}`
                        : 'Sem cliente'}
                      {order.destino ? ` · Destino: ${order.destino}` : ''} ·{' '}
                      {formatDateTimeBr(order.criadoEm)}
                    </p>
                  </div>
                </div>

                {/* Lista de pigmentos do pedido */}
                <ul className="space-y-1.5 rounded-xl border border-border bg-subtle px-3 py-2">
                  {order.itens.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-ink">
                          {item.produto?.descricao ?? 'Pigmento'}
                        </span>
                        {item.lote?.numeroLote ? (
                          <Badge variant="info">
                            Lote {item.lote.numeroLote}
                          </Badge>
                        ) : (
                          <Badge variant="info">FEFO</Badge>
                        )}
                      </div>
                      <span className="font-semibold text-ink tabular-nums">
                        {formatKg(item.quantidadeSolicitada)}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.status === 'PENDENTE' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      loading={dispatchingId === order.id}
                      onClick={() => void handleDispatch(order)}
                      className="min-h-11"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Marcar como Enviado
                    </Button>

                    {!isConfirmingCancel ? (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => setConfirmCancelId(order.id)}
                        className="min-h-11"
                      >
                        Cancelar
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5">
                        <span className="text-xs font-medium text-red-900">
                          Confirmar cancelamento deste pedido?
                        </span>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={cancellingId === order.id}
                          onClick={() => void handleConfirmCancel(order)}
                        >
                          Confirmar cancelamento
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setConfirmCancelId(null)}
                        >
                          Voltar
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
