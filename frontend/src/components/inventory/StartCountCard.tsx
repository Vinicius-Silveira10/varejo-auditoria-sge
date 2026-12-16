'use client';

import * as React from 'react';
import { Play } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import { startCount } from '@/services/inventory.service';

export interface StartCountCardProps {
  onUseCountId: (contagemId: number) => void;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function StartCountCard({ onUseCountId }: StartCountCardProps) {
  const [loteId, setLoteId] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [createdCountId, setCreatedCountId] = React.useState<number | null>(
    null,
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setCreatedCountId(null);

    const parsedLote = Number.parseInt(loteId, 10);
    if (Number.isNaN(parsedLote) || parsedLote < 1) {
      setErrorMsg('Informe um ID do Lote válido (>= 1).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await startCount(parsedLote);
      setCreatedCountId(response.id);
      setLoteId('');

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: `Contagem de inventário iniciada! ID Contagem: ${response.id}`,
          },
        }),
      );
    } catch (error: unknown) {
      const rawMsg = getErrorMessage(
        error,
        'Erro ao iniciar contagem de inventário.',
      );
      if (rawMsg === 'Sessão expirada' || rawMsg === 'Rate limit atingido') {
        return;
      }
      if (rawMsg.includes('Este lote já está sob contagem')) {
        setErrorMsg(
          'Este lote já está em processo de contagem por outro usuário.',
        );
      } else {
        setErrorMsg(rawMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Iniciar Contagem Cíclica"
      subtitle="Bloqueia o lote para contagem cega (GESTOR / ADMIN)"
      action={<Badge variant="info">GESTOR / ADMIN</Badge>}
    >
      <div className="space-y-4">
        <p className="text-xs text-ink-muted">
          Regra <strong>RN-INV-006</strong>: ao iniciar a contagem, todas as
          movimentações e ajustes do lote ficam bloqueados até a conclusão. A
          quantidade teórica permanece oculta (Contagem Cega).
        </p>

        {errorMsg && (
          <StateMessage
            variant="error"
            title="Não foi possível iniciar"
            message={errorMsg}
          />
        )}

        {createdCountId !== null && (
          <div className="rounded-xl border border-green-200 bg-[#F0FDF4] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-[#15803D]">
              <p className="font-semibold">Contagem iniciada com sucesso</p>
              <p className="text-xs tabular-nums">
                ID da Contagem: <strong>#{createdCountId}</strong>
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onUseCountId(createdCountId)}
            >
              Usar no registro
            </Button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Input
            label="ID do Lote"
            name="startLoteId"
            type="number"
            min={1}
            required
            value={loteId}
            onChange={(e) => setLoteId(e.target.value)}
            placeholder="Ex: 1045"
          />

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            icon={<Play className="h-4 w-4" />}
            className="w-full"
          >
            {submitting ? 'Iniciando...' : 'Iniciar Contagem'}
          </Button>
        </form>
      </div>
    </Card>
  );
}
