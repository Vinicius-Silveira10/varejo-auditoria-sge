'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import type { PendingPutawayBatch } from '@/services/receiving.service';

export interface PendingPutawayPanelProps {
  batches: PendingPutawayBatch[];
  loading: boolean;
  error: string | null;
  wsConnected: boolean;
  onRefresh: () => void | Promise<void>;
}

function formatDate(dateStr: string | null): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

export function PendingPutawayPanel({
  batches,
  loading,
  error,
  wsConnected,
  onRefresh,
}: PendingPutawayPanelProps) {
  return (
    <Card
      title="Lotes Pendentes de Armazenagem"
      subtitle="Aguardando endereçamento (Putaway)"
      action={
        <div className="flex items-center gap-2">
          <Badge variant={wsConnected ? 'success' : 'neutral'}>
            {wsConnected ? (
              <>
                <Wifi className="h-3 w-3" aria-hidden="true" />
                Ao vivo
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                Offline
              </>
            )}
          </Badge>
          <Badge variant="info" className="tabular-nums">
            {batches.length}
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => void onRefresh()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            aria-label="Atualizar lotes pendentes"
          >
            Atualizar
          </Button>
        </div>
      }
    >
      {loading && batches.length === 0 ? (
        <StateMessage
          variant="loading"
          message="Carregando lotes pendentes..."
        />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Erro ao carregar lotes"
          message={error}
          actionLabel="Tentar novamente"
          onAction={() => void onRefresh()}
        />
      ) : batches.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Fila zerada"
          message="Nenhum lote aguardando armazenagem"
        />
      ) : (
        <ul className="divide-y divide-border">
          {batches.map((batch) => {
            const validadeFormatada = formatDate(batch.validade);
            const productTitle =
              batch.produtoDescricao ||
              batch.produtoSku ||
              `Produto #${batch.produtoId}`;

            return (
              <li
                key={batch.loteId}
                className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {batch.numeroLote}
                    </span>
                    {batch.produtoSku && (
                      <Badge variant="neutral">{batch.produtoSku}</Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-ink-muted">
                    {productTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted tabular-nums">
                    <span>
                      Pendente:{' '}
                      <strong className="text-ink">
                        {batch.quantidadePendente}
                      </strong>{' '}
                      / {batch.quantidadeTotal}
                    </span>
                    {validadeFormatada && (
                      <span>Validade: {validadeFormatada}</span>
                    )}
                  </div>
                </div>

                <Link
                  href="/putaway"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-page px-2.5 py-1.5 text-xs font-medium text-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  Armazenar
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
