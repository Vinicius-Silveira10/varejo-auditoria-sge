'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import {
  formatKg,
  getClientShipments,
  type ClientItem,
  type ClientShipmentMovement,
} from '@/services/cadastros.service';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface ClientShipmentsPanelProps {
  client: ClientItem;
  onClose: () => void;
}

function formatDateBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function ClientShipmentsPanel({
  client,
  onClose,
}: ClientShipmentsPanelProps) {
  const [shipments, setShipments] = React.useState<ClientShipmentMovement[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  const loadShipments = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getClientShipments(client.id);
      setShipments(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar lotes enviados para este cliente.',
      );
    } finally {
      setLoading(false);
    }
  }, [client.id]);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      setShipments([]);
      setError('');
      setLoading(true);
      try {
        const data = await getClientShipments(client.id);
        if (active) setShipments(data);
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar lotes enviados para este cliente.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [client.id]);

  return (
    <Card
      title={`Lotes enviados — ${client.nome}`}
      subtitle="Rastreabilidade de pigmentos e lotes expedidos para este cliente"
      action={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          aria-label="Fechar histórico de lotes enviados"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          Fechar
        </Button>
      }
    >
      {loading ? (
        <StateMessage
          variant="loading"
          message="Carregando lotes enviados..."
        />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Erro ao consultar lotes enviados"
          message={error}
          actionLabel="Tentar novamente"
          onAction={() => void loadShipments()}
        />
      ) : shipments.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Nenhum lote enviado para este cliente"
          message="As saídas expedidas para este cliente aparecerão automaticamente aqui."
        />
      ) : (
        <ul className="divide-y divide-border">
          {shipments.map((mov) => (
            <li
              key={mov.id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-ink">
                    {mov.lote?.produto?.descricao ?? 'Produto'}
                  </p>
                  {mov.lote?.numeroLote && (
                    <Badge variant="info">Lote {mov.lote.numeroLote}</Badge>
                  )}
                </div>
                <p className="text-xs text-ink-muted">
                  {formatDateBr(mov.criadoEm)}
                  {mov.pedido?.codigoPedido
                    ? ` · Pedido ${mov.pedido.codigoPedido}`
                    : ''}
                  {mov.pedido?.destino ? ` · ${mov.pedido.destino}` : ''}
                </p>
              </div>

              <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                {formatKg(mov.quantidade)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
