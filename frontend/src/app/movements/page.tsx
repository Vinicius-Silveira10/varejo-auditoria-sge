'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { RegisterMovementForm } from '@/components/movements/RegisterMovementForm';
import { BatchMovementsHistoryCard } from '@/components/movements/BatchMovementsHistoryCard';
import {
  fetchBatchMovements,
  type MovementRecord,
} from '@/services/movements.service';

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

export default function MovementsPage() {
  const router = useRouter();
  const canViewHistory = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );

  const [historyQuery, setHistoryQuery] = React.useState('');
  const [consultedLoteId, setConsultedLoteId] = React.useState<number | null>(
    null,
  );
  const [movements, setMovements] = React.useState<MovementRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = React.useState(false);
  const [historyError, setHistoryError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
    }
  }, [router]);

  const loadHistoryForLote = React.useCallback(async (loteId: number) => {
    setConsultedLoteId(loteId);
    setLoadingHistory(true);
    setHistoryError(null);

    try {
      const data = await fetchBatchMovements(loteId);
      setMovements(data);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao consultar histórico do lote.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setHistoryError(msg);
      }
      setMovements([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const handleMovementRegistered = React.useCallback(
    async (movedLoteId: number) => {
      if (canViewHistory && consultedLoteId === movedLoteId) {
        await loadHistoryForLote(movedLoteId);
      }
    },
    [canViewHistory, consultedLoteId, loadHistoryForLote],
  );

  const handleRetryHistory = React.useCallback(async () => {
    if (consultedLoteId !== null) {
      await loadHistoryForLote(consultedLoteId);
    }
  }, [consultedLoteId, loadHistoryForLote]);

  return (
    <AppShell title="Movimentações">
      {canViewHistory ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <RegisterMovementForm
              onMovementRegistered={handleMovementRegistered}
            />
          </div>

          <div className="lg:col-span-5">
            <BatchMovementsHistoryCard
              queryLoteId={historyQuery}
              consultedLoteId={consultedLoteId}
              movements={movements}
              loading={loadingHistory}
              error={historyError}
              onQueryChange={setHistoryQuery}
              onConsult={loadHistoryForLote}
              onRetry={handleRetryHistory}
            />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl">
          <RegisterMovementForm
            onMovementRegistered={handleMovementRegistered}
          />
        </div>
      )}
    </AppShell>
  );
}
