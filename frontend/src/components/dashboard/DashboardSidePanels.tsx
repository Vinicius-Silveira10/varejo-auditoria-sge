'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArchiveRestore,
  ArchiveX,
  ArrowRight,
  ClipboardCheck,
  ClipboardList,
  DollarSign,
  Truck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { DashboardSnapshot } from '@/services/dashboard.service';

export interface QuickIndicatorsCardProps {
  acuracia: number | null;
  otif: number | null;
  ocupacao: number | null;
  partialFailure: boolean;
}

function getPercentBarColor(value: number | null): string {
  if (value === null) return '#CBD5E1';
  if (value >= 98) return '#16A34A';
  if (value >= 95) return '#D97706';
  return '#DC2626';
}

function getOccupationBarColor(value: number | null): string {
  if (value === null) return '#CBD5E1';
  if (value <= 80) return '#2563EB';
  if (value <= 90) return '#D97706';
  return '#DC2626';
}

function clampPercent(value: number | null): number {
  if (value === null) return 0;
  return Math.max(0, Math.min(100, value));
}

export function QuickIndicatorsCard({
  acuracia,
  otif,
  ocupacao,
  partialFailure,
}: QuickIndicatorsCardProps) {
  const rows = [
    {
      label: 'Acurácia',
      value: acuracia,
      color: getPercentBarColor(acuracia),
    },
    {
      label: 'OTIF',
      value: otif,
      color: getPercentBarColor(otif),
    },
    {
      label: 'Ocupação Global',
      value: ocupacao,
      color: getOccupationBarColor(ocupacao),
    },
  ];

  return (
    <Card
      title="Indicadores Rápidos"
      subtitle="Metas operacionais de acurácia, entrega e ocupação"
    >
      <div className="space-y-4">
        {rows.map((row) => {
          const pct = clampPercent(row.value);
          const display =
            row.value === null ? (partialFailure ? '—' : '0%') : `${row.value}%`;

          return (
            <div key={row.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-ink">{row.label}</span>
                <span className="font-semibold text-ink tabular-nums">
                  {display}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={row.label}
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 w-full overflow-hidden rounded-full bg-subtle"
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: row.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export interface StockHealthCardProps {
  snapshot: DashboardSnapshot;
  partialFailure: boolean;
  formatCurrency: (val: number | null) => string;
}

export function StockHealthCard({
  snapshot,
  partialFailure,
  formatCurrency,
}: StockHealthCardProps) {
  const formatInt = (val: number | null): string | number => {
    if (val === null) return partialFailure ? '—' : 0;
    return val;
  };

  const hasShrinkage =
    snapshot.shrinkage !== null && Math.abs(snapshot.shrinkage) > 0;

  return (
    <Card
      title="Saúde do Estoque"
      subtitle="Rupturas, itens parados, perdas e recontagens"
    >
      <ul className="divide-y divide-border">
        <li className="py-3 first:pt-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  Rupturas (Curva A)
                </p>
                {snapshot.rupturas === 0 ? (
                  <p className="mt-0.5 text-sm font-medium text-[#16A34A]">
                    Nenhuma ruptura de Curva A no momento
                  </p>
                ) : (
                  <p className="mt-0.5 text-lg font-semibold text-[#DC2626] tabular-nums">
                    {formatInt(snapshot.rupturas)}
                  </p>
                )}
                <p className="mt-1 text-xs text-ink-muted">
                  Baseado em saldo contábil — não reflete disponibilidade física
                  imediata
                </p>
              </div>
            </div>
          </div>
        </li>

        <li className="py-3">
          <div className="flex items-start gap-2.5">
            <ArchiveX
              className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">
                Dead Stock (&gt;90 dias)
              </p>
              {snapshot.deadStock === 0 ? (
                <p className="mt-0.5 text-sm font-medium text-[#16A34A]">
                  Estoque circulando de forma saudável
                </p>
              ) : (
                <p className="mt-0.5 text-lg font-semibold text-[#D97706] tabular-nums">
                  {formatInt(snapshot.deadStock)}
                </p>
              )}
            </div>
          </div>
        </li>

        <li className="py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <DollarSign
              className="h-4 w-4 shrink-0 text-[#DC2626]"
              aria-hidden="true"
            />
            <span className="text-sm font-medium text-ink">
              Perdas Financeiras (Shrinkage)
            </span>
          </div>
          <span
            className={[
              'text-sm font-semibold tabular-nums',
              hasShrinkage ? 'text-[#DC2626]' : 'text-ink',
            ].join(' ')}
          >
            {snapshot.shrinkage === null && partialFailure
              ? '—'
              : formatCurrency(snapshot.shrinkage)}
          </span>
        </li>

        <li className="py-3 last:pb-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardList
              className="h-4 w-4 shrink-0 text-[#2563EB]"
              aria-hidden="true"
            />
            <span className="text-sm font-medium text-ink">Recontagens</span>
          </div>
          <span
            className={[
              'text-sm font-semibold tabular-nums',
              (snapshot.recontagens ?? 0) > 0
                ? 'text-[#D97706]'
                : 'text-[#2563EB]',
            ].join(' ')}
          >
            {formatInt(snapshot.recontagens)}
          </span>
        </li>
      </ul>
    </Card>
  );
}

export interface OperationalAttentionCardProps {
  pedidosPendentes: number | null;
  recontagens: number | null;
  partialFailure: boolean;
}

export function OperationalAttentionCard({
  pedidosPendentes,
  recontagens,
  partialFailure,
}: OperationalAttentionCardProps) {
  const formatCount = (val: number | null): string => {
    if (val === null) return partialFailure ? '—' : '0';
    return String(val);
  };

  const shortcuts = [
    {
      title: 'Expedição',
      description: 'Pedidos aguardando separação, conferência ou saída',
      href: '/picking',
      badge: `${formatCount(pedidosPendentes)} pendente(s)`,
      variant: ((pedidosPendentes ?? 0) > 0 ? 'warning' : 'info') as
        | 'warning'
        | 'info',
      icon: Truck,
    },
    {
      title: 'Armazenagem',
      description: 'Alocar lotes recebidos nos endereços logísticos',
      href: '/putaway',
      badge: 'Fila ativa',
      variant: 'info' as const,
      icon: ArchiveRestore,
    },
    {
      title: 'Inventário',
      description: 'Acompanhar contagens cíclicas e divergências',
      href: '/inventory',
      badge: `${formatCount(recontagens)} recontagem(ns)`,
      variant: ((recontagens ?? 0) > 0 ? 'warning' : 'neutral') as
        | 'warning'
        | 'neutral',
      icon: ClipboardCheck,
    },
  ];

  return (
    <Card
      title="Atenção Operacional"
      subtitle="Atalhos diretos para as filas de operação do CD"
    >
      <ul className="divide-y divide-border">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href} className="py-2 first:pt-0 last:pb-0">
              <Link
                href={item.href}
                className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-[#2563EB]"
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={item.variant}>{item.badge}</Badge>
                  <ArrowRight
                    className="h-4 w-4 text-ink-muted"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
