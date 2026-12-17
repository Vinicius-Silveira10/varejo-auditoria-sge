'use client';

import { StagePlaceholderPage } from '@/components/layout/StagePlaceholderPage';

export default function SaidasPage() {
  return (
    <StagePlaceholderPage
      title="Saídas"
      subtitle="Expedição simplificada por cliente, destino e lote"
      description="O fluxo direto de Saídas com vínculo de cliente, lote específico e despacho em 1 passo será entregue na Etapa 4. Utilize os atalhos abaixo para a operação completa."
      shortcuts={[
        {
          label: 'Expedição (Picking)',
          href: '/picking',
          description: 'Separar, conferir e expedir pedidos',
        },
        {
          label: 'Movimentações',
          href: '/movements',
          description: 'Registrar e consultar histórico de baixas',
        },
      ]}
    />
  );
}
