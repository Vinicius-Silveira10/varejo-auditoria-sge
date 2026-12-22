'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import {
  listAddressesForEntry,
  listPendingDockBatches,
  listProductsForEntry,
  listRecentEntries,
  type AddressCatalogItem,
  type PendingPutawayBatch,
  type ProductCatalogItem,
  type RecentEntryMovement,
} from '@/services/entradas.service';
import { AppShell } from '@/components/layout/AppShell';
import { EntryFormCard } from '@/components/entradas/EntryFormCard';
import { NfeXmlImportCard } from '@/components/entradas/NfeXmlImportCard';
import { PendingDockCard } from '@/components/entradas/PendingDockCard';
import { RecentEntriesCard } from '@/components/entradas/RecentEntriesCard';

export default function EntradasPage() {
  const router = useRouter();
  const [authorized] = React.useState<boolean>(() => Boolean(getUser()));
  const [canImportNfe] = React.useState<boolean>(() =>
    hasRole('GESTOR', 'ADMIN'),
  );

  const [products, setProducts] = React.useState<ProductCatalogItem[]>([]);
  const [addresses, setAddresses] = React.useState<AddressCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = React.useState(true);

  const [pendingBatches, setPendingBatches] = React.useState<
    PendingPutawayBatch[]
  >([]);
  const [loadingPending, setLoadingPending] = React.useState(true);
  const [pendingError, setPendingError] = React.useState('');

  const [recentEntries, setRecentEntries] = React.useState<
    RecentEntryMovement[]
  >([]);
  const [loadingRecent, setLoadingRecent] = React.useState(true);
  const [recentError, setRecentError] = React.useState('');

  React.useEffect(() => {
    if (!authorized) {
      router.push('/login');
    }
  }, [authorized, router]);

  const refreshAll = React.useCallback(async () => {
    setLoadingPending(true);
    setLoadingRecent(true);
    setPendingError('');
    setRecentError('');

    const [prodRes, addrRes, pendRes, recRes] = await Promise.allSettled([
      listProductsForEntry(),
      listAddressesForEntry(),
      listPendingDockBatches(),
      listRecentEntries(10),
    ]);

    if (prodRes.status === 'fulfilled') setProducts(prodRes.value);
    if (addrRes.status === 'fulfilled') setAddresses(addrRes.value);

    if (pendRes.status === 'fulfilled') {
      setPendingBatches(pendRes.value);
    } else {
      setPendingError(
        pendRes.reason instanceof Error
          ? pendRes.reason.message
          : 'Erro ao carregar lotes em doca.',
      );
    }

    if (recRes.status === 'fulfilled') {
      setRecentEntries(recRes.value);
    } else {
      setRecentError(
        recRes.reason instanceof Error
          ? recRes.reason.message
          : 'Erro ao carregar últimas entradas.',
      );
    }

    setLoadingCatalog(false);
    setLoadingPending(false);
    setLoadingRecent(false);
  }, []);

  React.useEffect(() => {
    if (!authorized) return;
    let active = true;
    void (async () => {
      const [prodRes, addrRes, pendRes, recRes] = await Promise.allSettled([
        listProductsForEntry(),
        listAddressesForEntry(),
        listPendingDockBatches(),
        listRecentEntries(10),
      ]);

      if (!active) return;

      if (prodRes.status === 'fulfilled') setProducts(prodRes.value);
      if (addrRes.status === 'fulfilled') setAddresses(addrRes.value);

      if (pendRes.status === 'fulfilled') {
        setPendingBatches(pendRes.value);
      } else {
        setPendingError(
          pendRes.reason instanceof Error
            ? pendRes.reason.message
            : 'Erro ao carregar lotes em doca.',
        );
      }

      if (recRes.status === 'fulfilled') {
        setRecentEntries(recRes.value);
      } else {
        setRecentError(
          recRes.reason instanceof Error
            ? recRes.reason.message
            : 'Erro ao carregar últimas entradas.',
        );
      }

      setLoadingCatalog(false);
      setLoadingPending(false);
      setLoadingRecent(false);
    })();
    return () => {
      active = false;
    };
  }, [authorized]);

  if (!authorized) {
    return null;
  }

  return (
    <AppShell title="Entradas">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <EntryFormCard
            products={products}
            addresses={addresses}
            loadingCatalog={loadingCatalog}
            onProductsLoaded={setProducts}
            onEntryCompleted={refreshAll}
          />

          {canImportNfe && <NfeXmlImportCard onProcessed={refreshAll} />}
        </div>

        <div className="space-y-6 lg:col-span-5">
          <PendingDockCard
            batches={pendingBatches}
            addresses={addresses}
            loading={loadingPending}
            error={pendingError}
            onRefresh={() => void refreshAll()}
            onAllocated={refreshAll}
          />

          <RecentEntriesCard
            entries={recentEntries}
            loading={loadingRecent}
            error={recentError}
            onRetry={() => void refreshAll()}
          />
        </div>
      </div>
    </AppShell>
  );
}
