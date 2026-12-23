'use client';

import * as React from 'react';
import { MapPinPlus } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';
import { registerAddress } from '@/services/addresses.service';

export interface RegisterAddressCardProps {
  onAddressRegistered?: () => void | Promise<void>;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function RegisterAddressCard({
  onAddressRegistered,
}: RegisterAddressCardProps) {
  const [codigo, setCodigo] = React.useState('');
  const [zona, setZona] = React.useState('');
  const [capacidade, setCapacidade] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const trimmedCodigo = codigo.trim();
    const trimmedZona = zona.trim();
    const parsedCapacidade = Number.parseFloat(capacidade.replace(',', '.'));

    if (!trimmedCodigo || !trimmedZona) {
      setErrorMsg('Preencha Código e Zona do endereço.');
      return;
    }

    if (Number.isNaN(parsedCapacidade) || parsedCapacidade <= 0) {
      setErrorMsg('Informe uma Capacidade válida (> 0).');
      return;
    }

    setSubmitting(true);
    try {
      const response = await registerAddress({
        codigo: trimmedCodigo,
        zona: trimmedZona,
        capacidade: parsedCapacidade,
      });

      const msg = response.message || 'Endereço registrado com sucesso.';
      setSuccessMsg(msg);
      setCodigo('');
      setZona('');
      setCapacidade('');

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: msg },
        }),
      );

      if (onAddressRegistered) {
        await onAddressRegistered();
      }
    } catch (error: unknown) {
      const msg = getErrorMessage(error, 'Erro ao cadastrar endereço.');
      if (msg !== 'Sessão expirada' && msg !== 'Rate limit atingido') {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card
      title="Cadastrar Endereço"
      subtitle="Novo endereço logístico no CD (RN-ARM-001: código único)"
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
            title="Endereço cadastrado"
            message={successMsg}
          />
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Input
            label="Código"
            name="codigo"
            type="text"
            required
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Ex: A-01-01"
          />

          <Input
            label="Zona"
            name="zona"
            type="text"
            required
            value={zona}
            onChange={(e) => setZona(e.target.value)}
            placeholder="Ex: ZONA-A"
          />

          <Input
            label="Capacidade"
            name="capacidade"
            type="number"
            step="any"
            inputMode="decimal"
            min="0.001"
            required
            value={capacidade}
            onChange={(e) => setCapacidade(e.target.value)}
            placeholder="Ex: 100 ou 250.5"
          />

          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            icon={<MapPinPlus className="h-4 w-4" />}
            className="w-full"
          >
            {submitting ? 'Cadastrando...' : 'Cadastrar Endereço'}
          </Button>
        </form>
      </div>
    </Card>
  );
}
