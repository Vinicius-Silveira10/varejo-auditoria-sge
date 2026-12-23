'use client';

import * as React from 'react';
import { ArrowLeftRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  findBatchByNumber,
  registerMovement,
  type BatchLookupResult,
  type MovementType,
  type RegisterMovementPayload,
} from '@/services/movements.service';

export interface RegisterMovementFormProps {
  onMovementRegistered: (loteId: number) => void | Promise<void>;
}

const MOVEMENT_TYPES: MovementType[] = [
  'ENTRADA',
  'SAIDA',
  'AJUSTE',
  'INVENTARIO',
  'EXPEDICAO',
];

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function RegisterMovementForm({
  onMovementRegistered,
}: RegisterMovementFormProps) {
  const tipoSelectId = React.useId();

  const [batchLookupQuery, setBatchLookupQuery] = React.useState('');
  const [lookingUp, setLookingUp] = React.useState(false);
  const [lookupError, setLookupError] = React.useState('');
  const [foundBatch, setFoundBatch] = React.useState<BatchLookupResult | null>(
    null,
  );

  const [tipo, setTipo] = React.useState<MovementType>('ENTRADA');
  const [loteId, setLoteId] = React.useState('');
  const [quantidade, setQuantidade] = React.useState('');
  const [enderecoOrigemId, setEnderecoOrigemId] = React.useState('');
  const [enderecoDestinoId, setEnderecoDestinoId] = React.useState('');
  const [motivo, setMotivo] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const handleLookupBatch = async () => {
    const trimmed = batchLookupQuery.trim();
    if (!trimmed) {
      setLookupError('Informe o número do lote para buscar.');
      return;
    }

    setLookingUp(true);
    setLookupError('');
    setFoundBatch(null);

    try {
      const batch = await findBatchByNumber(trimmed);
      if (!batch) {
        setLookupError('Lote não encontrado.');
        return;
      }
      setFoundBatch(batch);
      setLoteId(String(batch.id));
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao buscar lote por etiqueta.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setLookupError(msg);
      }
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const parsedLoteId = Number.parseInt(loteId, 10);
    const parsedQty = Number.parseFloat(quantidade.replace(',', '.'));
    const parsedOrigem = enderecoOrigemId.trim()
      ? Number.parseInt(enderecoOrigemId, 10)
      : undefined;
    const parsedDestino = enderecoDestinoId.trim()
      ? Number.parseInt(enderecoDestinoId, 10)
      : undefined;

    if (Number.isNaN(parsedLoteId) || parsedLoteId < 1) {
      setErrorMsg('Informe um ID do Lote válido (>= 1).');
      return;
    }

    if (Number.isNaN(parsedQty) || parsedQty <= 0) {
      setErrorMsg('Informe uma Quantidade válida (> 0).');
      return;
    }

    setSubmitting(true);
    try {
      const payload: RegisterMovementPayload = {
        tipo,
        loteId: parsedLoteId,
        quantidade: parsedQty,
        ...(parsedOrigem !== undefined && !Number.isNaN(parsedOrigem)
          ? { enderecoOrigemId: parsedOrigem }
          : {}),
        ...(parsedDestino !== undefined && !Number.isNaN(parsedDestino)
          ? { enderecoDestinoId: parsedDestino }
          : {}),
        ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
      };

      const response = await registerMovement(payload);
      const msg = response.message || 'Movimentação registrada com sucesso.';

      setSuccessMsg(msg);
      setLoteId('');
      setQuantidade('');
      setEnderecoOrigemId('');
      setEnderecoDestinoId('');
      setMotivo('');
      setFoundBatch(null);
      setBatchLookupQuery('');

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );

      await onMovementRegistered(parsedLoteId);
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao registrar movimentação.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Registrar Movimentação"
      subtitle="Lançamento manual auditado no estoque e endereços"
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-border bg-subtle p-3 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="Buscar lote por etiqueta (opcional)"
                name="batchLookup"
                type="text"
                value={batchLookupQuery}
                onChange={(e) => setBatchLookupQuery(e.target.value)}
                placeholder="Ex: LOTE-ABC-123"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={lookingUp}
              onClick={() => void handleLookupBatch()}
              icon={<Search className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              Buscar lote
            </Button>
          </div>

          {lookupError && (
            <StateMessage variant="error" message={lookupError} />
          )}

          {foundBatch && (
            <div className="rounded-md border border-blue-200 bg-brand-soft px-3 py-2 text-xs text-ink tabular-nums">
              Lote <strong>{foundBatch.numeroLote}</strong> • ID{' '}
              <strong>#{foundBatch.id}</strong> • Saldo atual:{' '}
              <strong>{foundBatch.quantidade}</strong>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-blue-200 bg-brand-soft px-3.5 py-2.5 text-xs text-ink">
          <p className="font-medium text-brand">Regras de Movimentação</p>
          <p className="mt-0.5 text-ink-muted">
            Validações no servidor: <strong>RN-TRV-002</strong> (sem saldo
            negativo), <strong>RN-EXP-001</strong> (FEFO estrito em expedição),{' '}
            <strong>RN-INV-006</strong> (bloqueio em inventário) e{' '}
            <strong>RN-ARM-001/003</strong> (capacidade e zona térmica).
          </p>
        </div>

        {errorMsg && (
          <StateMessage
            variant="error"
            title="Falha ao registrar movimentação"
            message={errorMsg}
          />
        )}

        {successMsg && (
          <StateMessage
            variant="success"
            title="Movimentação registrada"
            message={successMsg}
          />
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="w-full space-y-1.5">
              <label
                htmlFor={tipoSelectId}
                className="block text-sm font-medium text-ink"
              >
                Tipo de Movimentação
              </label>
              <select
                id={tipoSelectId}
                name="tipo"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as MovementType)}
                className="w-full min-h-11 rounded-lg border border-[#CBD5E1] bg-page px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                {MOVEMENT_TYPES.map((typeOption) => (
                  <option key={typeOption} value={typeOption}>
                    {typeOption}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="ID do Lote"
              name="loteId"
              type="number"
              min={1}
              required
              value={loteId}
              onChange={(e) => setLoteId(e.target.value)}
              placeholder="Ex: 10"
            />

            <Input
              label="Quantidade"
              name="quantidade"
              type="number"
              step="any"
              inputMode="decimal"
              min="0.001"
              required
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              placeholder="Ex: 15 ou 2.5"
            />

            <Input
              label="Endereço Origem (ID)"
              name="enderecoOrigemId"
              type="number"
              min={1}
              value={enderecoOrigemId}
              onChange={(e) => setEnderecoOrigemId(e.target.value)}
              placeholder="Opcional"
            />

            <Input
              label="Endereço Destino (ID)"
              name="enderecoDestinoId"
              type="number"
              min={1}
              value={enderecoDestinoId}
              onChange={(e) => setEnderecoDestinoId(e.target.value)}
              placeholder="Opcional"
            />

            <div className="sm:col-span-2">
              <Input
                label="Motivo"
                name="motivo"
                type="text"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Opcional — justificativa ou observação operacional"
              />
            </div>
          </div>

          <div className="pt-1">
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              icon={<ArrowLeftRight className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              {submitting ? 'Registrando...' : 'Registrar Movimentação'}
            </Button>
          </div>
        </form>
      </div>
    </Card>
  );
}
