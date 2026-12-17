'use client';

import { StagePlaceholderPage } from '@/components/layout/StagePlaceholderPage';

export default function EntradasPage() {
  return (
    <StagePlaceholderPage
      title="Entradas"
      subtitle="Recebimento simplificado em kg e armazenagem"
      description="O fluxo unificado de Entradas em kg será entregue na Etapa 4. Você já pode registrar recebimentos e efetivar armazenagem pelas telas avançadas abaixo."
      shortcuts={[
        {
          label: 'Recebimento',
          href: '/',
          description: 'Cadastrar lotes recebidos e importar NF-e',
        },
        {
          label: 'Armazenagem (Putaway)',
          href: '/putaway',
          description: 'Alocar lotes pendentes nos endereços',
        },
      ]}
    />
  );
}
