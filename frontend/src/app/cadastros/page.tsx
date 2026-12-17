'use client';

import { StagePlaceholderPage } from '@/components/layout/StagePlaceholderPage';

export default function CadastrosPage() {
  return (
    <StagePlaceholderPage
      title="Cadastros"
      subtitle="Gestão de clientes, produtos e endereços"
      description="A central de Cadastros (Clientes, Produtos e Endereços) será entregue na Etapa 4. Você já pode gerenciar produtos e endereços nas telas avançadas abaixo."
      shortcuts={[
        {
          label: 'Produtos & Lotes',
          href: '/products',
          description: 'Cadastro, curva ABC e desativação',
        },
        {
          label: 'Endereços',
          href: '/addresses',
          description: 'Capacidade, zonas térmicas e sugestões',
        },
      ]}
    />
  );
}
