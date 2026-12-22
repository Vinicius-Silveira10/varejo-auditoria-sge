'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  PackageMinus,
  PackagePlus,
  RefreshCw,
  Warehouse,
} from 'lucide-react';
import type { HomeOverviewData } from '@/services/inicio.service';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export interface HomeSummaryBarProps {
  overview: HomeOverviewData | null;
  loading: boolean;
  onRefresh: () => void;
}

export function HomeSummaryBar({
  overview,
  loading,
  onRefresh,
}: HomeSummaryBarProps) {
  const lowStockCount =
    overview && overview.lowStock.status === 'ok'
      ? overview.lowStock.total
      : null;
  const pendingOrdersCount =
    overview && overview.pendingOrders.status === 'ok'
      ? overview.pendingOrders.total
      : null;
  const entriesCount =
    overview && overview.recentEntries.status === 'ok'
      ? overview.recentEntries.data.length
      : null;
  const exitsCount =
    overview && overview.recentExits.status === 'ok'
      ? overview.recentExits.data.length
      : null;

  const lowStockTone =
    lowStockCount !== null && lowStockCount > 0
      ? 'bg-amber-50 text-amber-700'
      : 'bg-green-50 text-green-700';

  return (
    <div className="space-y-4">
      {/* Barra de atalhos diretos + Atualizar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/entradas"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            <span>Nova Entrada</span>
          </Link>

          <Link
            href="/saidas"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-white px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <PackageMinus className="h-4 w-4" aria-hidden="true" />
            <span>Nova Saída</span>
          </Link>

          <Link
            href="/estoque"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-white px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          >
            <Warehouse className="h-4 w-4" aria-hidden="true" />
            <span>Ver Estoque</span>
          </Link>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onRefresh}
          loading={loading}
          className="min-h-11"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Atualizar
        </Button>
      </div>

      {/* 4 cards de resumo */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">
                Estoque baixo
              </p>
              <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
                {loading && !overview
                  ? '...'
                  : lowStockCount !== null
                    ? lowStockCount
                    : '—'}
              </p>
            </div>
            <div className={`rounded-xl p-2.5 ${lowStockTone}`}>
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">
                Pedidos a enviar
              </p>
              <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
                {loading && !overview
                  ? '...'
                  : pendingOrdersCount !== null
                    ? pendingOrdersCount
                    : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-brand-soft p-2.5 text-brand">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">
                Entradas recentes
              </p>
              <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
                {loading && !overview
                  ? '...'
                  : entriesCount !== null
                    ? entriesCount
                    : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-green-50 p-2.5 text-green-700">
              <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-ink-muted">
                Saídas recentes
              </p>
              <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
                {loading && !overview
                  ? '...'
                  : exitsCount !== null
                    ? exitsCount
                    : '—'}
              </p>
            </div>
            <div className="rounded-xl bg-brand-soft p-2.5 text-brand">
              <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
