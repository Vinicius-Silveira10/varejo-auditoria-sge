'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import {
  listClientsForExit,
  listExitOrders,
  listProductsForExit,
  type ClientItem,
  type ExitOrder,
  type ExitOrderStatus,
  type ProductCatalogItem,
} from '@/services/saidas.service';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import { NewExitOrderCard } from '@/components/saidas/NewExitOrderCard';
import { ExitOrdersQueueCard } from '@/components/saidas/ExitOrdersQueueCard';

export default function SaidasPage() {
  const router = useRouter();
  const [authorized] = React.useState<boolean>(() => Boolean(getUser()));
  const [canCreateOrder] = React.useState<boolean>(() =>
    hasRole('GESTOR', 'ADMIN'),
  );

  const [clients, setClients] = React.useState<ClientItem[]>([]);
  const [products, setProducts] = React.useState<ProductCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = React.useState(true);

  const [activeStatus, setActiveStatus] =
    React.useState<ExitOrderStatus>('PENDENTE');
  const [orders, setOrders] = React.useState<ExitOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = React.useState(true);
  const [ordersError, setOrdersError] = React.useState('');
  const [batchesRefreshKey, setBatchesRefreshKey] = React.useState(0);

  React.useEffect(() => {
    if (!authorized) {
      router.push('/login');
    }
  }, [authorized, router]);

  const fetchOrders = React.useCallback(async (status: ExitOrderStatus) => {
    setLoadingOrders(true);
    setOrdersError('');
    try {
      const data = await listExitOrders(status);
      setOrders(data);
    } catch (err: unknown) {
      setOrdersError(
        err instanceof Error
          ? err.message
          : 'Erro ao carregar pedidos de saída.',
      );
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  React.useEffect(() => {
    if (!authorized) return;
    let active = true;
    void (async () => {
      const [clientsRes, productsRes] = await Promise.allSettled([
        canCreateOrder ? listClientsForExit() : Promise.resolve([]),
        canCreateOrder ? listProductsForExit() : Promise.resolve([]),
      ]);
      if (!active) return;
      if (clientsRes.status === 'fulfilled') setClients(clientsRes.value);
      if (productsRes.status === 'fulfilled') setProducts(productsRes.value);
      setLoadingCatalog(false);
    })();
    return () => {
      active = false;
    };
  }, [authorized, canCreateOrder]);

  React.useEffect(() => {
    if (!authorized) return;
    let active = true;
    void (async () => {
      try {
        const data = await listExitOrders(activeStatus);
        if (active) setOrders(data);
      } catch (err: unknown) {
        if (active) {
          setOrdersError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar pedidos de saída.',
          );
        }
      } finally {
        if (active) setLoadingOrders(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [authorized, activeStatus]);

  const handleStatusChange = (nextStatus: ExitOrderStatus) => {
    setLoadingOrders(true);
    setOrdersError('');
    setActiveStatus(nextStatus);
  };

  const handleOrderChanged = React.useCallback(async () => {
    setBatchesRefreshKey((prev) => prev + 1);
    await fetchOrders(activeStatus);
  }, [activeStatus, fetchOrders]);

  if (!authorized) {
    return null;
  }

  return (
    <AppShell title="Saídas">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          {canCreateOrder ? (
            <NewExitOrderCard
              clients={clients}
              products={products}
              loadingCatalog={loadingCatalog}
              refreshKey={batchesRefreshKey}
              onClientsLoaded={setClients}
              onProductsLoaded={setProducts}
              onOrderCreated={handleOrderChanged}
            />
          ) : (
            <Card
              title="Nova Saída"
              subtitle="Criação de pedidos restrita a Gestor ou Admin"
            >
              <StateMessage
                variant="empty"
                title="Perfil Operador"
                message="A criação de novos pedidos de saída requer perfil GESTOR ou ADMIN. Você pode acompanhar e marcar os pedidos pendentes como enviados na fila ao lado."
              />
            </Card>
          )}
        </div>

        <div className="lg:col-span-7">
          <ExitOrdersQueueCard
            activeStatus={activeStatus}
            orders={orders}
            loading={loadingOrders}
            error={ordersError}
            onStatusChange={handleStatusChange}
            onRefresh={() => void fetchOrders(activeStatus)}
            onOrderMutated={handleOrderChanged}
          />
        </div>
      </div>
    </AppShell>
  );
}
