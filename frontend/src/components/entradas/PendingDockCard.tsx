'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import {
  allocateBatchToAddress,
  formatKg,
  type AddressCatalogItem,
  type PendingPutawayBatch,
} from '@/services/entradas.service';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface PendingDockCardProps {
  batches: PendingPutawayBatch[];
  addresses: AddressCatalogItem[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onAllocated: () => Promise<void> | void;
}

export function PendingDockCard({
  batches,
  addresses,
  loading,
  error,
  onRefresh,
  onAllocated,
}: PendingDockCardProps) {
  const [activeLoteId, setActiveLoteId] = React.useState<number | null>(null);
  const [selectedAddressId, setSelectedAddressId] = React.useState<string>('');
  const [allocating, setAllocating] = React.useState(false);
  const [allocError, setAllocError] = React.useState('');

  const handleOpenAllocate = (loteId: number) => {
    setActiveLoteId(loteId);
    setSelectedAddressId('');
    setAllocError('');
  };

  const handleConfirmAllocate = async (batch: PendingPutawayBatch) => {
    setAllocError('');
    const enderecoDestinoId = parseInt(selectedAddressId, 10);
    if (Number.isNaN(enderecoDestinoId) || enderecoDestinoId <= 0) {
      setAllocError('Selecione um endereço de destino.');
      return;
    }

    setAllocating(true);
    try {
      await allocateBatchToAddress({
        loteId: batch.loteId,
        enderecoDestinoId,
        quantidade: batch.quantidadePendente,
      });
      setActiveLoteId(null);
      setSelectedAddressId('');
      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: `Lote ${batch.numeroLote} alocado com sucesso!`,
          },
        }),
      );
      await onAllocated();
    } catch (err: unknown) {
      setAllocError(
        err instanceof Error ? err.message : 'Erro ao alocar lote no endereço.',
      );
    } finally {
      setAllocating(false);
    }
  };

  return (
    <Card
      title="Lotes em Doca"
      subtitle="Lotes aguardando definição de endereço físico"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info">{batches.length}</Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            loading={loading}
            aria-label="Atualizar lotes em doca"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      }
    >
      {allocError && (
        <div className="mb-3">
          <StateMessage variant="error" message={allocError} />
        </div>
      )}

      {loading ? (
        <StateMessage variant="loading" message="Carregando lotes em doca..." />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Erro ao carregar lotes em doca"
          message={error}
          actionLabel="Tentar novamente"
          onAction={onRefresh}
        />
      ) : batches.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Nenhum lote aguardando endereço"
          message="Todos os lotes recebidos já foram alocados."
        />
      ) : (
        <ul className="divide-y divide-border">
          {batches.map((batch) => {
            const isAllocatingThis = activeLoteId === batch.loteId;
            return (
              <li key={batch.loteId} className="space-y-2.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {batch.produtoDescricao}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Lote <span className="font-medium">{batch.numeroLote}</span>{' '}
                      · {batch.produtoSku}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-semibold text-ink tabular-nums">
                      {formatKg(batch.quantidadePendente)}
                    </span>
                    {!isAllocatingThis && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenAllocate(batch.loteId)}
                      >
                        Alocar
                      </Button>
                    )}
                  </div>
                </div>

                {isAllocatingThis && (
                  <div className="space-y-2 rounded-xl border border-border bg-subtle p-2.5">
                    <label
                      htmlFor={`dock-address-${batch.loteId}`}
                      className="block text-xs font-medium text-ink"
                    >
                      Escolher endereço
                    </label>
                    <select
                      id={`dock-address-${batch.loteId}`}
                      value={selectedAddressId}
                      onChange={(e) => setSelectedAddressId(e.target.value)}
                      className="min-h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <option value="">Selecione um endereço</option>
                      {addresses.map((addr) => (
                        <option key={addr.id} value={String(addr.id)}>
                          {addr.codigo} · {addr.zona} (disponível:{' '}
                          {formatKg(addr.disponivel)})
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={allocating}
                        onClick={() => void handleConfirmAllocate(batch)}
                      >
                        Confirmar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setActiveLoteId(null);
                          setAllocError('');
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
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
