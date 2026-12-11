'use client';

import * as React from 'react';
import { FileCode2, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  processNfeXml,
  type ProcessNfeResult,
} from '@/services/receiving.service';

export interface NfeXmlImportCardProps {
  onUseNotaFiscalId: (notaFiscalId: number) => void;
  onNfeProcessed?: () => void | Promise<void>;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function formatDivergence(item: Record<string, unknown> | string): string {
  if (typeof item === 'string') return item;
  const parts = Object.entries(item)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key}: ${String(value)}`);
  return parts.length > 0 ? parts.join(' | ') : 'Divergência identificada';
}

export function NfeXmlImportCard({
  onUseNotaFiscalId,
  onNfeProcessed,
}: NfeXmlImportCardProps) {
  const textareaId = React.useId();
  const fileInputId = React.useId();

  const [xmlContent, setXmlContent] = React.useState('');
  const [processing, setProcessing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [result, setResult] = React.useState<ProcessNfeResult['data'] | null>(
    null,
  );

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const text = await file.text();
    setXmlContent(text);
  };

  const handleProcessXml = async () => {
    const trimmed = xmlContent.trim();
    if (!trimmed) {
      setErrorMsg('Informe ou carregue o XML da NF-e antes de processar.');
      return;
    }

    setProcessing(true);
    setErrorMsg('');
    setResult(null);

    try {
      const response = await processNfeXml(trimmed);
      setResult(response.data);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: response.data.status === 'CONFERIDO' ? 'success' : 'warning',
            message: response.message || 'NF-e processada com sucesso.',
          },
        }),
      );

      if (onNfeProcessed) {
        await onNfeProcessed();
      }
    } catch (error: unknown) {
      const rawMsg = getErrorMessage(error, 'Erro ao processar XML da NF-e.');
      if (rawMsg === 'Sessão expirada' || rawMsg === 'Rate limit atingido') {
        return;
      }

      if (
        rawMsg.includes('RN-REC-002') ||
        rawMsg.includes('409') ||
        rawMsg.toLowerCase().includes('duplicad') ||
        rawMsg.toLowerCase().includes('já processada')
      ) {
        setErrorMsg(
          `NF-e duplicada (RN-REC-002): esta chave de acesso já foi processada anteriormente. (${rawMsg})`,
        );
      } else {
        setErrorMsg(rawMsg);
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Card
      title="Importar NF-e (XML)"
      subtitle="Conciliação fiscal e geração automática de lotes (GESTOR / ADMIN)"
      action={<Badge variant="info">XML NF-e</Badge>}
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor={fileInputId}
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            Carregar arquivo .xml
          </label>
          <label
            htmlFor={fileInputId}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#CBD5E1] bg-page px-4 py-2 text-sm font-medium text-ink hover:bg-subtle focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2"
          >
            <Upload className="h-4 w-4 text-brand" aria-hidden="true" />
            <span>Selecionar arquivo XML</span>
            <input
              id={fileInputId}
              type="file"
              accept=".xml,text/xml"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={textareaId}
            className="block text-sm font-medium text-ink"
          >
            Conteúdo XML da NF-e
          </label>
          <textarea
            id={textareaId}
            rows={5}
            value={xmlContent}
            onChange={(e) => setXmlContent(e.target.value)}
            placeholder="Cole aqui o conteúdo XML da NF-e..."
            className="w-full rounded-lg border border-[#CBD5E1] bg-page px-3 py-2 text-sm text-ink placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
          />
        </div>

        {errorMsg && (
          <StateMessage
            variant="error"
            title="Erro na importação da NF-e"
            message={errorMsg}
          />
        )}

        <div>
          <Button
            type="button"
            variant="secondary"
            loading={processing}
            disabled={processing || !xmlContent.trim()}
            onClick={handleProcessXml}
            icon={<FileCode2 className="h-4 w-4" />}
          >
            {processing ? 'Processando XML...' : 'Processar XML'}
          </Button>
        </div>

        {result && (
          <div
            className="rounded-lg border border-border bg-subtle p-4 space-y-3"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    result.status === 'CONFERIDO' ? 'success' : 'warning'
                  }
                >
                  {result.status}
                </Badge>
                <span className="text-sm font-medium text-ink tabular-nums">
                  NF-e #{result.notaFiscalId}
                </span>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onUseNotaFiscalId(result.notaFiscalId)}
              >
                Usar no formulário
              </Button>
            </div>

            <div className="text-xs text-ink-muted space-y-1">
              <p className="break-all">
                Chave de acesso:{' '}
                <span className="font-medium text-ink">
                  {result.chaveAcesso}
                </span>
              </p>
              <p className="tabular-nums">
                Lotes gerados:{' '}
                <span className="font-medium text-ink">
                  {result.lotesGerados}
                </span>
              </p>
            </div>

            {Array.isArray(result.divergencias) &&
              result.divergencias.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-[#FFFBEB] p-3 text-xs text-[#B45309]">
                  <p className="font-semibold">
                    Divergências encontradas ({result.divergencias.length}):
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {result.divergencias.map((divItem, index) => (
                      <li key={index}>{formatDivergence(divItem)}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        )}
      </div>
    </Card>
  );
}
