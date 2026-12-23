'use client';

import * as React from 'react';
import { Check, MapPin, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import type {
  PendingPutawayBatch,
  PutawaySuggestion,
} from '@/services/putaway.service';

export interface PutawayExecutionPanelProps {
  selectedBatch: PendingPutawayBatch | null;
  suggestions: PutawaySuggestion[];
  aviso: string;
  loadingSuggestions: boolean;
  suggestionsError: string | null;
  enderecoDestinoId: string;
  quantidade: string;
  submitting: boolean;
  errorMsg: string;
  onEnderecoChange: (value: string) => void;
  onQuantidadeChange: (value: string) => void;
  onRecalculateSuggestions: () => void | Promise<void>;
  onCancel: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
}

export function PutawayExecutionPanel({
  selectedBatch,
  suggestions,
  aviso,
  loadingSuggestions,
  suggestionsError,
  enderecoDestinoId,
  quantidade,
  submitting,
  errorMsg,
  onEnderecoChange,
  onQuantidadeChange,
  onRecalculateSuggestions,
  onCancel,
  onSubmit,
}: PutawayExecutionPanelProps) {
  return (
    <Card
      title="Efetivar Armazenagem"
      subtitle="Defina o endereço de destino e confirme a quantidade"
    >
      {!selectedBatch ? (
        <StateMessage
          variant="empty"
          title="Nenhum lote selecionado"
          message="Selecione um lote na fila ao lado clicando em Armazenar."
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-brand-soft p-3 text-sm space-y-1">
            <p className="font-semibold text-ink">
              Lote: {selectedBatch.numeroLote}
            </p>
            <p className="text-ink-muted">
              Produto: {selectedBatch.produtoDescricao}{' '}
              {selectedBatch.produtoSku && `(${selectedBatch.produtoSku})`}
            </p>
            <p className="text-ink-muted tabular-nums">
              Quantidade Pendente:{' '}
              <strong className="text-ink">
                {selectedBatch.quantidadePendente}
              </strong>
            </p>
          </div>

          <p className="text-xs text-ink-muted">
            Regras <strong>RN-ARM-001/003</strong>: capacidade física do
            endereço e compatibilidade de zona térmica (<code>SECO</code>,{' '}
            <code>REFRIGERADO</code>, <code>CONGELADO</code>) são validadas no
            servidor.
          </p>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink">
                Sugestões de Endereço
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={loadingSuggestions}
                onClick={() => void onRecalculateSuggestions()}
                icon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Recalcular sugestões
              </Button>
            </div>

            {loadingSuggestions ? (
              <StateMessage
                variant="loading"
                message="Buscando endereços sugeridos..."
              />
            ) : suggestionsError ? (
              <StateMessage variant="error" message={suggestionsError} />
            ) : suggestions.length > 0 ? (
              <div className="grid grid-cols-1 gap-2">
                {suggestions.map((sug) => {
                  const isSelected =
                    enderecoDestinoId === String(sug.enderecoId);
                  return (
                    <button
                      key={sug.enderecoId}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onEnderecoChange(String(sug.enderecoId))}
                      className={[
                        'w-full min-h-11 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                        isSelected
                          ? 'border-brand bg-brand-soft'
                          : 'border-border bg-page hover:bg-subtle',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <MapPin
                            className="h-4 w-4 shrink-0 text-brand"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-semibold text-ink">
                            {sug.codigo}
                          </span>
                          <span className="text-xs text-ink-muted truncate">
                            Zona {sug.zona}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge variant="info">{sug.tipoZona}</Badge>
                          <span className="text-xs font-medium text-ink-muted tabular-nums">
                            Score {sug.score}
                          </span>
                          {isSelected && (
                            <Check
                              className="h-4 w-4 text-brand"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : aviso ? (
              <div
                role="alert"
                className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 space-y-1"
              >
                <p className="font-semibold">
                  Atenção: sem sugestões automáticas
                </p>
                <p>{aviso}</p>
                <p className="text-xs text-amber-800">
                  Você pode informar manualmente o ID de um endereço destino
                  abaixo ou cancelar a operação.
                </p>
              </div>
            ) : null}
          </div>

          {errorMsg && (
            <StateMessage
              variant="error"
              title="Erro na armazenagem"
              message={errorMsg}
            />
          )}

          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
            <Input
              label="Endereço Destino (ID)"
              name="enderecoDestinoId"
              type="number"
              min={1}
              required
              value={enderecoDestinoId}
              onChange={(e) => onEnderecoChange(e.target.value)}
              placeholder="Selecione uma sugestão ou informe o ID"
            />

            <Input
              label="Quantidade"
              name="quantidade"
              type="number"
              step="any"
              inputMode="decimal"
              min="0.001"
              max={selectedBatch.quantidadePendente}
              required
              value={quantidade}
              onChange={(e) => onQuantidadeChange(e.target.value)}
              hint={`Disponível para armazenar: ${selectedBatch.quantidadePendente}`}
            />

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                disabled={submitting}
                onClick={onCancel}
                className="w-full sm:w-auto"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submitting}
                className="w-full sm:w-auto"
              >
                {submitting ? 'Confirmando...' : 'Confirmar Armazenagem'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </Card>
  );
}
