'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  PackageMinus,
  PackagePlus,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  formatKg,
  type StockProductItem,
} from '@/services/estoque.service';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface StockProductsListProps {
  products: StockProductItem[];
  selectedProductId: number | null;
  search: string;
  lowStockOnly: boolean;
  loading: boolean;
  error: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onToggleLowStock: () => void;
  onRefresh: () => void;
  onSelectProduct: (product: StockProductItem) => void;
}

export function StockProductsList({
  products,
  selectedProductId,
  search,
  lowStockOnly,
  loading,
  error,
  onSearchChange,
  onSearchSubmit,
  onToggleLowStock,
  onRefresh,
  onSelectProduct,
}: StockProductsListProps) {
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit();
  };

  return (
    <Card
      title="Pigmentos em Estoque"
      subtitle="Selecione um pigmento para consultar seus lotes e localização física"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{products.length}</Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            loading={loading}
            aria-label="Atualizar estoque"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Atualizar</span>
          </Button>
        </div>
      }
    >
      {/* Barra de filtros + atalhos rápidos */}
      <div className="mb-4 space-y-3">
        <form
          onSubmit={handleFormSubmit}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <Input
              id="stock-search"
              label="Buscar pigmento"
              placeholder="Nome, SKU ou categoria..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            className="min-h-11 shrink-0"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Buscar
          </Button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-pressed={lowStockOnly}
            onClick={onToggleLowStock}
            className={[
              'inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors cursor-pointer',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
              lowStockOnly
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-border bg-white text-ink-muted hover:bg-subtle hover:text-ink',
            ].join(' ')}
          >
            <span>Somente estoque baixo</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/entradas"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
              <span>Entradas</span>
            </Link>
            <Link
              href="/saidas"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <PackageMinus className="h-4 w-4" aria-hidden="true" />
              <span>Saídas</span>
            </Link>
          </div>
        </div>
      </div>

      {loading ? (
        <StateMessage variant="loading" message="Carregando estoque..." />
      ) : error ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar o estoque"
          message={error}
          actionLabel="Tentar novamente"
          onAction={onRefresh}
        />
      ) : products.length === 0 ? (
        <StateMessage
          variant="empty"
          title="Nenhum pigmento encontrado"
          message={
            lowStockOnly
              ? 'Nenhum pigmento está abaixo do estoque mínimo no momento.'
              : 'Ajuste o filtro de busca ou cadastre pigmentos em Cadastros.'
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {products.map((product) => {
            const selected = product.id === selectedProductId;
            const minimoKg = product.estoqueMinimo ?? 5;
            return (
              <li key={product.id}>
                <button
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  aria-pressed={selected}
                  className={[
                    'flex min-h-11 w-full flex-col gap-2 rounded-lg px-3 py-3.5 text-left transition-colors cursor-pointer sm:flex-row sm:items-center sm:justify-between',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                    selected
                      ? 'border-l-4 border-brand bg-brand-soft'
                      : 'hover:bg-subtle',
                  ].join(' ')}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {product.descricao}
                      </span>
                      {product.estoqueBaixo && (
                        <Badge variant="warning">Estoque baixo</Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      SKU: <span className="font-medium">{product.sku}</span> ·{' '}
                      {product.categoria} · Mínimo:{' '}
                      <span className="tabular-nums">{formatKg(minimoKg)}</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-2 sm:flex-col sm:items-end">
                    <span className="text-base font-semibold text-ink tabular-nums">
                      {formatKg(product.saldoTotal)}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {selected ? 'Selecionado' : 'Ver lotes'}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
