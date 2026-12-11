'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { io, type Socket } from 'socket.io-client';
import { API_URL, getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import { ReceiveBatchForm } from '@/components/receiving/ReceiveBatchForm';
import { NfeXmlImportCard } from '@/components/receiving/NfeXmlImportCard';
import { PendingPutawayPanel } from '@/components/receiving/PendingPutawayPanel';
import {
  fetchPendingPutawayBatches,
  type PendingPutawayBatch,
} from '@/services/receiving.service';

function subscribeStorage(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

export default function ReceiveBatchPage() {
  const router = useRouter();
  const canImportNfe = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );
  const [notaFiscalId, setNotaFiscalId] = React.useState('');

  const [pendingBatches, setPendingBatches] = React.useState<
    PendingPutawayBatch[]
  >([]);
  const [loadingPending, setLoadingPending] = React.useState(true);
  const [pendingError, setPendingError] = React.useState<string | null>(null);
  const [wsConnected, setWsConnected] = React.useState(false);

  const loadPendingBatches = React.useCallback(async () => {
    setLoadingPending(true);
    setPendingError(null);
    try {
      const data = await fetchPendingPutawayBatches();
      setPendingBatches(data);
    } catch (error: unknown) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : 'Erro ao carregar lotes pendentes.';
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setPendingError(msg);
      }
    } finally {
      setLoadingPending(false);
    }
  }, []);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    let active = true;
    const syncPending = async () => {
      try {
        const data = await fetchPendingPutawayBatches();
        if (active) {
          setPendingBatches(data);
          setPendingError(null);
        }
      } catch (error: unknown) {
        const msg =
          error instanceof Error && error.message
            ? error.message
            : 'Erro ao carregar lotes pendentes.';
        if (
          active &&
          msg !== 'Sessão expirada' &&
          msg !== 'Rate limit atingido'
        ) {
          setPendingError(msg);
        }
      } finally {
        if (active) {
          setLoadingPending(false);
        }
      }
    };

    void syncPending();

    const socket: Socket = io(API_URL, {
      withCredentials: true,
    });

    socket.on('connect', () => {
      setWsConnected(true);
    });

    socket.on('disconnect', () => {
      setWsConnected(false);
    });

    socket.on('dashboard:update', (payload: { type?: string } | undefined) => {
      if (payload?.type === 'batch:received') {
        window.dispatchEvent(
          new CustomEvent('custom-toast', {
            detail: {
              type: 'success',
              message: 'Lote confirmado e atualizado em tempo real!',
            },
          }),
        );
        void loadPendingBatches();
      }
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [loadPendingBatches, router]);

  return (
    <AppShell title="Recebimento">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <ReceiveBatchForm
            notaFiscalId={notaFiscalId}
            onNotaFiscalIdChange={setNotaFiscalId}
            onBatchReceived={loadPendingBatches}
          />

          {canImportNfe && (
            <NfeXmlImportCard
              onUseNotaFiscalId={(id) => setNotaFiscalId(String(id))}
              onNfeProcessed={loadPendingBatches}
            />
          )}
        </div>

        <div className="lg:col-span-5">
          <PendingPutawayPanel
            batches={pendingBatches}
            loading={loadingPending}
            error={pendingError}
            wsConnected={wsConnected}
            onRefresh={loadPendingBatches}
          />
        </div>
      </div>
    </AppShell>
  );
}
