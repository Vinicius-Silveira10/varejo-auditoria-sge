'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  suggestPutaway,
  type AddressPutawaySuggestion,
} from '@/services/addresses.service';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function SuggestAddressesCard() {
  const [produtoId, setProdutoId] = React.useState('');
  const [quantidade, setQuantidade] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [hasSearched, setHasSearched] = React.useState(false);
  const [suggestions, setSuggestions] = React.useState<
    AddressPutawaySuggestion[]
  >([]);
  const [aviso, setAviso] = React.useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');

    const parsedProd = Number.parseInt(produtoId, 10);
    const parsedQty = Number.parseFloat(quantidade.replace(',', '.'));

    if (
      Number.isNaN(parsedProd) ||
      parsedProd < 1 ||
      Number.isNaN(parsedQty) ||
      parsedQty <= 0
    ) {
      setErrorMsg('Informe ID do Produto (>= 1) e Quantidade (> 0) válidos.');
      return;
    }

    setLoading(true);
    setSuggestions([]);
    setAviso('');

    try {
      const result = await suggestPutaway(parsedProd, parsedQty);
      setSuggestions(result.sugestoes);
      setAviso(result.aviso ?? '');
      setHasSearched(true);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao consultar sugestões de endereços.',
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
      title="Consultar Sugestões de Endereços"
      subtitle="Simule os melhores endereços livres por produto e quantidade"
      action={
        <Link
          href="/putaway"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          Ir para Armazenagem
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-ink-muted">
          Regras <strong>RN-ARM-001/003</strong>: sugestões respeitam capacidade
          física disponível e compatibilidade de zona térmica no servidor.
        </p>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-4">
            <Input
              label="ID do Produto"
              name="suggestProdutoId"
              type="number"
              min={1}
              required
              value={produtoId}
              onChange={(e) => setProdutoId(e.target.value)}
              placeholder="Ex: 10"
            />
          </div>
          <div className="sm:col-span-4">
            <Input
              label="Quantidade"
              name="suggestQuantidade"
              type="number"
              step="any"
              inputMode="decimal"
              min="0.001"
              required
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              placeholder="Ex: 25 ou 12.5"
            />
          </div>
          <div className="sm:col-span-4">
            <Button
              type="submit"
              variant="primary"
              loading={loading}
              icon={<Search className="h-4 w-4" />}
              className="w-full"
            >
              Consultar Sugestões
            </Button>
          </div>
        </form>

        {errorMsg ? (
          <StateMessage
            variant="error"
            title="Erro na consulta"
            message={errorMsg}
          />
        ) : suggestions.length > 0 ? (
          <ul className="divide-y divide-border rounded-xl border border-border px-3">
            {suggestions.map((sug) => (
              <li
                key={sug.enderecoId}
                className="py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin
                    className="h-4 w-4 shrink-0 text-brand"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold text-ink">
                    {sug.codigo}
                  </span>
                  <span className="text-xs text-ink-muted">
                    Zona {sug.zona}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="info">{sug.tipoZona}</Badge>
                  <span className="text-xs font-medium text-ink-muted tabular-nums">
                    Score {sug.score}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : hasSearched && aviso ? (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 space-y-1"
          >
            <p className="font-semibold">Atenção: sem sugestões automáticas</p>
            <p>{aviso}</p>
          </div>
        ) : hasSearched ? (
          <StateMessage
            variant="empty"
            title="Sem sugestões disponíveis"
            message="Nenhum endereço sugerido para os parâmetros informados."
          />
        ) : (
          <StateMessage
            variant="empty"
            title="Nenhuma simulação realizada"
            message="Informe ID do Produto e Quantidade para consultar sugestões de endereços."
          />
        )}
      </div>
    </Card>
  );
}
