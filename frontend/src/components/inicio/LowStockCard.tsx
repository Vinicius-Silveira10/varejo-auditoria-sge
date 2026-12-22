'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  formatKg,
  type HomeBlockState,
  type HomeLowStockProduct,
} from '@/services/inicio.service';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface LowStockCardProps {
  state: HomeBlockState<HomeLowStockProduct> | null;
  loading: boolean;
  onRetry: () => void;
}

export function LowStockCard({ state, loading, onRetry }: LowStockCardProps) {
  return (
    <Card
      title="Estoque Baixo"
      subtitle="Pigmentos abaixo do estoque mínimo em kg"
      action={
        <div className="flex items-center gap-2">
          <Link
            href="/estoque"
            className="text-xs font-medium text-brand hover:underline"
          >
            Ver estoque
          </Link>
          <span className="text-border">·</span>
          <Link
            href="/entradas"
            className="text-xs font-medium text-brand hover:underline"
          >
            Lançar entrada
          </Link>
        </div>
      }
    >
      {loading && !state ? (
        <StateMessage
          variant="loading"
          message="Verificando estoque baixo..."
        />
      ) : !state || state.status === 'error' ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar o estoque baixo"
          message={state?.error ?? 'Erro ao consultar produtos.'}
          actionLabel="Tentar novamente"
          onAction={onRetry}
        />
      ) : state.data.length === 0 ? (
        <StateMessage
          variant="success"
          title="Tudo em dia!"
          message="Nenhum pigmento está abaixo do estoque mínimo no momento."
        />
      ) : (
        <ul className="divide-y divide-border">
          {state.data.map((prod) => (
            <li
              key={prod.id}
              className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-ink">
                    {prod.descricao}
                  </p>
                  <Badge variant="warning">Estoque baixo</Badge>
                </div>
                <p className="text-xs text-ink-muted">
                  SKU {prod.sku} · Mínimo:{' '}
                  <span className="tabular-nums">
                    {formatKg(prod.estoqueMinimo ?? 5)}
                  </span>
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-amber-800 tabular-nums">
                {formatKg(prod.saldoTotal)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
