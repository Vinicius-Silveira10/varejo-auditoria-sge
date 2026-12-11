'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, RefreshCw, Search } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import type { PendingPutawayBatch } from '@/services/putaway.service';

export interface PendingBatchesQueueProps {
  batches: PendingPutawayBatch[];
  selectedBatchId: number | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void | Promise<void>;
  onSelectBatch: (batch: PendingPutawayBatch) => void;
}

function formatDate(dateStr: string | null): string | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

export function PendingBatchesQueue({
  batches,
  selectedBatchId,
  loading,
  error,
  onRefresh,
  onSelectBatch,
}: PendingBatchesQueueProps) {
  const [searchTerm, setSearchTerm] = React.useState('');

  const filteredBatches = React.useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return batches;
    return batches.filter((batch) => {
      return (
        batch.numeroLote.toLowerCase().includes(query) ||
        batch.produtoSku.toLowerCase().includes(query) ||
        batch.produtoDescricao.toLowerCase().includes(query)
      );
    });
  }, [batches, searchTerm]);

  return (
    <Card
      title="Lotes Pendentes de Armazenagem"
      subtitle="Escolha um lote para consultar sugestões de endereço e efetivar o putaway"
      action={
        <div className="flex items-center gap-2">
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
            aria-label="Atualizar fila de lotes pendentes"
          >
            Atualizar
          </Button>
        </div>
      }
    >
      <div className="mb-4">
        <div className="relative">
          <Input
            label="Busca rápida"
            name="searchBatch"
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar por lote, SKU ou descrição..."
          />
          <Search
            className="pointer-events-none absolute right-3 top-[38px] h-4 w-4 text-ink-muted"
            aria-hidden="true"
          />
        </div>
      </div>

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
        <div className="space-y-3">
          <StateMessage
            variant="empty"
            title="Fila zerada"
            message="Nenhum lote pendente de armazenagem"
          />
          <div className="text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
            >
              Registrar novo lote em Recebimento
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : filteredBatches.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Sem correspondências"
          message="Nenhum lote encontrado para o filtro informado."
        />
      ) : (
        <ul className="divide-y divide-border">
          {filteredBatches.map((batch) => {
            const isSelected = batch.loteId === selectedBatchId;
            const validadeFormatada = formatDate(batch.validade);
            const productTitle =
              batch.produtoDescricao || `Produto #${batch.produtoId}`;

            return (
              <li
                key={batch.loteId}
                className={[
                  'py-3 first:pt-2 last:pb-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between transition-colors',
                  isSelected
                    ? 'rounded-lg border border-brand bg-brand-soft px-3'
                    : 'px-1',
                ]
                  .filter(Boolean)
                  .join(' ')}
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
                  <p className="truncate text-sm text-ink-muted">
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

                <Button
                  type="button"
                  size="sm"
                  variant={isSelected ? 'primary' : 'secondary'}
                  onClick={() => onSelectBatch(batch)}
                  className="w-full sm:w-auto shrink-0"
                >
                  Armazenar
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
