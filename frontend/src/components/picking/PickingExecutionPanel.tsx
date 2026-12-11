'use client';

import * as React from 'react';
import { CheckCircle2, PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import type { Order } from '@/services/picking.service';

export interface PickingExecutionPanelProps {
  selectedOrder: Order | null;
  conferente1Id: string;
  conferente2Id: string;
  pickingInProgress: boolean;
  verifyingInProgress: boolean;
  closingInProgress: boolean;
  errorMsg: string;
  onConferente1Change: (value: string) => void;
  onConferente2Change: (value: string) => void;
  onPickOrder: () => void | Promise<void>;
  onVerifyOrder: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  onCloseOrder: () => void | Promise<void>;
  onClearSelection: () => void;
}

function getStatusBadgeVariant(status: string): BadgeVariant {
  switch (status) {
    case 'PENDENTE':
      return 'warning';
    case 'SEPARACAO':
    case 'CONFERIDO':
      return 'info';
    case 'EXPEDIDO':
      return 'success';
    default:
      return 'neutral';
  }
}

function getStepIndex(status: string): number {
  switch (status) {
    case 'PENDENTE':
      return 0;
    case 'SEPARACAO':
      return 1;
    case 'CONFERIDO':
      return 2;
    case 'EXPEDIDO':
      return 3;
    default:
      return 0;
  }
}

const STEPS = [
  { label: '1. Separação FEFO', icon: PackageCheck },
  { label: '2. Dupla Conferência', icon: ShieldCheck },
  { label: '3. Expedição', icon: Truck },
];

export function PickingExecutionPanel({
  selectedOrder,
  conferente1Id,
  conferente2Id,
  pickingInProgress,
  verifyingInProgress,
  closingInProgress,
  errorMsg,
  onConferente1Change,
  onConferente2Change,
  onPickOrder,
  onVerifyOrder,
  onCloseOrder,
  onClearSelection,
}: PickingExecutionPanelProps) {
  const currentStep = selectedOrder ? getStepIndex(selectedOrder.status) : 0;

  return (
    <Card
      title="Execução do Pedido"
      subtitle="Acompanhe as etapas de separação, dupla conferência e expedição"
      action={
        selectedOrder ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearSelection}
          >
            Fechar painel
          </Button>
        ) : undefined
      }
    >
      {!selectedOrder ? (
        <StateMessage
          variant="empty"
          title="Nenhum pedido selecionado"
          message="Escolha um pedido na fila ao lado para iniciar a separação ou retomar a conferência/expedição."
        />
      ) : (
        <div className="space-y-5">
          <div className="rounded-lg border border-border bg-brand-soft p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">
                {selectedOrder.codigoPedido
                  ? `${selectedOrder.codigoPedido} (#${selectedOrder.id})`
                  : `Pedido #${selectedOrder.id}`}
              </p>
              <Badge variant={getStatusBadgeVariant(selectedOrder.status)}>
                {selectedOrder.status}
              </Badge>
            </div>
            <p className="text-xs text-ink-muted tabular-nums">
              Itens solicitados:{' '}
              <strong className="text-ink">
                {Array.isArray(selectedOrder.itens)
                  ? selectedOrder.itens.length
                  : 0}
              </strong>
            </p>
            {Array.isArray(selectedOrder.itens) &&
              selectedOrder.itens.length > 0 && (
                <ul className="space-y-1 border-t border-blue-200 pt-2 text-xs text-ink-muted tabular-nums">
                  {selectedOrder.itens.map((item) => (
                    <li key={item.id}>
                      Produto #{item.produtoId}: solicitado{' '}
                      <strong className="text-ink">
                        {item.quantidadeSolicitada}
                      </strong>{' '}
                      (separado: {item.quantidadeSeparada})
                    </li>
                  ))}
                </ul>
              )}
          </div>

          <ol
            aria-label="Etapas da expedição"
            className="grid grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {STEPS.map((step, index) => {
              const isCompleted = index < currentStep;
              const isCurrent = index === currentStep;
              const StepIcon = isCompleted ? CheckCircle2 : step.icon;

              return (
                <li
                  key={step.label}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={[
                    'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium',
                    isCompleted
                      ? 'border-green-200 bg-[#F0FDF4] text-[#15803D]'
                      : isCurrent
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-border bg-subtle text-ink-muted',
                  ].join(' ')}
                >
                  <StepIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{step.label}</span>
                </li>
              );
            })}
          </ol>

          {errorMsg && (
            <StateMessage
              variant="error"
              title="Erro na operação"
              message={errorMsg}
            />
          )}

          {selectedOrder.status === 'PENDENTE' && (
            <div className="space-y-4">
              <p className="text-xs text-ink-muted">
                Regra <strong>RN-EXP-001</strong>: a separação reserva lotes
                seguindo ordem FEFO estrita (menor validade primeiro) no
                servidor.
              </p>

              {pickingInProgress && (
                <StateMessage
                  variant="loading"
                  message="Processando filas FEFO e reservando lotes..."
                />
              )}

              <Button
                type="button"
                variant="primary"
                loading={pickingInProgress}
                onClick={() => void onPickOrder()}
                className="w-full"
              >
                {pickingInProgress ? 'Processando FEFO...' : 'Iniciar Separação'}
              </Button>
            </div>
          )}

          {selectedOrder.status === 'SEPARACAO' && (
            <form
              onSubmit={(e) => void onVerifyOrder(e)}
              className="space-y-4"
            >
              <p className="text-xs text-ink-muted">
                Regra <strong>RN-EXP-003</strong>: a dupla conferência exige dois
                conferentes com crachás/IDs distintos.
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Conferente 1 (ID)"
                  name="conferente1Id"
                  type="number"
                  min={1}
                  required
                  value={conferente1Id}
                  onChange={(e) => onConferente1Change(e.target.value)}
                  placeholder="Ex: 10"
                />
                <Input
                  label="Conferente 2 (ID)"
                  name="conferente2Id"
                  type="number"
                  min={1}
                  required
                  value={conferente2Id}
                  onChange={(e) => onConferente2Change(e.target.value)}
                  placeholder="Ex: 22"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                loading={verifyingInProgress}
                className="w-full"
              >
                {verifyingInProgress
                  ? 'Validando conferência...'
                  : 'Finalizar Conferência'}
              </Button>
            </form>
          )}

          {selectedOrder.status === 'CONFERIDO' && (
            <div className="space-y-4">
              <p className="text-sm text-ink-muted">
                Dupla conferência concluída. O pedido está pronto para ser
                lacrado e expedido.
              </p>

              <Button
                type="button"
                variant="primary"
                loading={closingInProgress}
                onClick={() => void onCloseOrder()}
                className="w-full"
              >
                {closingInProgress
                  ? 'Expedindo pedido...'
                  : 'Fechar / Expedir Pedido'}
              </Button>
            </div>
          )}

          {selectedOrder.status === 'EXPEDIDO' && (
            <StateMessage
              variant="success"
              title="Pedido Expedido"
              message="Este pedido já foi conferido e expedido (somente leitura)."
            />
          )}
        </div>
      )}
    </Card>
  );
}
