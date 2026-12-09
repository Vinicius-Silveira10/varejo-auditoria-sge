'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { apiFetch, setUser } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StateMessage } from '@/components/ui/StateMessage';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [senhaBruta, setSenhaBruta] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const router = useRouter();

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

      router.push('/');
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
      <div aria-hidden="true" className="h-1.5 w-full bg-brand" />

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <Card className="w-full max-w-sm p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-semibold text-ink">SGE Fortal</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Acesso ao sistema de gestão e auditoria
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
              placeholder="admin@fortal.com.br"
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
              {loading ? 'Entrando...' : 'Entrar'}
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}
