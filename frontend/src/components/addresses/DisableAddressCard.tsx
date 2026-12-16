'use client';

import * as React from 'react';
import { Ban } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';

export interface DisableAddressCardProps {
  disabling: boolean;
  errorMsg: string;
  successMsg: string;
  onDisableById: (id: number) => void | Promise<void>;
}

export function DisableAddressCard({
  disabling,
  errorMsg,
  successMsg,
  onDisableById,
}: DisableAddressCardProps) {
  const [addressId, setAddressId] = React.useState('');
  const [localError, setLocalError] = React.useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError('');

    const parsedId = Number.parseInt(addressId, 10);
    if (Number.isNaN(parsedId) || parsedId < 1) {
      setLocalError('Informe um ID do Endereço válido (>= 1).');
      return;
    }

    await onDisableById(parsedId);
    setAddressId('');
  };

  return (
    <Card
      title="Desativar Endereço por ID"
      subtitle="Desativação bloqueada se houver saldo ou for o último da zona (RN-ARM-002/003)"
      action={<Badge variant="info">GESTOR / ADMIN</Badge>}
    >
      <div className="space-y-4">
        {(localError || errorMsg) && (
          <StateMessage
            variant="error"
            title="Desativação bloqueada"
            message={localError || errorMsg}
          />
        )}

        {successMsg && (
          <StateMessage
            variant="success"
            title="Endereço desativado"
            message={successMsg}
          />
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Input
            label="ID do Endereço"
            name="disableAddressId"
            type="number"
            min={1}
            required
            value={addressId}
            onChange={(e) => setAddressId(e.target.value)}
            placeholder="Ex: 5"
          />

          <Button
            type="submit"
            variant="danger"
            loading={disabling}
            icon={<Ban className="h-4 w-4" />}
            className="w-full"
          >
            {disabling ? 'Desativando...' : 'Desativar Endereço'}
          </Button>
        </form>
      </div>
    </Card>
  );
}
