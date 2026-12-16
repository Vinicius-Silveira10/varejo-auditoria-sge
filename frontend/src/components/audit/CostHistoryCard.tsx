'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  getProductCostHistory,
  type CostHistoryRecord,
} from '@/services/audit.service';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('pt-BR');
}

export function CostHistoryCard() {
  const [produtoIdInput, setProdutoIdInput] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [hasSearched, setHasSearched] = React.useState(false);
  const [records, setRecords] = React.useState<CostHistoryRecord[]>([]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');

    const parsedId = Number.parseInt(produtoIdInput, 10);
    if (Number.isNaN(parsedId) || parsedId < 1) {
      setErrorMsg('Informe um ID do Produto válido (>= 1).');
      return;
    }

    setLoading(true);
    setRecords([]);

    try {
      const data = await getProductCostHistory(parsedId);
      setRecords(data);
      setHasSearched(true);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao consultar histórico de custo médio.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      title="Histórico de Custo Médio (CMP)"
      subtitle="Rastreabilidade de alterações do custo médio ponderado por produto"
      action={<Badge variant="info">GESTOR / ADMIN</Badge>}
    >
      <div className="space-y-4">
        <p className="text-xs text-ink-muted">
          Regra <strong>RN-CST-002 / RN-AJU-005</strong>: somente entradas por
          NF-e recalculam o Custo Médio Ponderado (CMP); ajustes manuais de
          estoque não alteram o custo médio.
        </p>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <Input
              label="ID do Produto"
              name="costProdutoId"
              type="number"
              min={1}
              required
              value={produtoIdInput}
              onChange={(e) => setProdutoIdInput(e.target.value)}
              placeholder="Ex: 10"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            loading={loading}
            icon={<Search className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Consultar
          </Button>
        </form>

        {loading ? (
          <StateMessage
            variant="loading"
            message="Carregando histórico de CMP..."
          />
        ) : errorMsg ? (
          <StateMessage
            variant="error"
            title="Erro na consulta de CMP"
            message={errorMsg}
          />
        ) : !hasSearched ? (
          <StateMessage
            variant="empty"
            title="Nenhuma consulta realizada"
            message="Informe o ID do produto acima e clique em Consultar."
          />
        ) : records.length === 0 ? (
          <StateMessage
            variant="empty"
            title="Sem registros de custo"
            message="Nenhum histórico de custo médio encontrado para este produto."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-subtle text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-3 py-2.5 text-left">Data</th>
                  <th className="px-3 py-2.5 text-right">Custo Anterior</th>
                  <th className="px-3 py-2.5 text-right">Novo Custo</th>
                  <th className="px-3 py-2.5 text-right">Variação</th>
                  <th className="px-3 py-2.5 text-left">Origem / Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-page">
                {records.map((rec) => {
                  const diff = Number(
                    (rec.custoNovo - rec.custoAnterior).toFixed(2),
                  );
                  const origin = rec.motivo
                    ? rec.motivo
                    : rec.notaFiscalId
                      ? `NF-e #${rec.notaFiscalId}`
                      : 'Entrada de estoque';

                  return (
                    <tr key={rec.id}>
                      <td className="px-3 py-2.5 text-xs text-ink-muted whitespace-nowrap tabular-nums">
                        {formatDateTime(rec.criadoEm)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink tabular-nums whitespace-nowrap">
                        {formatCurrency(rec.custoAnterior)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {formatCurrency(rec.custoNovo)}
                      </td>
                      <td
                        className={[
                          'px-3 py-2.5 text-right font-medium tabular-nums whitespace-nowrap',
                          diff > 0
                            ? 'text-[#DC2626]'
                            : diff < 0
                              ? 'text-[#16A34A]'
                              : 'text-ink-muted',
                        ].join(' ')}
                      >
                        {diff > 0 ? `+${formatCurrency(diff)}` : formatCurrency(diff)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-ink-muted">
                        {origin}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
