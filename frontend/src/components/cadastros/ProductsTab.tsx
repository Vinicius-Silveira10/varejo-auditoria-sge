'use client';

import * as React from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { hasRole } from '@/lib/auth';
import {
  createProduct,
  disableProduct,
  formatKg,
  listProducts,
  type ProductCatalogItem,
  type ThermalZone,
} from '@/services/cadastros.service';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

function notifyToast(type: 'success' | 'error', message: string) {
  window.dispatchEvent(
    new CustomEvent('custom-toast', { detail: { type, message } }),
  );
}

export function ProductsTab() {
  const canManageProducts = hasRole('GESTOR', 'ADMIN');
  const [items, setItems] = React.useState<ProductCatalogItem[]>([]);
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [listError, setListError] = React.useState('');
  const [disablingId, setDisablingId] = React.useState<number | null>(null);
  const [actionError, setActionError] = React.useState('');

  // Formulário de cadastro rápido
  const [sku, setSku] = React.useState('');
  const [descricao, setDescricao] = React.useState('');
  const [categoria, setCategoria] = React.useState('');
  const [estoqueMinimo, setEstoqueMinimo] = React.useState('');
  const [tipoZonaRequerida, setTipoZonaRequerida] =
    React.useState<ThermalZone>('SECO');
  const [perecivel, setPerecivel] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState('');
  const [formSuccess, setFormSuccess] = React.useState('');

  const fetchProducts = React.useCallback(async (query: string) => {
    setLoading(true);
    setListError('');
    try {
      const res = await listProducts(query);
      setItems(res.data);
    } catch (err: unknown) {
      setListError(
        err instanceof Error ? err.message : 'Erro ao carregar produtos.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await listProducts('');
        if (active) setItems(res.data);
      } catch (err: unknown) {
        if (active) {
          setListError(
            err instanceof Error ? err.message : 'Erro ao carregar produtos.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchProducts(search);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const parsedMin =
      estoqueMinimo.trim() !== ''
        ? parseFloat(estoqueMinimo.replace(',', '.'))
        : undefined;
    if (parsedMin !== undefined && (Number.isNaN(parsedMin) || parsedMin < 0)) {
      setFormError('Estoque mínimo deve ser um número válido em kg (>= 0).');
      return;
    }

    setSaving(true);
    try {
      await createProduct({
        sku: sku.trim(),
        descricao: descricao.trim(),
        categoria: categoria.trim(),
        perecivel,
        tipoZonaRequerida,
        ...(parsedMin !== undefined ? { estoqueMinimo: parsedMin } : {}),
      });
      setSku('');
      setDescricao('');
      setCategoria('');
      setEstoqueMinimo('');
      setTipoZonaRequerida('SECO');
      setPerecivel(false);
      setFormSuccess('Produto cadastrado com sucesso.');
      notifyToast('success', 'Produto cadastrado com sucesso!');
      await fetchProducts(search);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao cadastrar produto.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDisable = async (product: ProductCatalogItem) => {
    setActionError('');
    setDisablingId(product.id);
    try {
      await disableProduct(product.id);
      notifyToast('success', `Produto "${product.descricao}" desativado.`);
      await fetchProducts(search);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao desativar produto.',
      );
    } finally {
      setDisablingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <Card
          title="Produtos (Pigmentos)"
          subtitle="Busque por nome, SKU ou categoria e acompanhe o saldo em kg"
          action={
            <div className="flex items-center gap-2">
              <Badge variant="info">{items.length}</Badge>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void fetchProducts(search)}
                loading={loading}
                aria-label="Atualizar lista de produtos"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          }
        >
          <form
            onSubmit={handleSearchSubmit}
            className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <Input
                id="products-search"
                label="Buscar produto"
                placeholder="Ex.: Pigmento Azul, PIG-01..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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

          {actionError && (
            <div className="mb-4">
              <StateMessage variant="error" message={actionError} />
            </div>
          )}

          {loading ? (
            <StateMessage variant="loading" message="Carregando produtos..." />
          ) : listError ? (
            <StateMessage
              variant="error"
              title="Não foi possível carregar os produtos"
              message={listError}
              actionLabel="Tentar novamente"
              onAction={() => void fetchProducts(search)}
            />
          ) : items.length === 0 ? (
            <StateMessage
              variant="empty"
              title="Nenhum produto encontrado"
              message="Cadastre o primeiro pigmento ao lado ou ajuste o termo de busca."
            />
          ) : (
            <ul className="divide-y divide-border">
              {items.map((product) => (
                <li
                  key={product.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-ink">
                        {product.descricao}
                      </p>
                      <Badge variant="info">{product.tipoZonaRequerida}</Badge>
                      {product.estoqueBaixo && (
                        <Badge variant="warning">Estoque baixo</Badge>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      SKU: <span className="font-medium">{product.sku}</span> ·{' '}
                      {product.categoria} · Mínimo:{' '}
                      <span className="tabular-nums">
                        {formatKg(product.estoqueMinimo ?? 5)}
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="text-sm font-semibold text-ink tabular-nums">
                      {formatKg(product.saldoTotal)}
                    </span>
                    {canManageProducts && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        loading={disablingId === product.id}
                        onClick={() => void handleDisable(product)}
                      >
                        Desativar
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="lg:col-span-5">
        {canManageProducts ? (
          <Card
            title="Cadastrar Produto"
            subtitle="Adicione um novo pigmento ou insumo ao catálogo"
          >
            <form onSubmit={handleCreate} className="space-y-4">
              {formError && <StateMessage variant="error" message={formError} />}
              {formSuccess && (
                <StateMessage variant="success" message={formSuccess} />
              )}

              <Input
                id="product-sku"
                label="SKU"
                placeholder="Ex.: PIG-AZUL-01"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                required
              />

              <Input
                id="product-descricao"
                label="Descrição"
                placeholder="Ex.: Pigmento Azul Ultramar"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                required
              />

              <Input
                id="product-categoria"
                label="Categoria"
                placeholder="Ex.: Pigmentos"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                required
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  id="product-estoque-minimo"
                  label="Estoque mínimo (kg)"
                  type="number"
                  step="0.001"
                  min="0"
                  placeholder="5"
                  hint="Padrão: 5 kg"
                  value={estoqueMinimo}
                  onChange={(e) => setEstoqueMinimo(e.target.value)}
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="product-zona"
                    className="block text-sm font-medium text-ink"
                  >
                    Zona Térmica
                  </label>
                  <select
                    id="product-zona"
                    value={tipoZonaRequerida}
                    onChange={(e) =>
                      setTipoZonaRequerida(e.target.value as ThermalZone)
                    }
                    className="min-h-11 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    <option value="SECO">SECO</option>
                    <option value="REFRIGERADO">REFRIGERADO</option>
                    <option value="CONGELADO">CONGELADO</option>
                  </select>
                </div>
              </div>

              <label
                htmlFor="product-perecivel"
                className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink"
              >
                <input
                  id="product-perecivel"
                  type="checkbox"
                  checked={perecivel}
                  onChange={(e) => setPerecivel(e.target.checked)}
                  className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
                />
                <span>Produto perecível</span>
              </label>

              <Button
                type="submit"
                variant="primary"
                loading={saving}
                className="w-full"
              >
                Cadastrar Produto
              </Button>
            </form>
          </Card>
        ) : (
          <Card
            title="Cadastrar Produto"
            subtitle="Gerenciamento de catálogo restrito a Gestor ou Admin"
          >
            <StateMessage
              variant="empty"
              title="Perfil Operador"
              message="O cadastro e a desativação de produtos requerem perfil GESTOR ou ADMIN. Você pode consultar o catálogo e os saldos ao lado."
            />
          </Card>
        )}
      </div>
    </div>
  );
}
