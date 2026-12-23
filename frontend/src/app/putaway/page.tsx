'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/api';
import { AppShell } from '@/components/layout/AppShell';
import { PendingBatchesQueue } from '@/components/putaway/PendingBatchesQueue';
import { PutawayExecutionPanel } from '@/components/putaway/PutawayExecutionPanel';
import {
  executePutaway,
  fetchPendingPutawayBatches,
  suggestPutaway,
  type PendingPutawayBatch,
  type PutawaySuggestion,
} from '@/services/putaway.service';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export default function PutawayPage() {
  const router = useRouter();

  const [pendingBatches, setPendingBatches] = React.useState<
    PendingPutawayBatch[]
  >([]);
  const [loadingQueue, setLoadingQueue] = React.useState(true);
  const [queueError, setQueueError] = React.useState<string | null>(null);

  const [selectedBatch, setSelectedBatch] =
    React.useState<PendingPutawayBatch | null>(null);
  const [suggestions, setSuggestions] = React.useState<PutawaySuggestion[]>([]);
  const [aviso, setAviso] = React.useState('');
  const [loadingSuggestions, setLoadingSuggestions] = React.useState(false);
  const [suggestionsError, setSuggestionsError] = React.useState<string | null>(
    null,
  );

  const [enderecoDestinoId, setEnderecoDestinoId] = React.useState('');
  const [quantidade, setQuantidade] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState('');

  const loadPendingBatches = React.useCallback(async () => {
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const data = await fetchPendingPutawayBatches();
      setPendingBatches(data);
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao carregar lotes pendentes de armazenagem.',
      );
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setQueueError(msg);
      }
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  React.useEffect(() => {
    const user = getUser();
    if (!user) {
      router.push('/login');
      return;
    }

    let active = true;
    const syncQueue = async () => {
      try {
        const data = await fetchPendingPutawayBatches();
        if (active) {
          setPendingBatches(data);
          setQueueError(null);
        }
      } catch (error: unknown) {
        const msg = getErrorMessage(
          error,
          'Erro ao carregar lotes pendentes de armazenagem.',
        );
        if (
          active &&
          msg !== 'Sessão expirada' &&
          msg !== 'Rate limit atingido'
        ) {
          setQueueError(msg);
        }
      } finally {
        if (active) {
          setLoadingQueue(false);
        }
      }
    };

    void syncQueue();

    return () => {
      active = false;
    };
  }, [router]);

  const loadSuggestionsForBatch = React.useCallback(
    async (produtoId: number, qty: number) => {
      setLoadingSuggestions(true);
      setSuggestionsError(null);
      setSuggestions([]);
      setAviso('');
      try {
        const result = await suggestPutaway(produtoId, qty);
        setSuggestions(result.sugestoes);
        setAviso(result.aviso ?? '');
      } catch (error: unknown) {
        const msg = getErrorMessage(
          error,
          'Erro ao buscar sugestões de endereço.',
        );
        if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
          setSuggestionsError(msg);
        }
      } finally {
        setLoadingSuggestions(false);
      }
    },
    [],
  );

  const handleSelectBatch = React.useCallback(
    (batch: PendingPutawayBatch) => {
      setSelectedBatch(batch);
      setQuantidade(String(batch.quantidadePendente));
      setEnderecoDestinoId('');
      setSubmitError('');
      void loadSuggestionsForBatch(batch.produtoId, batch.quantidadePendente);
    },
    [loadSuggestionsForBatch],
  );

  const handleRecalculateSuggestions = React.useCallback(async () => {
    if (!selectedBatch) return;
    const parsedQty = Number.parseFloat(quantidade.replace(',', '.'));
    const validQty =
      !Number.isNaN(parsedQty) && parsedQty > 0
        ? parsedQty
        : selectedBatch.quantidadePendente;
    await loadSuggestionsForBatch(selectedBatch.produtoId, validQty);
  }, [loadSuggestionsForBatch, quantidade, selectedBatch]);

  const handleCancelSelection = React.useCallback(() => {
    setSelectedBatch(null);
    setSuggestions([]);
    setAviso('');
    setSuggestionsError(null);
    setEnderecoDestinoId('');
    setQuantidade('');
    setSubmitError('');
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedBatch) return;

    const parsedEndereco = Number.parseInt(enderecoDestinoId, 10);
    const parsedQty = Number.parseFloat(quantidade.replace(',', '.'));

    if (Number.isNaN(parsedEndereco) || parsedEndereco < 1) {
      setSubmitError('Informe um ID de endereço destino válido.');
      return;
    }

    if (
      Number.isNaN(parsedQty) ||
      parsedQty <= 0 ||
      parsedQty > selectedBatch.quantidadePendente
    ) {
      setSubmitError(
        `A quantidade deve ser maior que 0 e no máximo ${selectedBatch.quantidadePendente}.`,
      );
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const response = await executePutaway({
        loteId: selectedBatch.loteId,
        enderecoDestinoId: parsedEndereco,
        quantidade: parsedQty,
      });

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: response.message || 'Lote armazenado com sucesso.',
          },
        }),
      );

      handleCancelSelection();
      await loadPendingBatches();
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao efetivar armazenagem.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setSubmitError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="Armazenagem">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <PendingBatchesQueue
            batches={pendingBatches}
            selectedBatchId={selectedBatch?.loteId ?? null}
            loading={loadingQueue}
            error={queueError}
            onRefresh={loadPendingBatches}
            onSelectBatch={handleSelectBatch}
          />
        </div>

        <div className="lg:col-span-5">
          <PutawayExecutionPanel
            selectedBatch={selectedBatch}
            suggestions={suggestions}
            aviso={aviso}
            loadingSuggestions={loadingSuggestions}
            suggestionsError={suggestionsError}
            enderecoDestinoId={enderecoDestinoId}
            quantidade={quantidade}
            submitting={submitting}
            errorMsg={submitError}
            onEnderecoChange={setEnderecoDestinoId}
            onQuantidadeChange={setQuantidade}
            onRecalculateSuggestions={handleRecalculateSuggestions}
            onCancel={handleCancelSelection}
            onSubmit={handleSubmit}
          />
        </div>
      </div>
    </AppShell>
  );
}
