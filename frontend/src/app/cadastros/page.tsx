'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Boxes, MapPin, Users } from 'lucide-react';
import { getUser } from '@/lib/api';
import { AppShell } from '@/components/layout/AppShell';
import { ProductsTab } from '@/components/cadastros/ProductsTab';
import { ClientsTab } from '@/components/cadastros/ClientsTab';
import { AddressesTab } from '@/components/cadastros/AddressesTab';

type CadastroTabId = 'produtos' | 'clientes' | 'enderecos';

const TABS: Array<{
  id: CadastroTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'produtos', label: 'Produtos (Pigmentos)', icon: Boxes },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'enderecos', label: 'Endereços', icon: MapPin },
];

export default function CadastrosPage() {
  const router = useRouter();
  const [authorized] = React.useState<boolean>(() => Boolean(getUser()));
  const [activeTab, setActiveTab] = React.useState<CadastroTabId>('produtos');

  React.useEffect(() => {
    if (!authorized) {
      router.push('/login');
    }
  }, [authorized, router]);

  if (!authorized) {
    return null;
  }

  return (
    <AppShell title="Cadastros">
      <div className="space-y-6">
        <div
          role="tablist"
          aria-label="Seções de cadastro"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-white p-1"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={[
                  'inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-sm transition-colors cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                  selected
                    ? 'bg-brand-soft font-semibold text-brand'
                    : 'text-ink-muted hover:bg-subtle hover:text-ink',
                ].join(' ')}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
        >
          {activeTab === 'produtos' && <ProductsTab />}
          {activeTab === 'clientes' && <ClientsTab />}
          {activeTab === 'enderecos' && <AddressesTab />}
        </div>
      </div>
    </AppShell>
  );
}
