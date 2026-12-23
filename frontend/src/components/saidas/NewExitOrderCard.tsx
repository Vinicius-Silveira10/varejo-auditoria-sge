'use client';

import * as React from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  createExitOrder,
  formatKg,
  generateOrderCode,
  listAvailableBatchesForProduct,
  listClientsForExit,
  listProductsForExit,
  type ClientItem,
  type ProductCatalogItem,
  type StockBatchItem,
} from '@/services/saidas.service';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { StateMessage } from '@/components/ui/StateMessage';

interface DraftExitItem {
  rowKey: string;
  produtoId: string;
  loteId: string;
  quantidade: string;
}

export interface NewExitOrderCardProps {
  clients: ClientItem[];
  products: ProductCatalogItem[];
  loadingCatalog: boolean;
  refreshKey?: number;
  onClientsLoaded: (clients: ClientItem[]) => void;
  onProductsLoaded: (products: ProductCatalogItem[]) => void;
  onOrderCreated: () => Promise<void> | void;
}

function createEmptyItem(idx: number): DraftExitItem {
  return {
    rowKey: `item-${Date.now()}-${idx}`,
    produtoId: '',
    loteId: '',
    quantidade: '',
  };
}

function formatExpiryShort(validade: string | null): string {
  if (!validade) return 'sem validade';
  const d = new Date(validade);
  if (Number.isNaN(d.getTime())) return validade;
  return `val. ${d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })}`;
}

