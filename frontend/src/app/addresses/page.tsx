'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import { AppShell } from '@/components/layout/AppShell';
import {
  CapacityAlertsCard,
  type CapacityThreshold,
} from '@/components/addresses/CapacityAlertsCard';
import { SuggestAddressesCard } from '@/components/addresses/SuggestAddressesCard';
import { RegisterAddressCard } from '@/components/addresses/RegisterAddressCard';
import { DisableAddressCard } from '@/components/addresses/DisableAddressCard';
import {
  disableAddress,
  getCapacityAlerts,
  type CapacityAlert,
} from '@/services/addresses.service';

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

export default function AddressesPage() {
  const router = useRouter();
  const canManageAddresses = React.useSyncExternalStore(
    subscribeStorage,
    () => hasRole('GESTOR', 'ADMIN'),
    () => false,
  );

  const [threshold, setThreshold] = React.useState<CapacityThreshold>(0.9);
  const [alerts, setAlerts] = React.useState<CapacityAlert[]>([]);
  const [loadingAlerts, setLoadingAlerts] = React.useState(true);
  const [alertsError, setAlertsError] = React.useState<string | null>(null);

  const [disablingId, setDisablingId] = React.useState<number | null>(null);
  const [inlineDisableError, setInlineDisableError] = React.useState('');
  const [inlineDisableSuccess, setInlineDisableSuccess] = React.useState('');
  const [directDisableError, setDirectDisableError] = React.useState('');
  const [directDisableSuccess, setDirectDisableSuccess] = React.useState('');

  const loadAlerts = React.useCallback(async (nextThreshold: CapacityThreshold) => {
    setLoadingAlerts(true);
    setAlertsError(null);
    try {
      const data = await getCapacityAlerts(nextThreshold);
      setAlerts(data);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao carregar alertas de capacidade.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setAlertsError(msg);
      }
    } finally {
      setLoadingAlerts(false);
    }
  }, []);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    if (!canManageAddresses) {
      return;
    }

    let active = true;
    const syncAlerts = async () => {
      try {
        const data = await getCapacityAlerts(threshold);
        if (active) {
          setAlerts(data);
          setAlertsError(null);
        }
      } catch (error: unknown) {
        const msg = getErrorMessage(
          error,
          'Erro ao carregar alertas de capacidade.',
        );
        if (
          active &&
          msg !== 'Sessão expirada' &&
          msg !== 'Rate limit atingido'
        ) {
          setAlertsError(msg);
        }
      } finally {
        if (active) {
          setLoadingAlerts(false);
        }
      }
    };

    void syncAlerts();

    return () => {
      active = false;
    };
  }, [canManageAddresses, router, threshold]);

  const handleThresholdChange = React.useCallback(
    (next: CapacityThreshold) => {
      setLoadingAlerts(true);
      setAlertsError(null);
      setThreshold(next);
    },
    [],
  );

  const handleDisableInline = React.useCallback(
    async (id: number) => {
      setInlineDisableError('');
      setInlineDisableSuccess('');
      setDisablingId(id);

      try {
        const response = await disableAddress(id);
        const msg = response.message || 'Endereço desativado com sucesso.';
        setInlineDisableSuccess(msg);
        window.dispatchEvent(
          new CustomEvent('custom-toast', {
            detail: { type: 'success', message: msg },
          }),
        );
        await loadAlerts(threshold);
      } catch (error: unknown) {
        const msg = getErrorMessage(error, 'Erro ao desativar endereço.');
        if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
          setInlineDisableError(msg);
        }
      } finally {
        setDisablingId(null);
      }
    },
    [loadAlerts, threshold],
  );

  const handleDisableDirect = React.useCallback(
    async (id: number) => {
      setDirectDisableError('');
      setDirectDisableSuccess('');
      setDisablingId(id);

      try {
        const response = await disableAddress(id);
        const msg = response.message || 'Endereço desativado com sucesso.';
        setDirectDisableSuccess(msg);
        window.dispatchEvent(
          new CustomEvent('custom-toast', {
            detail: { type: 'success', message: msg },
          }),
        );
        await loadAlerts(threshold);
      } catch (error: unknown) {
        const msg = getErrorMessage(error, 'Erro ao desativar endereço.');
        if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
          setDirectDisableError(msg);
        }
      } finally {
        setDisablingId(null);
      }
    },
    [loadAlerts, threshold],
  );

  return (
    <AppShell title="Endereços">
      {canManageAddresses ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <CapacityAlertsCard
              alerts={alerts}
              threshold={threshold}
              loading={loadingAlerts}
              error={alertsError}
              disablingId={disablingId}
              actionError={inlineDisableError}
              actionSuccess={inlineDisableSuccess}
              onThresholdChange={handleThresholdChange}
              onRefresh={() => loadAlerts(threshold)}
              onDisableAddress={handleDisableInline}
            />
            <SuggestAddressesCard />
          </div>

          <div className="space-y-6 lg:col-span-5">
            <RegisterAddressCard
              onAddressRegistered={() => loadAlerts(threshold)}
            />
            <DisableAddressCard
              disabling={disablingId !== null}
              errorMsg={directDisableError}
              successMsg={directDisableSuccess}
              onDisableById={handleDisableDirect}
            />
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-3xl">
          <SuggestAddressesCard />
        </div>
      )}
    </AppShell>
  );
}
