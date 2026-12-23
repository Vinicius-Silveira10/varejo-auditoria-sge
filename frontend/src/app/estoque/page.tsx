'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import {
  listProductBatches,
  listStockProducts,
  type StockBatchItem,
  type StockProductItem,
} from '@/services/estoque.service';
import { AppShell } from '@/components/layout/AppShell';
import { StockProductsList } from '@/components/estoque/StockProductsList';
import { ProductBatchesPanel } from '@/components/estoque/ProductBatchesPanel';

export default function EstoquePage() {
  const router = useRouter();
  const [authorized] = React.useState<boolean>(() => Boolean(getUser()));

  const [products, setProducts] = React.useState<StockProductItem[]>([]);
  const [search, setSearch] = React.useState('');
  const [appliedSearch, setAppliedSearch] = React.useState('');
  const [lowStockOnly, setLowStockOnly] = React.useState(false);
  const [loadingProducts, setLoadingProducts] = React.useState(true);
  const [productsError, setProductsError] = React.useState('');

  const [selectedProduct, setSelectedProduct] =
    React.useState<StockProductItem | null>(null);
  const [batches, setBatches] = React.useState<StockBatchItem[]>([]);
  const [showZeroBalance, setShowZeroBalance] = React.useState(false);
  const [loadingBatches, setLoadingBatches] = React.useState(false);
  const [batchesError, setBatchesError] = React.useState('');
  const requestIdRef = React.useRef(0);

  React.useEffect(() => {
    if (!authorized) {
      router.push('/login');
    }
  }, [authorized, router]);

  const fetchProducts = React.useCallback(
    async (query: string, lowStock: boolean) => {
      setLoadingProducts(true);
      setProductsError('');
      try {
        const res = await listStockProducts({
          search: query,
          lowStock,
        });
        setProducts(res.data);
      } catch (err: unknown) {
        setProductsError(
          err instanceof Error ? err.message : 'Erro ao carregar estoque.',
        );
      } finally {
        setLoadingProducts(false);
      }
    },
    [],
  );

  const fetchBatches = React.useCallback(
    async (produtoId: number, includeZero: boolean) => {
      const requestId = ++requestIdRef.current;
      setLoadingBatches(true);
      setBatchesError('');
      try {
        const res = await listProductBatches({
          produtoId,
          onlyAvailable: !includeZero,
        });
        if (requestId !== requestIdRef.current) return;
        setBatches(res.data);
      } catch (err: unknown) {
        if (requestId !== requestIdRef.current) return;
        setBatchesError(
          err instanceof Error ? err.message : 'Erro ao carregar lotes.',
        );
      } finally {
        if (requestId === requestIdRef.current) {
          setLoadingBatches(false);
        }
      }
    },
    [],
  );

  React.useEffect(() => {
    if (!authorized) return;
    let active = true;
    void (async () => {
      try {
        const res = await listStockProducts({
          search: appliedSearch,
          lowStock: lowStockOnly,
        });
        if (active) setProducts(res.data);
      } catch (err: unknown) {
        if (active) {
          setProductsError(
            err instanceof Error ? err.message : 'Erro ao carregar estoque.',
          );
        }
      } finally {
        if (active) setLoadingProducts(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authorized, appliedSearch, lowStockOnly]);

  const handleSearchSubmit = () => {
    setLoadingProducts(true);
    setProductsError('');
    setAppliedSearch(search);
  };

  const handleToggleLowStock = () => {
    setLoadingProducts(true);
    setProductsError('');
    setLowStockOnly((prev) => !prev);
  };

  const handleRefresh = () => {
    void fetchProducts(appliedSearch, lowStockOnly);
    if (selectedProduct) {
      void fetchBatches(selectedProduct.id, showZeroBalance);
    }
  };

  const handleSelectProduct = (product: StockProductItem) => {
    setSelectedProduct(product);
    void fetchBatches(product.id, showZeroBalance);
  };

  const handleToggleShowZeroBalance = () => {
    const next = !showZeroBalance;
    setShowZeroBalance(next);
    if (selectedProduct) {
      void fetchBatches(selectedProduct.id, next);
    }
  };

  if (!authorized) {
    return null;
  }

  return (
    <AppShell title="Estoque">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <StockProductsList
            products={products}
            selectedProductId={selectedProduct?.id ?? null}
            search={search}
            lowStockOnly={lowStockOnly}
            loading={loadingProducts}
            error={productsError}
            onSearchChange={setSearch}
            onSearchSubmit={handleSearchSubmit}
            onToggleLowStock={handleToggleLowStock}
            onRefresh={handleRefresh}
            onSelectProduct={handleSelectProduct}
          />
        </div>

        <div className="lg:col-span-5">
          <ProductBatchesPanel
            selectedProduct={selectedProduct}
            batches={batches}
            showZeroBalance={showZeroBalance}
            loading={loadingBatches}
            error={batchesError}
            onToggleShowZeroBalance={handleToggleShowZeroBalance}
            onRetry={() => {
              if (selectedProduct) {
                void fetchBatches(selectedProduct.id, showZeroBalance);
              }
            }}
          />
        </div>
      </div>
    </AppShell>
  );
}
