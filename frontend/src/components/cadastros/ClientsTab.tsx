'use client';

import * as React from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { hasRole } from '@/lib/auth';
import {
  createClient,
  disableClient,
  listClients,
  updateClient,
  type ClientItem,
} from '@/services/cadastros.service';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';
import { ClientShipmentsPanel } from './ClientShipmentsPanel';

function notifyToast(type: 'success' | 'error', message: string) {
  window.dispatchEvent(
    new CustomEvent('custom-toast', { detail: { type, message } }),
  );
}

export function ClientsTab() {
  const canDisableClient = hasRole('GESTOR', 'ADMIN');
  const [clients, setClients] = React.useState<ClientItem[]>([]);
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [listError, setListError] = React.useState('');
  const [actionError, setActionError] = React.useState('');
  const [disablingId, setDisablingId] = React.useState<number | null>(null);

  // Painel de lotes enviados
  const [selectedClientForShipments, setSelectedClientForShipments] =
    React.useState<ClientItem | null>(null);

  // Formulário de cadastro/edição
  const [editingClient, setEditingClient] = React.useState<ClientItem | null>(
    null,
  );
  const [nome, setNome] = React.useState('');
  const [documento, setDocumento] = React.useState('');
  const [telefone, setTelefone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [cidade, setCidade] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState('');
  const [formSuccess, setFormSuccess] = React.useState('');

  const fetchClients = React.useCallback(async (query: string) => {
    setLoading(true);
    setListError('');
    try {
      const res = await listClients(query);
      setClients(res.data);
    } catch (err: unknown) {
      setListError(
        err instanceof Error ? err.message : 'Erro ao carregar clientes.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await listClients('');
        if (active) setClients(res.data);
      } catch (err: unknown) {
        if (active) {
          setListError(
            err instanceof Error ? err.message : 'Erro ao carregar clientes.',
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

  const resetForm = () => {
    setEditingClient(null);
    setNome('');
    setDocumento('');
    setTelefone('');
    setEmail('');
    setCidade('');
  };

  const handleStartEdit = (client: ClientItem) => {
    setEditingClient(client);
    setNome(client.nome);
    setDocumento(client.documento ?? '');
    setTelefone(client.telefone ?? '');
    setEmail(client.email ?? '');
    setCidade(client.cidade ?? '');
    setFormError('');
    setFormSuccess('');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchClients(search);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setSaving(true);

    try {
      if (editingClient) {
        await updateClient(editingClient.id, {
          nome: nome.trim(),
          documento: documento.trim() || null,
          telefone: telefone.trim() || null,
          email: email.trim() || null,
          cidade: cidade.trim() || null,
        });
        setFormSuccess('Cliente atualizado com sucesso.');
        notifyToast('success', 'Cliente atualizado com sucesso!');
      } else {
        await createClient({
          nome: nome.trim(),
          ...(documento.trim() ? { documento: documento.trim() } : {}),
          ...(telefone.trim() ? { telefone: telefone.trim() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(cidade.trim() ? { cidade: cidade.trim() } : {}),
        });
        setFormSuccess('Cliente cadastrado com sucesso.');
        notifyToast('success', 'Cliente cadastrado com sucesso!');
      }
      resetForm();
      await fetchClients(search);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Erro ao salvar cliente.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDisable = async (client: ClientItem) => {
    setActionError('');
    setDisablingId(client.id);
    try {
      await disableClient(client.id);
      notifyToast('success', `Cliente "${client.nome}" desativado.`);
      if (selectedClientForShipments?.id === client.id) {
        setSelectedClientForShipments(null);
      }
      if (editingClient?.id === client.id) {
        resetForm();
      }
      await fetchClients(search);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao desativar cliente.',
      );
    } finally {
      setDisablingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card
            title="Clientes"
            subtitle="Busque por nome, documento ou cidade e consulte os lotes enviados"
            action={
              <div className="flex items-center gap-2">
                <Badge variant="info">{clients.length}</Badge>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void fetchClients(search)}
                  loading={loading}
                  aria-label="Atualizar lista de clientes"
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
                  id="clients-search"
                  label="Buscar cliente"
                  placeholder="Nome, CNPJ/CPF ou cidade..."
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
                message="Carregando clientes..."
              />
            ) : listError ? (
              <StateMessage
                variant="error"
                title="Não foi possível carregar os clientes"
                message={listError}
                actionLabel="Tentar novamente"
                onAction={() => void fetchClients(search)}
              />
            ) : clients.length === 0 ? (
              <StateMessage
                variant="empty"
                title="Nenhum cliente encontrado"
                message="Cadastre um cliente ao lado para vincular saídas e rastrear lotes."
              />
            ) : (
              <ul className="divide-y divide-border">
                {clients.map((client) => (
                  <li
                    key={client.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-semibold text-ink">
                        {client.nome}
                      </p>
                      <p className="truncate text-xs text-ink-muted">
                        {[client.cidade, client.telefone, client.documento]
                          .filter(Boolean)
                          .join(' · ') || 'Sem dados complementares'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setSelectedClientForShipments(client)}
                      >
                        Lotes enviados
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleStartEdit(client)}
                      >
                        Editar
                      </Button>
                      {canDisableClient && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={disablingId === client.id}
                          onClick={() => void handleDisable(client)}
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
          <Card
            title={editingClient ? 'Editar Cliente' : 'Cadastrar Cliente'}
            subtitle={
              editingClient
                ? `Atualizando dados de ${editingClient.nome}`
                : 'Cadastre clientes para agilizar as saídas e rastreabilidade'
            }
          >
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && <StateMessage variant="error" message={formError} />}
              {formSuccess && (
                <StateMessage variant="success" message={formSuccess} />
              )}

              <Input
                id="client-nome"
                label="Nome"
                placeholder="Ex.: Tintas Fortal Ltda"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
              />

              <Input
                id="client-documento"
                label="Documento (CPF/CNPJ)"
                placeholder="Opcional"
                value={documento}
                onChange={(e) => setDocumento(e.target.value)}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  id="client-telefone"
                  label="Telefone"
                  placeholder="(85) 99999-0000"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                />

                <Input
                  id="client-cidade"
                  label="Cidade"
                  placeholder="Fortaleza - CE"
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                />
              </div>

              <Input
                id="client-email"
                label="E-mail"
                type="email"
                placeholder="contato@cliente.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                  className="flex-1"
                >
                  {editingClient ? 'Salvar Alterações' : 'Cadastrar Cliente'}
                </Button>
                {editingClient && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={resetForm}
                  >
                    Cancelar edição
                  </Button>
                )}
              </div>
            </form>
          </Card>
        </div>
      </div>

      {selectedClientForShipments && (
        <ClientShipmentsPanel
          client={selectedClientForShipments}
          onClose={() => setSelectedClientForShipments(null)}
        />
      )}
    </div>
  );
}
