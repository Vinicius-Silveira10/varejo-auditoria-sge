'use client';

import * as React from 'react';
import { RefreshCw, Search } from 'lucide-react';
import {
  createAddress,
  disableAddress,
  formatKg,
  listAddresses,
  type AddressCatalogItem,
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

function getOccupancyVariant(percent: number): 'info' | 'warning' | 'danger' {
  if (percent > 90) return 'danger';
  if (percent > 80) return 'warning';
  return 'info';
}

function getBarColor(percent: number): string {
  if (percent > 90) return 'bg-danger';
  if (percent > 80) return 'bg-warning';
  return 'bg-brand';
}

export function AddressesTab() {
  const [addresses, setAddresses] = React.useState<AddressCatalogItem[]>([]);
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [listError, setListError] = React.useState('');
  const [actionError, setActionError] = React.useState('');
  const [disablingId, setDisablingId] = React.useState<number | null>(null);

  // Formulário de cadastro rápido
  const [codigo, setCodigo] = React.useState('');
  const [zona, setZona] = React.useState('');
  const [capacidade, setCapacidade] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState('');
  const [formSuccess, setFormSuccess] = React.useState('');

  const fetchAddresses = React.useCallback(async (query: string) => {
    setLoading(true);
    setListError('');
    try {
      const res = await listAddresses(query);
      setAddresses(res.data);
    } catch (err: unknown) {
      setListError(
        err instanceof Error ? err.message : 'Erro ao carregar endereços.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await listAddresses('');
        if (active) setAddresses(res.data);
      } catch (err: unknown) {
        if (active) {
          setListError(
            err instanceof Error ? err.message : 'Erro ao carregar endereços.',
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
    void fetchAddresses(search);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const parsedCap = parseFloat(capacidade.replace(',', '.'));
    if (Number.isNaN(parsedCap) || parsedCap <= 0) {
      setFormError('Capacidade deve ser um número maior que zero em kg.');
      return;
    }

    setSaving(true);
    try {
      await createAddress({
        codigo: codigo.trim(),
        zona: zona.trim(),
        capacidade: parsedCap,
      });
      setCodigo('');
      setZona('');
      setCapacidade('');
      setFormSuccess('Endereço cadastrado com sucesso.');
      notifyToast('success', 'Endereço cadastrado com sucesso!');
      await fetchAddresses(search);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao cadastrar endereço.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDisable = async (addr: AddressCatalogItem) => {
    setActionError('');
    setDisablingId(addr.id);
    try {
      await disableAddress(addr.id);
      notifyToast('success', `Endereço "${addr.codigo}" desativado.`);
      await fetchAddresses(search);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao desativar endereço.',
      );
    } finally {
      setDisablingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <Card
          title="Endereços"
          subtitle="Busque por código ou zona e acompanhe a ocupação em kg"
          action={
            <div className="flex items-center gap-2">
              <Badge variant="info">{addresses.length}</Badge>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void fetchAddresses(search)}
                loading={loading}
                aria-label="Atualizar lista de endereços"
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
                id="addresses-search"
                label="Buscar endereço"
                placeholder="Ex.: A-01-01, Prateleira A..."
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
            <StateMessage
              variant="loading"
              message="Carregando endereços..."
            />
          ) : listError ? (
            <StateMessage
              variant="error"
              title="Não foi possível carregar os endereços"
              message={listError}
              actionLabel="Tentar novamente"
              onAction={() => void fetchAddresses(search)}
            />
          ) : addresses.length === 0 ? (
            <StateMessage
              variant="empty"
              title="Nenhum endereço encontrado"
              message="Cadastre uma prateleira ou posição ao lado para organizar o estoque."
            />
          ) : (
            <ul className="divide-y divide-border">
              {addresses.map((addr) => {
                const percent =
                  addr.capacidade > 0
                    ? Math.min(
                        100,
                        Math.round((addr.ocupado / addr.capacidade) * 100),
                      )
                    : 0;
                return (
                  <li key={addr.id} className="space-y-2 py-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-ink">
                            {addr.codigo}
                          </p>
                          <Badge variant={getOccupancyVariant(percent)}>
                            {percent}%
                          </Badge>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {addr.zona} · {formatKg(addr.ocupado)} /{' '}
                          {formatKg(addr.capacidade)} (livre:{' '}
                          {formatKg(addr.disponivel)})
                        </p>
                      </div>

                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        loading={disablingId === addr.id}
                        onClick={() => void handleDisable(addr)}
                      >
                        Desativar
                      </Button>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`Ocupação do endereço ${addr.codigo}`}
                      aria-valuenow={percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${getBarColor(percent)}`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="lg:col-span-5">
        <Card
          title="Cadastrar Endereço"
          subtitle="Defina novas posições de armazenagem em kg"
        >
          <form onSubmit={handleCreate} className="space-y-4">
            {formError && <StateMessage variant="error" message={formError} />}
            {formSuccess && (
              <StateMessage variant="success" message={formSuccess} />
            )}

            <Input
              id="address-codigo"
              label="Código"
              placeholder="Ex.: A-01-01"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              required
            />

            <Input
              id="address-zona"
              label="Zona"
              placeholder="Ex.: Zona Seca / Prateleira A"
              value={zona}
              onChange={(e) => setZona(e.target.value)}
              required
            />

            <Input
              id="address-capacidade"
              label="Capacidade (kg)"
              type="number"
              step="0.001"
              min="0.001"
              placeholder="Ex.: 100"
              value={capacidade}
              onChange={(e) => setCapacidade(e.target.value)}
              required
            />

            <Button
              type="submit"
              variant="primary"
              loading={saving}
              className="w-full"
            >
              Cadastrar Endereço
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
