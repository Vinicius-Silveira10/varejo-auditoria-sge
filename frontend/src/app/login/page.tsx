'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Box } from 'lucide-react';
import { apiFetch, setUser } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';

type ProfileTabId = 'operador' | 'gestor' | 'admin';

interface ProfileTabConfig {
  id: ProfileTabId;
  label: string;
  title: string;
  description: string;
  placeholderEmail: string;
}

const PROFILE_TABS: ProfileTabConfig[] = [
  {
    id: 'operador',
    label: 'Operador',
    title: 'Acesso do Operador',
    description:
      'Entre para registrar recebimentos, armazenagem, separação e movimentações.',
    placeholderEmail: 'operador@fortal.com.br',
  },
  {
    id: 'gestor',
    label: 'Gestor',
    title: 'Acesso do Gestor',
    description:
      'Entre para acompanhar KPIs em tempo real, importar NF-e e auditar lotes.',
    placeholderEmail: 'gestor@fortal.com.br',
  },
  {
    id: 'admin',
    label: 'Admin',
    title: 'Acesso Administrativo',
    description:
      'Entre para gerenciar alçadas, aprovações e auditoria do sistema.',
    placeholderEmail: 'admin@fortal.com.br',
  },
];

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState<ProfileTabId>('operador');
  const [email, setEmail] = useState('');
  const [senhaBruta, setSenhaBruta] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const router = useRouter();

  const currentTab =
    PROFILE_TABS.find((tab) => tab.id === activeTab) ?? PROFILE_TABS[0];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const result = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, senhaBruta }),
      });
      if (result.user) {
        setUser(result.user);
      }

      window.dispatchEvent(
        new CustomEvent('custom-toast', {
          detail: { type: 'success', message: 'Login realizado com sucesso!' },
        }),
      );

      router.push('/inicio');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erro ao realizar login.';
      if (message !== 'Rate limit atingido') {
        setErrorMsg(message || 'Erro ao realizar login.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-page">
      <header className="h-16 border-b border-border bg-white">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center gap-2.5 px-4 sm:px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white">
            <Box className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="text-lg font-semibold text-ink">SGE Fortal</span>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-16">
        <section className="space-y-4 lg:col-span-7">
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
            Gestão Logística &amp; Auditoria de Estoque
          </h1>
          <p className="max-w-xl text-base text-ink-muted sm:text-lg">
            Controle ponta a ponta do Centro de Distribuição às lojas do
            Supermercado Fortal, com rastreabilidade FEFO, conciliação fiscal e
            inventário auditável.
          </p>
        </section>

        <section className="mx-auto w-full max-w-md lg:col-span-5 lg:ml-auto">
          <div
            role="tablist"
            aria-label="Perfil de acesso"
            className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-border bg-subtle p-1"
          >
            {PROFILE_TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls="login-tabpanel"
                  onClick={() => setActiveTab(tab.id)}
                  className={[
                    'min-h-11 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                    isSelected
                      ? 'bg-white font-semibold text-brand shadow-xs'
                      : 'font-medium text-ink-muted hover:text-ink',
                  ].join(' ')}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <Card
            role="tabpanel"
            id="login-tabpanel"
            aria-labelledby={`tab-${currentTab.id}`}
            className="p-6 sm:p-8"
          >
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-ink">
                {currentTab.title}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                {currentTab.description}
              </p>
            </div>

            {errorMsg && (
              <StateMessage
                variant="error"
                message={errorMsg}
                className="mb-5"
              />
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <Input
                label="E-mail"
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={currentTab.placeholderEmail}
              />

              <Input
                label="Senha"
                type="password"
                name="senhaBruta"
                autoComplete="current-password"
                required
                value={senhaBruta}
                onChange={(e) => setSenhaBruta(e.target.value)}
                placeholder="••••••••"
              />

              <Button
                type="submit"
                variant="primary"
                loading={loading}
                className="w-full"
              >
                <span>{loading ? 'Entrando...' : 'Entrar'}</span>
                {!loading && (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </form>
          </Card>
        </section>
      </main>

      <footer className="border-t border-border bg-white py-4 text-center text-xs text-ink-muted">
        © 2026 SGE Fortal. Todos os direitos reservados.
      </footer>
    </div>
  );
}
