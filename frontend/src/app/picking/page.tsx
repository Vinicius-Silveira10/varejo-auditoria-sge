'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { OrdersQueue } from '@/components/picking/OrdersQueue';
import { PickingExecutionPanel } from '@/components/picking/PickingExecutionPanel';
import { CreateOrderCard } from '@/components/picking/CreateOrderCard';
import {
  closeOrder,
  fetchOrders,
  pickOrder,
  verifyOrder,
  type Order,
  type OrderStatus,
} from '@/services/picking.service';

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export default function PickingPage() {
  const router = useRouter();
  const canCreateOrder = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );

  const [activeStatus, setActiveStatus] =
    React.useState<OrderStatus>('PENDENTE');
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = React.useState(true);
  const [ordersError, setOrdersError] = React.useState<string | null>(null);

  const [selectedOrder, setSelectedOrder] = React.useState<Order | null>(null);
  const [conferente1Id, setConferente1Id] = React.useState('');
  const [conferente2Id, setConferente2Id] = React.useState('');
  const [pickingInProgress, setPickingInProgress] = React.useState(false);
  const [verifyingInProgress, setVerifyingInProgress] = React.useState(false);
  const [closingInProgress, setClosingInProgress] = React.useState(false);
  const [actionError, setActionError] = React.useState('');

  const loadOrders = React.useCallback(async (status: OrderStatus) => {
    setLoadingOrders(true);
    setOrdersError(null);
    try {
      const data = await fetchOrders(status, 1, 20);
      setOrders(data);
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao carregar fila de pedidos.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setOrdersError(msg);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    let active = true;
    const syncOrders = async () => {
      try {
        const data = await fetchOrders(activeStatus, 1, 20);
        if (active) {
          setOrders(data);
          setOrdersError(null);
        }
      } catch (error: unknown) {
        const msg = getErrorMessage(
          error,
          'Erro ao carregar fila de pedidos.',
        );
        if (
          active &&
          msg !== 'Sessão expirada' &&
          msg !== 'Rate limit atingido'
        ) {
          setOrdersError(msg);
        }
      } finally {
        if (active) {
          setLoadingOrders(false);
        }
      }
    };

    void syncOrders();

    return () => {
      active = false;
    };
  }, [activeStatus, router]);

  const handleStatusChange = React.useCallback((status: OrderStatus) => {
    setLoadingOrders(true);
    setOrdersError(null);
    setActiveStatus(status);
    setSelectedOrder(null);
    setActionError('');
  }, []);

  const handleSelectOrder = React.useCallback((order: Order) => {
    setSelectedOrder(order);
    setConferente1Id('');
    setConferente2Id('');
    setActionError('');
  }, []);

  const handlePickOrder = async () => {
    if (!selectedOrder) return;
    setPickingInProgress(true);
    setActionError('');

    try {
      const response = await pickOrder(selectedOrder.id);
      setSelectedOrder((prev) =>
        prev ? { ...prev, status: 'SEPARACAO' } : prev,
      );
      setConferente1Id('');
      setConferente2Id('');

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: response.message || 'Separação FEFO concluída.',
          },
        }),
      );
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao iniciar separação FEFO.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setActionError(msg);
      }
    } finally {
      setPickingInProgress(false);
    }
  };

  const handleVerifyOrder = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!selectedOrder) return;

    const c1 = Number.parseInt(conferente1Id, 10);
    const c2 = Number.parseInt(conferente2Id, 10);

    if (!conferente1Id.trim() || !conferente2Id.trim() || Number.isNaN(c1) || Number.isNaN(c2) || c1 < 1 || c2 < 1) {
      setActionError('Preencha os IDs válidos dos dois conferentes.');
      return;
    }

    if (c1 === c2) {
      setActionError(
        'RN-EXP-003: Os dois conferentes devem ser distintos.',
      );
      return;
    }

    setVerifyingInProgress(true);
    setActionError('');

    try {
      const response = await verifyOrder(selectedOrder.id, {
        conferente1Id: c1,
        conferente2Id: c2,
      });

      setSelectedOrder((prev) =>
        prev ? { ...prev, status: 'CONFERIDO' } : prev,
      );

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: response.message || 'Dupla conferência concluída.',
          },
        }),
      );
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro na dupla conferência.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setActionError(msg);
      }
    } finally {
      setVerifyingInProgress(false);
    }
  };

  const handleCloseOrder = async () => {
    if (!selectedOrder) return;
    setClosingInProgress(true);
    setActionError('');

    try {
      const response = await closeOrder(selectedOrder.id);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: response.message || 'Pedido expedido com sucesso.',
          },
        }),
      );

      setSelectedOrder(null);
      setConferente1Id('');
      setConferente2Id('');
      await loadOrders(activeStatus);
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao expedir pedido.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setActionError(msg);
      }
    } finally {
      setClosingInProgress(false);
    }
  };

  return (
    <AppShell title="Expedição">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <OrdersQueue
            orders={orders}
            activeStatus={activeStatus}
            selectedOrderId={selectedOrder?.id ?? null}
            loading={loadingOrders}
            error={ordersError}
            onStatusChange={handleStatusChange}
            onRefresh={() => loadOrders(activeStatus)}
            onSelectOrder={handleSelectOrder}
          />

          {canCreateOrder && (
            <CreateOrderCard onOrderCreated={() => loadOrders(activeStatus)} />
          )}
        </div>

        <div className="lg:col-span-5">
          <PickingExecutionPanel
            selectedOrder={selectedOrder}
            conferente1Id={conferente1Id}
            conferente2Id={conferente2Id}
            pickingInProgress={pickingInProgress}
            verifyingInProgress={verifyingInProgress}
            closingInProgress={closingInProgress}
            errorMsg={actionError}
            onConferente1Change={setConferente1Id}
            onConferente2Change={setConferente2Id}
            onPickOrder={handlePickOrder}
            onVerifyOrder={handleVerifyOrder}
            onCloseOrder={handleCloseOrder}
            onClearSelection={() => {
              setSelectedOrder(null);
              setActionError('');
            }}
          />
        </div>
      </div>
    </AppShell>
  );
}
