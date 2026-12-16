'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { RequestAdjustmentCard } from '@/components/adjustments/RequestAdjustmentCard';
import { ApprovalsQueueCard } from '@/components/adjustments/ApprovalsQueueCard';
import {
  approveAdjustment,
  listAdjustments,
  type AdjustmentRecord,
  type AdjustmentStatus,
} from '@/services/adjustments.service';

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function getCurrentUserIdSnapshot(): number | null {
  const user = getUser();
  return typeof user?.id === 'number' ? user.id : null;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export default function AdjustmentsPage() {
  const router = useRouter();
  const canApproveAdjustments = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );
  const currentUserId = React.useSyncExternalStore(
    subscribeStorage,
    getCurrentUserIdSnapshot,
    () => null,
  );

  const [activeStatus, setActiveStatus] =
    React.useState<AdjustmentStatus>('PENDENTE');
  const [adjustments, setAdjustments] = React.useState<AdjustmentRecord[]>([]);
  const [loadingQueue, setLoadingQueue] = React.useState(true);
  const [queueError, setQueueError] = React.useState<string | null>(null);

  const [processingId, setProcessingId] = React.useState<number | null>(null);
  const [actionError, setActionError] = React.useState('');
  const [actionSuccess, setActionSuccess] = React.useState('');

  const loadAdjustments = React.useCallback(async (status: AdjustmentStatus) => {
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const data = await listAdjustments(status);
      setAdjustments(data);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao carregar fila de ajustes.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setQueueError(msg);
      }
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    if (!canApproveAdjustments) {
      return;
    }

    let active = true;
    const syncQueue = async () => {
      try {
        const data = await listAdjustments(activeStatus);
        if (active) {
          setAdjustments(data);
          setQueueError(null);
        }
      } catch (error: unknown) {
        const msg = getErrorMessage(
          error,
          'Erro ao carregar fila de ajustes.',
        );
        if (
          active &&
          msg !== 'Sessão expirada' &&
          msg !== 'Rate limit atingido'
        ) {
          setQueueError(msg);
        }
      } finally {
        if (active) {
          setLoadingQueue(false);
        }
      }
    };

    void syncQueue();

    return () => {
      active = false;
    };
  }, [activeStatus, canApproveAdjustments, router]);

  const handleStatusChange = React.useCallback((nextStatus: AdjustmentStatus) => {
    setLoadingQueue(true);
    setQueueError(null);
    setActionError('');
    setActionSuccess('');
    setActiveStatus(nextStatus);
  }, []);

  const handleDecision = React.useCallback(
    async (ajusteId: number, aprovado: boolean) => {
      setActionError('');
      setActionSuccess('');
      setProcessingId(ajusteId);

      try {
        const response = await approveAdjustment(ajusteId, aprovado);
        const msg =
          response.message ||
          (aprovado
            ? `Ajuste #${ajusteId} aprovado com sucesso.`
            : `Ajuste #${ajusteId} rejeitado com sucesso.`);

        setActionSuccess(msg);
        window.dispatchEvent(
          new CustomEvent('custom-toast', {
            detail: { type: 'success', message: msg },
          }),
        );

        await loadAdjustments(activeStatus);
      } catch (error: unknown) {
        const msg = getErrorMessage(
          error,
          'Erro ao processar decisão do ajuste.',
        );
        if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
          setActionError(msg);
        }
      } finally {
        setProcessingId(null);
      }
    },
    [activeStatus, loadAdjustments],
  );

  return (
    <AppShell title="Ajustes & Aprovações">
      {canApproveAdjustments ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <RequestAdjustmentCard
              onAdjustmentRequested={() => loadAdjustments(activeStatus)}
            />
          </div>

          <div className="lg:col-span-7">
            <ApprovalsQueueCard
              adjustments={adjustments}
              activeStatus={activeStatus}
              currentUserId={currentUserId}
              loading={loadingQueue}
              error={queueError}
              processingId={processingId}
              actionError={actionError}
              actionSuccess={actionSuccess}
              onStatusChange={handleStatusChange}
              onRefresh={() => loadAdjustments(activeStatus)}
              onDecision={handleDecision}
            />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl">
          <RequestAdjustmentCard />
        </div>
      )}
    </AppShell>
  );
}
