'use client';

import * as React from 'react';
import { Upload } from 'lucide-react';
import {
  processNfeXmlEntry,
  type ProcessNfeResult,
} from '@/services/entradas.service';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StateMessage } from '@/components/ui/StateMessage';

export interface NfeXmlImportCardProps {
  onProcessed: () => Promise<void> | void;
}

export function NfeXmlImportCard({ onProcessed }: NfeXmlImportCardProps) {
  const [xmlContent, setXmlContent] = React.useState('');
  const [processing, setProcessing] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [result, setResult] = React.useState<ProcessNfeResult['data'] | null>(
    null,
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setXmlContent(reader.result);
        setErrorMsg('');
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setResult(null);

    if (!xmlContent.trim()) {
      setErrorMsg('Carregue um arquivo .xml ou cole o conteúdo da NF-e.');
      return;
    }

    setProcessing(true);
    try {
      const response = await processNfeXmlEntry(xmlContent);
      setResult(response.data);
      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: {
            type: 'success',
            message: 'NF-e processada com sucesso!',
          },
        }),
      );
      await onProcessed();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao processar XML da NF-e.',
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Card
      title="Importar XML NF-e"
      subtitle="Processe notas fiscais eletrônicas com geração automática de lotes (RN-REC-001/002)"
      action={<Badge variant="info">GESTOR / ADMIN</Badge>}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && <StateMessage variant="error" message={errorMsg} />}

        <div className="space-y-1.5">
          <label
            htmlFor="entry-nfe-file"
            className="block text-sm font-medium text-ink"
          >
            Arquivo XML (.xml)
          </label>
          <input
            id="entry-nfe-file"
            type="file"
            accept=".xml,text/xml"
            onChange={handleFileChange}
            className="block w-full text-sm text-ink-muted file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-border file:bg-subtle file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink hover:file:bg-slate-100"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="entry-nfe-xml"
            className="block text-sm font-medium text-ink"
          >
            Ou cole o conteúdo XML da NF-e
          </label>
          <textarea
            id="entry-nfe-xml"
            rows={4}
            placeholder="<nfeProc>...</nfeProc>"
            value={xmlContent}
            onChange={(e) => setXmlContent(e.target.value)}
            className="w-full rounded-lg border border-border-strong bg-white p-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
        </div>

        <Button
          type="submit"
          variant="secondary"
          loading={processing}
          className="w-full sm:w-auto"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Processar NF-e
        </Button>

        {result && (
          <div className="space-y-2 rounded-xl border border-border bg-subtle p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={result.status === 'CONFERIDO' ? 'success' : 'warning'}
              >
                {result.status}
              </Badge>
              <span className="font-medium text-ink tabular-nums">
                Lotes gerados: {result.lotesGerados}
              </span>
            </div>
            {Array.isArray(result.divergencias) &&
              result.divergencias.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-amber-900">
                  {result.divergencias.map((div, idx) => (
                    <li key={idx}>
                      {typeof div === 'string' ? div : JSON.stringify(div)}
                    </li>
                  ))}
                </ul>
              )}
          </div>
        )}
      </form>
    </Card>
  );
}
