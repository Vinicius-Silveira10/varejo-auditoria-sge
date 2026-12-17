'use client';

import * as React from 'react';
import { MapPin } from 'lucide-react';
import {
  formatKg,
  type StockBatchItem,
  type StockProductItem,
} from '@/services/estoque.service';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface ProductBatchesPanelProps {
  selectedProduct: StockProductItem | null;
  batches: StockBatchItem[];
  showZeroBalance: boolean;
  loading: boolean;
  error: string;
  onToggleShowZeroBalance: () => void;
  onRetry: () => void;
}

function getExpiryBadge(validade: string | null): {
  label: string;
  variant: 'danger' | 'warning' | 'neutral';
} | null {
  if (!validade) return null;
  const date = new Date(validade);
  if (Number.isNaN(date.getTime())) return null;

  const formatted = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const diffDays = Math.ceil(
    (date.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays < 0) {
    return { label: `Vencido (${formatted})`, variant: 'danger' };
  }
  if (diffDays <= 7) {
    return { label: `Vence em ${diffDays}d (${formatted})`, variant: 'danger' };
  }
  if (diffDays <= 15) {
    return { label: `Vence em ${diffDays}d (${formatted})`, variant: 'warning' };
  }
  return { label: `Val. ${formatted}`, variant: 'neutral' };
}

export function ProductBatchesPanel({
  selectedProduct,
  batches,
  showZeroBalance,
  loading,
  error,
  onToggleShowZeroBalance,
  onRetry,
}: ProductBatchesPanelProps) {
  if (!selectedProduct) {
    return (
      <Card
        title="Lotes & Localização"
        subtitle="Detalhes dos lotes ativos e endereços físicos"
      >
        <StateMessage
          variant="empty"
          title="Selecione um pigmento"
          message="Clique em qualquer pigmento na lista ao lado para visualizar os lotes, validades e endereços alocados."
        />
      </Card>
    );
  }

  return (
    <Card
      title={`Lotes — ${selectedProduct.descricao}`}
      subtitle={`SKU ${selectedProduct.sku} · Saldo total: ${formatKg(selectedProduct.saldoTotal)}`}
      action={
        <button
          type="button"
          aria-pressed={showZeroBalance}
          onClick={onToggleShowZeroBalance}
          className={[
            'inline-flex min-h-11 items-center rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
            showZeroBalance
              ? 'border-brand bg-brand-soft text-brand'
              : 'border-border bg-white text-ink-muted hover:bg-subtle hover:text-ink',
          ].join(' ')}
        >
          Mostrar zerados
        </button>
      }
    >
      {loading ? (
        <StateMessage variant="loading" message="Carregando lotes..." />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar os lotes"
          message={error}
          actionLabel="Tentar novamente"
          onAction={onRetry}
        />
      ) : batches.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Nenhum lote disponível para este pigmento"
          message={
            showZeroBalance
              ? 'Este pigmento ainda não possui lotes registrados.'
              : 'Ative "Mostrar zerados" ou registre uma nova entrada.'
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {batches.map((batch) => {
            const expiry = getExpiryBadge(batch.validade);
            return (
              <li key={batch.id} className="space-y-2 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {batch.numeroLote}
                    </span>
                    {expiry && (
                      <Badge variant={expiry.variant}>{expiry.label}</Badge>
                    )}
                    {batch.emInventario && (
                      <Badge variant="warning">Em inventário</Badge>
                    )}
                  </div>
                  <span className="text-sm font-semibold text-ink tabular-nums">
                    {formatKg(batch.quantidade)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <MapPin
                    className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                  {batch.alocacoes.length > 0 ? (
                    batch.alocacoes.map((aloc) => (
                      <Badge key={aloc.enderecoId} variant="info">
                        {aloc.codigo ?? `End. ${aloc.enderecoId}`}
                        {aloc.zona ? ` (${aloc.zona})` : ''} ·{' '}
                        {formatKg(aloc.quantidadeAlocada)}
                      </Badge>
                    ))
                  ) : (
                    <Badge variant="neutral">Em doca / sem endereço</Badge>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
