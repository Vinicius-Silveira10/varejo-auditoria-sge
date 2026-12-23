'use client';

import * as React from 'react';
import { ClipboardCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import { registerCount } from '@/services/inventory.service';

export interface RegisterCountCardProps {
  contagemId: string;
  onContagemIdChange: (value: string) => void;
  onCountRegistered?: () => void | Promise<void>;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function RegisterCountCard({
  contagemId,
  onContagemIdChange,
  onCountRegistered,
}: RegisterCountCardProps) {
  const recontagemId = React.useId();

  const [quantidadeFisica, setQuantidadeFisica] = React.useState('');
  const [isRecontagem, setIsRecontagem] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const parsedContagemId = Number.parseInt(contagemId, 10);
    const parsedQtd = Number.parseFloat(quantidadeFisica.replace(',', '.'));

    if (Number.isNaN(parsedContagemId) || parsedContagemId < 1) {
      setErrorMsg('Informe um ID da Contagem válido (>= 1).');
      return;
    }

    if (Number.isNaN(parsedQtd) || parsedQtd < 0) {
      setErrorMsg('Informe uma Quantidade Física válida (>= 0).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await registerCount({
        contagemId: parsedContagemId,
        quantidadeFisica: parsedQtd,
        isRecontagem,
      });

      const msg = response.precisaRecontagem
        ? 'Contagem registrada. Divergência detectada: realize a segunda contagem (recontagem).'
        : 'Contagem física registrada com sucesso.';

      setSuccessMsg(msg);
      onContagemIdChange('');
      setQuantidadeFisica('');
      setIsRecontagem(false);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );

      if (onCountRegistered) {
        await onCountRegistered();
      }
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao registrar contagem física.',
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
      title="Registrar Contagem Física"
      subtitle="Contagem cega: informe apenas a quantidade contada fisicamente"
    >
      <div className="space-y-4">
        {errorMsg && (
          <StateMessage
            variant="error"
            title="Erro no registro"
            message={errorMsg}
          />
        )}

        {successMsg && (
          <StateMessage
            variant="success"
            title="Contagem registrada"
            message={successMsg}
          />
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Input
            label="ID da Contagem"
            name="contagemId"
            type="number"
            min={1}
            required
            value={contagemId}
            onChange={(e) => onContagemIdChange(e.target.value)}
            placeholder="Ex: 77"
          />

          <Input
            label="Quantidade Física"
            name="quantidadeFisica"
            type="number"
            step="any"
            inputMode="decimal"
            min={0}
            required
            value={quantidadeFisica}
            onChange={(e) => setQuantidadeFisica(e.target.value)}
            placeholder="Ex: 48 ou 12.5"
          />

          <label
            htmlFor={recontagemId}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-[#CBD5E1] bg-page px-3 py-2 text-sm font-medium text-ink hover:bg-subtle"
          >
            <input
              id={recontagemId}
              type="checkbox"
              checked={isRecontagem}
              onChange={(e) => setIsRecontagem(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
            />
            <span>Segunda contagem (Recontagem)</span>
          </label>

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            icon={<ClipboardCheck className="h-4 w-4" />}
            className="w-full"
          >
            {submitting ? 'Registrando...' : 'Registrar Contagem'}
          </Button>
        </form>
      </div>
    </Card>
  );
}
