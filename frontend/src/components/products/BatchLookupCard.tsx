'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  getBatchByNumber,
  type BatchDetails,
} from '@/services/products.service';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function getValidityBadge(validade: string | null): {
  label: string;
  variant: BadgeVariant;
  formattedDate: string;
} {
  if (!validade) {
    return {
      label: 'Sem validade',
      variant: 'neutral',
      formattedDate: 'Não aplicável',
    };
  }
  const parsed = new Date(validade);
  if (Number.isNaN(parsed.getTime())) {
    return {
      label: 'Sem validade',
      variant: 'neutral',
      formattedDate: 'Não aplicável',
    };
  }
  const days = Math.ceil(
    (parsed.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );
  const formattedDate = parsed.toLocaleDateString('pt-BR', { timeZone: 'UTC' });

  if (days <= 0) {
    return { label: 'Vencido', variant: 'danger', formattedDate };
  }
  if (days <= 7) {
    return { label: `${days}d (Crítico)`, variant: 'danger', formattedDate };
  }
  if (days <= 15) {
    return { label: `${days}d (Atenção)`, variant: 'warning', formattedDate };
  }
  return { label: `${days}d`, variant: 'success', formattedDate };
}

export function BatchLookupCard() {
  const [batchNumber, setBatchNumber] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [batch, setBatch] = React.useState<BatchDetails | null>(null);

  const handleLookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = batchNumber.trim();
    if (!trimmed) {
      setErrorMsg('Informe o número do lote para consultar.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setBatch(null);

    try {
      const result = await getBatchByNumber(trimmed);
      if (!result) {
        setErrorMsg('Lote não encontrado.');
        return;
      }
      setBatch(result);
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao consultar lote por etiqueta.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const validity = batch ? getValidityBadge(batch.validade) : null;

  return (
    <Card
      title="Consultar Lote por Etiqueta"
      subtitle="Rastreie saldo e validade de um lote pelo número físico"
    >
      <div className="space-y-4">
        <form
          onSubmit={(e) => void handleLookup(e)}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <Input
              label="Número do Lote"
              name="batchNumberLookup"
              type="text"
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="Ex: LOTE-ABC-123"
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

        {errorMsg ? (
          <StateMessage
            variant="error"
            title="Lote não localizado"
            message={errorMsg}
          />
        ) : batch && validity ? (
          <div className="rounded-xl border border-border bg-subtle p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">
                {batch.numeroLote} (#{batch.id})
              </span>
              <Badge variant={validity.variant}>{validity.label}</Badge>
            </div>

            <div className="text-xs text-ink-muted space-y-1 tabular-nums">
              <p>
                Produto:{' '}
                <strong className="text-ink">
                  {batch.produto?.descricao || `Produto #${batch.produtoId}`}
                </strong>
                {batch.produto?.sku ? ` (${batch.produto.sku})` : ''}
              </p>
              <p>
                Saldo em estoque:{' '}
                <strong className="text-ink">{batch.quantidade}</strong>
              </p>
              <p>
                Validade:{' '}
                <strong className="text-ink">{validity.formattedDate}</strong>
              </p>
            </div>
          </div>
        ) : (
          <StateMessage
            variant="empty"
            title="Nenhuma consulta realizada"
            message="Digite o número da etiqueta física e clique em Consultar."
          />
        )}
      </div>
    </Card>
  );
}