export function NewExitOrderCard({
  clients,
  products,
  loadingCatalog,
  refreshKey = 0,
  onClientsLoaded,
  onProductsLoaded,
  onOrderCreated,
}: NewExitOrderCardProps) {
  const [codigoPedido, setCodigoPedido] = React.useState<string>(() =>
    generateOrderCode(),
  );
  const [clientSearch, setClientSearch] = React.useState('');
  const [searchingClients, setSearchingClients] = React.useState(false);
  const [selectedClientId, setSelectedClientId] = React.useState('');
  const [destino, setDestino] = React.useState('');

  const [productSearch, setProductSearch] = React.useState('');
  const [searchingProducts, setSearchingProducts] = React.useState(false);

  const [itens, setItens] = React.useState<DraftExitItem[]>(() => [
    createEmptyItem(0),
  ]);
  const [batchesByProduct, setBatchesByProduct] = React.useState<
    Record<number, StockBatchItem[]>
  >({});
  const [loadingBatchesFor, setLoadingBatchesFor] = React.useState<
    Record<number, boolean>
  >({});

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const prevRefreshKeyRef = React.useRef(refreshKey);
  const itensRef = React.useRef(itens);

  React.useEffect(() => {
    itensRef.current = itens;
  }, [itens]);

  React.useEffect(() => {
    if (refreshKey === prevRefreshKeyRef.current) return;
    prevRefreshKeyRef.current = refreshKey;

    const activeProductIds = Array.from(
      new Set(
        itensRef.current
          .map((row) => parseInt(row.produtoId, 10))
          .filter((id) => !Number.isNaN(id) && id > 0),
      ),
    );

    let active = true;
    void (async () => {
      setBatchesByProduct({});
      for (const produtoIdNum of activeProductIds) {
        if (!active) return;
        setLoadingBatchesFor((prev) => ({ ...prev, [produtoIdNum]: true }));
        try {
          const batches = await listAvailableBatchesForProduct(produtoIdNum);
          if (active) {
            setBatchesByProduct((prev) => ({
              ...prev,
              [produtoIdNum]: batches,
            }));
          }
        } catch {
          if (active) {
            setBatchesByProduct((prev) => ({ ...prev, [produtoIdNum]: [] }));
          }
        } finally {
          if (active) {
            setLoadingBatchesFor((prev) => ({
              ...prev,
              [produtoIdNum]: false,
            }));
          }
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const loadBatchesIfNeeded = async (produtoIdNum: number) => {
    if (
      Number.isNaN(produtoIdNum) ||
      produtoIdNum <= 0 ||
      batchesByProduct[produtoIdNum] !== undefined
    ) {
      return;
    }
    setLoadingBatchesFor((prev) => ({ ...prev, [produtoIdNum]: true }));
    try {
      const batches = await listAvailableBatchesForProduct(produtoIdNum);
      setBatchesByProduct((prev) => ({ ...prev, [produtoIdNum]: batches }));
    } catch {
      setBatchesByProduct((prev) => ({ ...prev, [produtoIdNum]: [] }));
    } finally {
      setLoadingBatchesFor((prev) => ({ ...prev, [produtoIdNum]: false }));
    }
  };

  const handleClientSearch = async () => {
    setSearchingClients(true);
    try {
      const found = await listClientsForExit(clientSearch);
      onClientsLoaded(found);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao buscar clientes.',
      );
    } finally {
      setSearchingClients(false);
    }
  };

  const handleProductSearch = async () => {
    setSearchingProducts(true);
    try {
      const found = await listProductsForExit(productSearch);
      onProductsLoaded(found);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao buscar pigmentos.',
      );
    } finally {
      setSearchingProducts(false);
    }
  };

  const handleItemProductChange = (rowKey: string, nextProdutoId: string) => {
    setItens((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey
          ? { ...row, produtoId: nextProdutoId, loteId: '' }
          : row,
      ),
    );
    const parsedId = parseInt(nextProdutoId, 10);
    if (!Number.isNaN(parsedId) && parsedId > 0) {
      void loadBatchesIfNeeded(parsedId);
    }
  };

  const handleItemChange = (
    rowKey: string,
    field: 'loteId' | 'quantidade',
    value: string,
  ) => {
    setItens((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey ? { ...row, [field]: value } : row,
      ),
    );
  };

  const handleAddItem = () => {
    setItens((prev) => [...prev, createEmptyItem(prev.length)]);
  };

  const handleRemoveItem = (rowKey: string) => {
    setItens((prev) =>
      prev.length > 1 ? prev.filter((row) => row.rowKey !== rowKey) : prev,
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const code = codigoPedido.trim();
    if (!code) {
      setErrorMsg('Informe o código do pedido de saída.');
      return;
    }

    const parsedItens: Array<{
      produtoId: number;
      loteId?: number;
      quantidadeSolicitada: number;
    }> = [];

    for (const row of itens) {
      const prodId = parseInt(row.produtoId, 10);
      if (Number.isNaN(prodId) || prodId <= 0) {
        setErrorMsg('Selecione o pigmento em todos os itens da saída.');
        return;
      }
      const qtdKg = parseFloat(row.quantidade.replace(',', '.'));
      if (Number.isNaN(qtdKg) || qtdKg <= 0) {
        setErrorMsg(
          'Informe uma quantidade válida maior que zero (em kg) em todos os itens.',
        );
        return;
      }
      const loteIdNum = row.loteId ? parseInt(row.loteId, 10) : undefined;
      parsedItens.push({
        produtoId: prodId,
        ...(loteIdNum && !Number.isNaN(loteIdNum) ? { loteId: loteIdNum } : {}),
        quantidadeSolicitada: qtdKg,
      });
    }

    const clienteIdNum = selectedClientId
      ? parseInt(selectedClientId, 10)
      : undefined;

    setSubmitting(true);
    try {
      await createExitOrder({
        codigoPedido: code,
        ...(clienteIdNum && !Number.isNaN(clienteIdNum)
          ? { clienteId: clienteIdNum }
          : {}),
        ...(destino.trim() ? { destino: destino.trim() } : {}),
        itens: parsedItens,
      });

      setCodigoPedido(generateOrderCode());
      setSelectedClientId('');
      setDestino('');
      setItens([createEmptyItem(0)]);
      setBatchesByProduct({});
      setSuccessMsg(`Pedido "${code}" criado na fila "A enviar".`);
      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: `Pedido ${code} criado com sucesso!`,
          },
        }),
      );
      await onOrderCreated();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erro ao criar pedido de saída.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Nova Saída"
      subtitle="Monte o pedido selecionando cliente, pigmentos e lote específico (ou FEFO automático)"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && <StateMessage variant="error" message={errorMsg} />}
        {successMsg && <StateMessage variant="success" message={successMsg} />}

        <Input
          id="exit-codigo-pedido"
          label="Código do Pedido"
          value={codigoPedido}
          onChange={(e) => setCodigoPedido(e.target.value)}
          required
        />

        {/* Cliente opcional */}
        <div className="space-y-2 rounded-xl border border-border bg-subtle p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                id="exit-client-search"
                label="Filtrar cliente por nome"
                placeholder="Ex.: Tintas Fortal..."
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={searchingClients}
              onClick={() => void handleClientSearch()}
              className="min-h-11 shrink-0"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Filtrar
            </Button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="exit-client-select"
              className="block text-sm font-medium text-ink"
            >
              Cliente (opcional)
            </label>
            <select
              id="exit-client-select"
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <option value="">Sem cliente vinculado</option>
              {clients.map((client) => (
                <option key={client.id} value={String(client.id)}>
                  {client.nome}
                  {client.cidade ? ` — ${client.cidade}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          id="exit-destino"
          label="Destino (opcional)"
          placeholder="Ex.: Fortaleza - CE / Obra Centro"
          value={destino}
          onChange={(e) => setDestino(e.target.value)}
        />

        {/* Filtro rápido para a lista de pigmentos */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Input
              id="exit-product-search"
              label="Filtrar pigmentos por nome ou SKU"
              placeholder="Ex.: Pigmento Azul..."
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={searchingProducts}
            onClick={() => void handleProductSearch()}
            className="min-h-11 shrink-0"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Filtrar
          </Button>
        </div>

        {/* Múltiplos itens */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">
              Pigmentos da Saída ({itens.length})
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddItem}
              className="min-h-11"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Adicionar pigmento
            </Button>
          </div>

          {itens.map((row, index) => {
            const prodIdNum = parseInt(row.produtoId, 10);
            const availableBatches =
              !Number.isNaN(prodIdNum) && prodIdNum > 0
                ? (batchesByProduct[prodIdNum] ?? [])
                : [];
            const isLoadingBatches =
              !Number.isNaN(prodIdNum) && prodIdNum > 0
                ? Boolean(loadingBatchesFor[prodIdNum])
                : false;

            return (
              <div
                key={row.rowKey}
                className="space-y-3 rounded-xl border border-border bg-subtle p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Item {index + 1}
                  </span>
                  {itens.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveItem(row.rowKey)}
                      aria-label={`Remover item ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
                      Remover
                    </Button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`exit-item-product-${index}`}
                    className="block text-sm font-medium text-ink"
                  >
                    Pigmento {index + 1}
                  </label>
                  <select
                    id={`exit-item-product-${index}`}
                    required
                    disabled={loadingCatalog}
                    value={row.produtoId}
                    onChange={(e) =>
                      handleItemProductChange(row.rowKey, e.target.value)
                    }
                    className="min-h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <option value="">Selecione um pigmento</option>
                    {products.map((prod) => (
                      <option key={prod.id} value={String(prod.id)}>
                        {prod.descricao} ({prod.sku}) — Saldo:{' '}
                        {formatKg(prod.saldoTotal)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`exit-item-batch-${index}`}
                      className="block text-sm font-medium text-ink"
                    >
                      Lote {index + 1} (opcional)
                    </label>
                    <select
                      id={`exit-item-batch-${index}`}
                      value={row.loteId}
                      disabled={!row.produtoId || isLoadingBatches}
                      onChange={(e) =>
                        handleItemChange(row.rowKey, 'loteId', e.target.value)
                      }
                      className="min-h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <option value="">
                        {isLoadingBatches
                          ? 'Carregando lotes...'
                          : 'Automático (FEFO)'}
                      </option>
                      {availableBatches.map((batch) => (
                        <option key={batch.id} value={String(batch.id)}>
                          {batch.numeroLote} — {formatKg(batch.quantidade)} (
                          {formatExpiryShort(batch.validade)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <Input
                    id={`exit-item-qty-${index}`}
                    label={`Quantidade ${index + 1} (kg)`}
                    type="number"
                    step="0.001"
                    min="0.001"
                    placeholder="Ex.: 2.5"
                    value={row.quantidade}
                    onChange={(e) =>
                      handleItemChange(row.rowKey, 'quantidade', e.target.value)
                    }
                    required
                  />
                </div>
              </div>
            );
          })}
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          className="w-full"
        >
          Criar Pedido de Saída
        </Button>
      </form>
    </Card>
  );
}
