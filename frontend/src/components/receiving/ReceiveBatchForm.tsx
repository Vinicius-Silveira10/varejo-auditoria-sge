'use client';

import * as React from 'react';
import { PackagePlus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  receiveBatch,
  type ReceiveBatchPayload,
} from '@/services/receiving.service';

export interface ReceiveBatchFormProps {
  notaFiscalId: string;
  onNotaFiscalIdChange: (value: string) => void;
  onBatchReceived: () => void | Promise<void>;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function ReceiveBatchForm({
  notaFiscalId,
  onNotaFiscalIdChange,
  onBatchReceived,
}: ReceiveBatchFormProps) {
  const [produtoId, setProdutoId] = React.useState('');
  const [numeroLote, setNumeroLote] = React.useState('');
  const [quantidade, setQuantidade] = React.useState('');
  const [custoAquisicao, setCustoAquisicao] = React.useState('');
  const [validade, setValidade] = React.useState('');
  const [evidenciaUrl, setEvidenciaUrl] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const parsedQuantidade = Number.parseFloat(quantidade.replace(',', '.'));
      const parsedCusto = Number.parseFloat(custoAquisicao.replace(',', '.'));

      if (Number.isNaN(parsedQuantidade) || parsedQuantidade <= 0) {
        setErrorMsg('Informe uma Quantidade válida (> 0).');
        return;
      }

      const payload: ReceiveBatchPayload = {
        produtoId: Number.parseInt(produtoId, 10),
        numeroLote: numeroLote.trim(),
        quantidade: parsedQuantidade,
        custoAquisicao: parsedCusto,
        ...(validade ? { validade } : {}),
        ...(evidenciaUrl.trim() ? { evidenciaUrl: evidenciaUrl.trim() } : {}),
        ...(notaFiscalId.trim()
          ? { notaFiscalId: Number.parseInt(notaFiscalId, 10) }
          : {}),
      };

      const result = await receiveBatch(payload);

      setProdutoId('');
      setNumeroLote('');
      setQuantidade('');
      setCustoAquisicao('');
      setValidade('');
      setEvidenciaUrl('');
      onNotaFiscalIdChange('');

      const msg = result.message || 'Lote recebido com sucesso.';
      setSuccessMsg(msg);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );

      await onBatchReceived();
    } catch (error: unknown) {
      const msg = getErrorMessage(
        error,
        'Erro ao registrar o recebimento do lote.',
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
      title="Registrar Recebimento de Lote"
      subtitle="Entrada física de mercadoria e atualização de custo médio"
    >
      <div className="mb-4 rounded-lg border border-blue-200 bg-brand-soft px-3.5 py-2.5 text-xs text-ink">
        <p className="font-medium text-brand">Regras de Recebimento</p>
        <p className="mt-0.5 text-ink-muted">
          Produtos perecíveis exigem <strong>Data de Validade</strong> e{' '}
          <strong>Evidência (URL)</strong> obrigatórias (RN-REC-003). A
          conciliação com NF-e (tolerância de 2%, RN-REC-001) é validada no
          servidor.
        </p>
      </div>

      {errorMsg && (
        <div className="mb-4">
          <StateMessage
            variant="error"
            title="Falha no recebimento"
            message={errorMsg}
          />
        </div>
      )}

      {successMsg && (
        <div className="mb-4">
          <StateMessage
            variant="success"
            title="Recebimento confirmado"
            message={successMsg}
          />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="ID do Produto"
            name="produtoId"
            type="number"
            required
            min={1}
            value={produtoId}
            onChange={(e) => setProdutoId(e.target.value)}
            placeholder="Ex: 101"
          />

          <Input
            label="Número do Lote"
            name="numeroLote"
            type="text"
            required
            value={numeroLote}
            onChange={(e) => setNumeroLote(e.target.value)}
            placeholder="Ex: LOTE-ABC-123"
          />

          <Input
            label="Quantidade"
            name="quantidade"
            type="number"
            step="any"
            inputMode="decimal"
            required
            min="0.001"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            placeholder="Ex: 50 ou 12.5"
          />

          <Input
            label="Custo de Aquisição (R$)"
            name="custoAquisicao"
            type="number"
            required
            step="0.01"
            min="0.01"
            value={custoAquisicao}
            onChange={(e) => setCustoAquisicao(e.target.value)}
            placeholder="Ex: 25.50"
          />

          <Input
            label="Data de Validade"
            name="validade"
            type="date"
            value={validade}
            onChange={(e) => setValidade(e.target.value)}
            hint="Obrigatória para perecíveis (RN-REC-003)"
          />

          <Input
            label="ID da NF-e"
            name="notaFiscalId"
            type="number"
            min={1}
            value={notaFiscalId}
            onChange={(e) => onNotaFiscalIdChange(e.target.value)}
            placeholder="Opcional"
            hint="Vincular à NF-e processada (RN-REC-001)"
          />

          <div className="sm:col-span-2">
            <Input
              label="Evidência (URL)"
              name="evidenciaUrl"
              type="url"
              value={evidenciaUrl}
              onChange={(e) => setEvidenciaUrl(e.target.value)}
              placeholder="https://exemplo.com/evidencia.jpg"
              hint="Obrigatória para perecíveis (RN-REC-003)"
            />
          </div>
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            icon={<PackagePlus className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            {submitting ? 'Registrando...' : 'Confirmar Recebimento'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
