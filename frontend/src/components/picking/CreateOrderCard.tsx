'use client';

import * as React from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import { createOrder } from '@/services/picking.service';

export interface CreateOrderCardProps {
  onOrderCreated: () => void | Promise<void>;
}

interface ItemDraft {
  key: number;
  produtoId: string;
  quantidadeSolicitada: string;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function CreateOrderCard({ onOrderCreated }: CreateOrderCardProps) {
  const [expanded, setExpanded] = React.useState(true);
  const [codigoPedido, setCodigoPedido] = React.useState('');
  const [nextKey, setNextKey] = React.useState(2);
  const [items, setItems] = React.useState<ItemDraft[]>([
    { key: 1, produtoId: '', quantidadeSolicitada: '' },
  ]);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { key: nextKey, produtoId: '', quantidadeSolicitada: '' },
    ]);
    setNextKey((k) => k + 1);
  };

  const handleRemoveItem = (key: number) => {
    setItems((prev) =>
      prev.length > 1 ? prev.filter((item) => item.key !== key) : prev,
    );
  };

  const handleItemChange = (
    key: number,
    field: 'produtoId' | 'quantidadeSolicitada',
    value: string,
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, [field]: value } : item,
      ),
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const trimmedCode = codigoPedido.trim();
    if (!trimmedCode) {
      setErrorMsg('Informe o código do pedido.');
      return;
    }

    const parsedItems = items.map((item) => ({
      produtoId: Number.parseInt(item.produtoId, 10),
      quantidadeSolicitada: Number.parseFloat(
        item.quantidadeSolicitada.replace(',', '.'),
      ),
    }));

    if (
      parsedItems.some(
        (item) =>
          Number.isNaN(item.produtoId) ||
          item.produtoId < 1 ||
          Number.isNaN(item.quantidadeSolicitada) ||
          item.quantidadeSolicitada <= 0,
      )
    ) {
      setErrorMsg(
        'Preencha ID do Produto (>= 1) e Quantidade (> 0) válidos em todos os itens.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await createOrder({
        codigoPedido: trimmedCode,
        itens: parsedItems,
      });

      const msg = response.message || 'Pedido criado com sucesso.';
      setSuccessMsg(msg);
      setCodigoPedido('');
      setItems([{ key: nextKey, produtoId: '', quantidadeSolicitada: '' }]);
      setNextKey((k) => k + 1);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );

      await onOrderCreated();
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao criar pedido de expedição.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Novo Pedido de Expedição"
      subtitle="Criação de pedido disponível para GESTOR e ADMIN"
      action={
        <div className="flex items-center gap-2">
          <Badge variant="info">GESTOR / ADMIN</Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            icon={
              expanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )
            }
          >
            {expanded ? 'Recolher' : 'Expandir'}
          </Button>
        </div>
      }
    >
      {expanded && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorMsg && (
            <StateMessage
              variant="error"
              title="Erro ao criar pedido"
              message={errorMsg}
            />
          )}

          {successMsg && (
            <StateMessage
              variant="success"
              title="Pedido criado"
              message={successMsg}
            />
          )}

          <Input
            label="Código do Pedido"
            name="codigoPedido"
            type="text"
            required
            value={codigoPedido}
            onChange={(e) => setCodigoPedido(e.target.value)}
            placeholder="Ex: PED-2026-001"
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">
                Itens do Pedido
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleAddItem}
                icon={<Plus className="h-4 w-4" />}
              >
                Adicionar item
              </Button>
            </div>

            {items.map((item, idx) => (
              <div
                key={item.key}
                className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-subtle p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-5">
                  <Input
                    label={`Produto (ID) #${idx + 1}`}
                    type="number"
                    min={1}
                    required
                    value={item.produtoId}
                    onChange={(e) =>
                      handleItemChange(item.key, 'produtoId', e.target.value)
                    }
                    placeholder="Ex: 10"
                  />
                </div>
                <div className="sm:col-span-5">
                  <Input
                    label={`Quantidade #${idx + 1}`}
                    type="number"
                    step="any"
                    inputMode="decimal"
                    min="0.001"
                    required
                    value={item.quantidadeSolicitada}
                    onChange={(e) =>
                      handleItemChange(
                        item.key,
                        'quantidadeSolicitada',
                        e.target.value,
                      )
                    }
                    placeholder="Ex: 5 ou 2.5"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    disabled={items.length === 1}
                    onClick={() => handleRemoveItem(item.key)}
                    aria-label={`Remover item ${idx + 1}`}
                    className="w-full"
                    icon={<Trash2 className="h-4 w-4 text-sem-danger" />}
                  >
                    Remover
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-1">
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              className="w-full sm:w-auto"
            >
              {submitting ? 'Criando pedido...' : 'Criar Pedido'}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
