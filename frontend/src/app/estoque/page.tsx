'use client';

import { StagePlaceholderPage } from '@/components/layout/StagePlaceholderPage';

export default function EstoquePage() {
  return (
    <StagePlaceholderPage
      title="Estoque"
      subtitle="Consulta consolidada de saldos em kg, lotes e validades"
      description="A consulta unificada de Estoque com alertas de saldo mínimo em kg e rastreio por lote será entregue na Etapa 4. Enquanto isso, acesse os módulos correspondentes abaixo."
      shortcuts={[
        {
          label: 'Produtos & Lotes',
          href: '/products',
          description: 'Alertas FEFO e consulta por etiqueta',
        },
        {
          label: 'Inventário',
          href: '/inventory',
          description: 'Contagem cega e relatórios de acurácia',
        },
      ]}
    />
  );
}
