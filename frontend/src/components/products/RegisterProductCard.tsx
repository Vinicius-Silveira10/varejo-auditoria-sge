'use client';

import * as React from 'react';
import { PackagePlus } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import {
  registerProduct,
  type ThermalZone,
} from '@/services/products.service';

const THERMAL_ZONES: ThermalZone[] = ['SECO', 'REFRIGERADO', 'CONGELADO'];

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function RegisterProductCard() {
  const zoneSelectId = React.useId();
  const perecivelId = React.useId();

  const [sku, setSku] = React.useState('');
  const [descricao, setDescricao] = React.useState('');
  const [categoria, setCategoria] = React.useState('');
  const [tipoZonaRequerida, setTipoZonaRequerida] =
    React.useState<ThermalZone>('SECO');
  const [perecivel, setPerecivel] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const trimmedSku = sku.trim();
    const trimmedDesc = descricao.trim();
    const trimmedCat = categoria.trim();

    if (!trimmedSku || !trimmedDesc || !trimmedCat) {
      setErrorMsg('Preencha SKU, Descrição e Categoria.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await registerProduct({
        sku: trimmedSku,
        descricao: trimmedDesc,
        categoria: trimmedCat,
        perecivel,
        tipoZonaRequerida,
      });

      const msg = response.message || 'Produto registrado com sucesso.';
      setSuccessMsg(msg);
      setSku('');
      setDescricao('');
      setCategoria('');
      setTipoZonaRequerida('SECO');
      setPerecivel(false);

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao cadastrar produto.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Cadastrar Produto"
      subtitle="Novo item no catálogo (RN-PROD-001: SKU único)"
      action={<Badge variant="info">GESTOR / ADMIN</Badge>}
    >
      <div className="space-y-4">
        {errorMsg && (
          <StateMessage
            variant="error"
            title="Falha no cadastro"
            message={errorMsg}
          />
        )}

        {successMsg && (
          <StateMessage
            variant="success"
            title="Produto cadastrado"
            message={successMsg}
          />
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="SKU"
              name="sku"
              type="text"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="Ex: SKU-ARROZ-5KG"
            />

            <Input
              label="Categoria"
              name="categoria"
              type="text"
              required
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              placeholder="Ex: Mercearia"
            />

            <div className="sm:col-span-2">
              <Input
                label="Descrição"
                name="descricao"
                type="text"
                required
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex: Arroz Tipo 1 Pacote 5kg"
              />
            </div>

            <div className="w-full space-y-1.5">
              <label
                htmlFor={zoneSelectId}
                className="block text-sm font-medium text-ink"
              >
                Zona Térmica
              </label>
              <select
                id={zoneSelectId}
                name="tipoZonaRequerida"
                value={tipoZonaRequerida}
                onChange={(e) =>
                  setTipoZonaRequerida(e.target.value as ThermalZone)
                }
                className="w-full min-h-11 rounded-lg border border-[#CBD5E1] bg-page px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                {THERMAL_ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label
                htmlFor={perecivelId}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-[#CBD5E1] bg-page px-3 py-2 text-sm font-medium text-ink hover:bg-subtle"
              >
                <input
                  id={perecivelId}
                  type="checkbox"
                  checked={perecivel}
                  onChange={(e) => setPerecivel(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                />
                <span>Produto perecível</span>
              </label>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            icon={<PackagePlus className="h-4 w-4" />}
            className="w-full"
          >
            {submitting ? 'Cadastrando...' : 'Cadastrar Produto'}
          </Button>
        </form>
      </div>
    </Card>
  );
}
