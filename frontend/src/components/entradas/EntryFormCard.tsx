'use client';

import * as React from 'react';
import { Search } from 'lucide-react';
import {
  allocateBatchToAddress,
  createEntryBatch,
  formatKg,
  listProductsForEntry,
  type AddressCatalogItem,
  type ProductCatalogItem,
} from '@/services/entradas.service';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface EntryFormCardProps {
  products: ProductCatalogItem[];
  addresses: AddressCatalogItem[];
  loadingCatalog: boolean;
  onProductsLoaded: (products: ProductCatalogItem[]) => void;
  onEntryCompleted: () => Promise<void> | void;
}

function notifyToast(type: 'success' | 'error', message: string) {
  window.dispatchEvent(
    new CustomEvent('custom-toast', { detail: { type, message } }),
  );
}

export function EntryFormCard({
  products,
  addresses,
  loadingCatalog,
  onProductsLoaded,
  onEntryCompleted,
}: EntryFormCardProps) {
  const [productSearch, setProductSearch] = React.useState('');
  const [searchingProducts, setSearchingProducts] = React.useState(false);
  const [selectedProductId, setSelectedProductId] = React.useState<string>('');
  const [numeroLote, setNumeroLote] = React.useState('');
  const [quantidade, setQuantidade] = React.useState('');
  const [custoAquisicao, setCustoAquisicao] = React.useState('');
  const [validade, setValidade] = React.useState('');
  const [evidenciaUrl, setEvidenciaUrl] = React.useState('');
  const [selectedAddressId, setSelectedAddressId] = React.useState<string>('');

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [partialWarning, setPartialWarning] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const selectedProduct = React.useMemo(
    () => products.find((p) => String(p.id) === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const handleProductSearch = async () => {
    setSearchingProducts(true);
    try {
      const found = await listProductsForEntry(productSearch);
      onProductsLoaded(found);
      if (
        found.length > 0 &&
        !found.some((p) => String(p.id) === selectedProductId)
      ) {
        setSelectedProductId(String(found[0].id));
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao buscar pigmentos.',
      );
    } finally {
      setSearchingProducts(false);
    }
  };

  const resetForm = () => {
    setNumeroLote('');
    setQuantidade('');
    setCustoAquisicao('');
    setValidade('');
    setEvidenciaUrl('');
    setSelectedAddressId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setPartialWarning('');
    setSuccessMsg('');

    const produtoId = parseInt(selectedProductId, 10);
    if (Number.isNaN(produtoId) || produtoId <= 0) {
      setErrorMsg('Selecione um pigmento antes de registrar a entrada.');
      return;
    }

    const qtdKg = parseFloat(quantidade.replace(',', '.'));
    if (Number.isNaN(qtdKg) || qtdKg <= 0) {
      setErrorMsg('Informe uma quantidade válida maior que zero em kg.');
      return;
    }

    const custo = parseFloat(custoAquisicao.replace(',', '.'));
    if (Number.isNaN(custo) || custo < 0) {
      setErrorMsg('Informe um custo de aquisição válido (R$).');
      return;
    }

    if (selectedProduct?.perecivel && (!validade.trim() || !evidenciaUrl.trim())) {
      setErrorMsg(
        'RN-REC-003: Produtos perecíveis exigem validade e URL de evidência obrigatórias.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createEntryBatch({
        produtoId,
        numeroLote: numeroLote.trim(),
        quantidade: qtdKg,
        custoAquisicao: custo,
        ...(validade.trim() ? { validade: validade.trim() } : {}),
        ...(evidenciaUrl.trim() ? { evidenciaUrl: evidenciaUrl.trim() } : {}),
      });

      const createdLoteId = created?.data?.id;

      if (selectedAddressId && createdLoteId) {
        const enderecoDestinoId = parseInt(selectedAddressId, 10);
        try {
          await allocateBatchToAddress({
            loteId: createdLoteId,
            enderecoDestinoId,
            quantidade: qtdKg,
          });
          resetForm();
          setSuccessMsg(
            'Entrada registrada e lote alocado no endereço com sucesso.',
          );
          notifyToast('success', 'Entrada registrada e alocada com sucesso!');
        } catch (putawayErr: unknown) {
          const putawayMessage =
            putawayErr instanceof Error
              ? putawayErr.message
              : 'Falha ao alocar endereço.';
          resetForm();
          setPartialWarning(
            `Entrada do lote "${created.data.numeroLote}" salva em doca, mas a alocação falhou: ${putawayMessage} Use "Lotes em Doca" ao lado para alocar depois (sem duplicar o lote).`,
          );
        }
      } else {
        resetForm();
        setSuccessMsg('Entrada registrada com sucesso (lote em doca).');
        notifyToast('success', 'Entrada registrada com sucesso!');
      }

      await onEntryCompleted();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao registrar entrada.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Nova Entrada"
      subtitle="Lance o recebimento selecionando o pigmento pelo nome e informe a quantidade em kg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && <StateMessage variant="error" message={errorMsg} />}

        {partialWarning && (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          >
            {partialWarning}
          </div>
        )}

        {successMsg && <StateMessage variant="success" message={successMsg} />}

        {/* Busca rápida de pigmento (zero IDs numéricos) */}
        <div className="space-y-2 rounded-xl border border-border bg-subtle p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                id="entry-product-search"
                label="Filtrar pigmento por nome ou SKU"
                placeholder="Ex.: Pigmento Azul, PIG-01..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={searchingProducts}
              onClick={() => void handleProductSearch()}
              className="min-h-11 shrink-0"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Filtrar
            </Button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="entry-product-select"
              className="block text-sm font-medium text-ink"
            >
              Pigmento / Produto
            </label>
            <select
              id="entry-product-select"
              required
              disabled={loadingCatalog}
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <option value="">
                {loadingCatalog
                  ? 'Carregando pigmentos...'
                  : 'Selecione um pigmento'}
              </option>
              {products.map((product) => (
                <option key={product.id} value={String(product.id)}>
                  {product.descricao} ({product.sku}) — Saldo:{' '}
                  {formatKg(product.saldoTotal)}
                </option>
              ))}
            </select>

            {selectedProduct && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-ink-muted">
                <Badge variant="info">
                  Zona {selectedProduct.tipoZonaRequerida}
                </Badge>
                {selectedProduct.perecivel && (
                  <Badge variant="warning">
                    Perecível (RN-REC-003: validade e evidência obrigatórias)
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            id="entry-numero-lote"
            label="Número do Lote"
            placeholder="Ex.: L-2026-01"
            value={numeroLote}
            onChange={(e) => setNumeroLote(e.target.value)}
            required
          />

          <Input
            id="entry-quantidade"
            label="Quantidade (kg)"
            type="number"
            step="0.001"
            min="0.001"
            placeholder="Ex.: 12.5"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            required
          />

          <Input
            id="entry-custo"
            label="Custo de Aquisição (R$)"
            type="number"
            step="0.01"
            min="0"
            placeholder="Ex.: 45.90"
            value={custoAquisicao}
            onChange={(e) => setCustoAquisicao(e.target.value)}
            required
          />

          <Input
            id="entry-validade"
            label={
              selectedProduct?.perecivel
                ? 'Validade (obrigatória)'
                : 'Validade (opcional)'
            }
            type="date"
            value={validade}
            onChange={(e) => setValidade(e.target.value)}
            required={Boolean(selectedProduct?.perecivel)}
          />
        </div>

        <Input
          id="entry-evidencia"
          label={
            selectedProduct?.perecivel
              ? 'Evidência (URL — obrigatória)'
              : 'Evidência (URL — opcional)'
          }
          placeholder="https://..."
          value={evidenciaUrl}
          onChange={(e) => setEvidenciaUrl(e.target.value)}
          required={Boolean(selectedProduct?.perecivel)}
        />

        {/* Endereço opcional direto na entrada */}
        <div className="space-y-1.5">
          <label
            htmlFor="entry-address-select"
            className="block text-sm font-medium text-ink"
          >
            Endereço (opcional)
          </label>
          <select
            id="entry-address-select"
            value={selectedAddressId}
            onChange={(e) => setSelectedAddressId(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <option value="">Deixar em doca / alocar depois</option>
            {addresses.map((addr) => (
              <option key={addr.id} value={String(addr.id)}>
                {addr.codigo} · {addr.zona} (disponível:{' '}
                {formatKg(addr.disponivel)})
              </option>
            ))}
          </select>
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="w-full"
        >
          Registrar Entrada
        </Button>
      </form>
    </Card>
  );
}
