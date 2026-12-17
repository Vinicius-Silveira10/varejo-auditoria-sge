'use client';

import { StagePlaceholderPage } from '@/components/layout/StagePlaceholderPage';

export default function InicioPage() {
  return (
    <StagePlaceholderPage
      title="Início"
      subtitle="Resumo operacional e atalhos rápidos do SGE Fortal"
      description="Esta visão simplificada será conectada aos indicadores diários na Etapa 4. Enquanto isso, utilize os atalhos abaixo ou o menu Avançado para acessar todas as telas operacionais existentes."
      shortcuts={[
        {
          label: 'Dashboard Gerencial',
          href: '/dashboard',
          description: 'KPIs em tempo real e saúde do estoque',
        },
        {
          label: 'Recebimento',
          href: '/',
          description: 'Registrar entrada de lotes e NF-e XML',
        },
      ]}
    />
  );
}
