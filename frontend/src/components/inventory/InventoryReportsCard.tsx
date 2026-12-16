'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import type {
  AccuracyReport,
  InventoryValueReport,
} from '@/services/inventory.service';

export interface InventoryReportsCardProps {
  accuracy: AccuracyReport | null;
  valueReport: InventoryValueReport | null;
  loading: boolean;
  accuracyFailed: boolean;
  valueFailed: boolean;
  onRefresh: () => void | Promise<void>;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function getAccuracyColor(pct: number): string {
  if (pct >= 98) return '#16A34A';
  if (pct >= 95) return '#D97706';
  return '#DC2626';
}

export function InventoryReportsCard({
  accuracy,
  valueReport,
  loading,
  accuracyFailed,
  valueFailed,
  onRefresh,
}: InventoryReportsCardProps) {
  const anyError = accuracyFailed || valueFailed;
  const bothError = accuracyFailed && valueFailed;
  const accuracyPct = accuracy
    ? Math.max(0, Math.min(100, accuracy.acuraciaPercentual))
    : 0;

  return (
    <Card
      title="Relatórios de Acuracidade & Valor"
      subtitle="Indicadores consolidados de inventário e valoração de estoque"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info">GESTOR / ADMIN</Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => void onRefresh()}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            aria-label="Atualizar relatórios de inventário"
          >
            Atualizar
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {loading && !accuracy && !valueReport ? (
          <StateMessage
            variant="loading"
            message="Carregando relatórios..."
          />
        ) : (
          <>
            {anyError && (
              <StateMessage
                variant="error"
                title={
                  bothError
                    ? 'Erro ao carregar relatórios'
                    : 'Falha parcial ao carregar relatórios'
                }
                message={
                  bothError
                    ? 'Não foi possível consultar acuracidade e valor do estoque.'
                    : 'Um dos relatórios está temporariamente indisponível. O outro segue atualizado.'
                }
                actionLabel="Tentar novamente"
                onAction={() => void onRefresh()}
              />
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-subtle p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                    Acuracidade
                  </span>
                  <span className="text-xl font-semibold text-ink tabular-nums">
                    {accuracyFailed || !accuracy
                      ? '—'
                      : `${accuracy.acuraciaPercentual}%`}
                  </span>
                </div>

                {!accuracyFailed && accuracy && (
                  <>
                    <div
                      role="progressbar"
                      aria-label="Acuracidade do inventário"
                      aria-valuenow={accuracyPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2.5 w-full overflow-hidden rounded-full bg-white border border-border"
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${accuracyPct}%`,
                          backgroundColor: getAccuracyColor(
                            accuracy.acuraciaPercentual,
                          ),
                        }}
                      />
                    </div>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Itens contados:{' '}
                      <strong className="text-ink">
                        {accuracy.totalItensContados}
                      </strong>
                    </p>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-border bg-subtle p-4 space-y-2">
                <span className="block text-xs font-medium uppercase tracking-wider text-ink-muted">
                  Valor Total em Estoque
                </span>
                <p className="text-xl font-semibold text-ink tabular-nums">
                  {valueFailed || !valueReport
                    ? '—'
                    : formatCurrency(valueReport.valorTotalGeral)}
                </p>
                {!valueFailed && valueReport && (
                  <p className="text-xs text-ink-muted tabular-nums">
                    SKUs valorados:{' '}
                    <strong className="text-ink">
                      {valueReport.itens.length}
                    </strong>
                  </p>
                )}
              </div>
            </div>

            {!valueFailed && valueReport && (
              <div>
                <h3 className="mb-3 text-sm font-semibold text-ink">
                  Valoração por SKU
                </h3>

                {valueReport.itens.length === 0 ? (
                  <StateMessage
                    variant="empty"
                    title="Estoque zerado"
                    message="Nenhum item valorado em estoque"
                  />
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="min-w-full divide-y divide-border text-sm">
                      <thead className="bg-subtle text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        <tr>
                          <th className="px-3 py-2.5 text-left">SKU</th>
                          <th className="px-3 py-2.5 text-left">Produto</th>
                          <th className="px-3 py-2.5 text-right">Qtd</th>
                          <th className="px-3 py-2.5 text-right">Valor Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border bg-page">
                        {valueReport.itens.map((item) => (
                          <tr key={item.produtoId}>
                            <td className="px-3 py-2.5 font-medium text-ink whitespace-nowrap">
                              {item.sku}
                            </td>
                            <td className="px-3 py-2.5 text-ink-muted">
                              {item.descricao}
                            </td>
                            <td className="px-3 py-2.5 text-right text-ink tabular-nums whitespace-nowrap">
                              {item.quantidadeTotal}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                              {formatCurrency(item.valorTotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
