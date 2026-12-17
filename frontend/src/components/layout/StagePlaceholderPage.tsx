'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { getUser } from '@/lib/api';
import { AppShell } from './AppShell';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

export interface StageShortcut {
  label: string;
  href: string;
  description: string;
}

export interface StagePlaceholderPageProps {
  title: string;
  subtitle: string;
  description: string;
  shortcuts: StageShortcut[];
}

export function StagePlaceholderPage({
  title,
  subtitle,
  description,
  shortcuts,
}: StagePlaceholderPageProps) {
  const router = useRouter();
  const [authorized] = React.useState<boolean>(() => Boolean(getUser()));

  React.useEffect(() => {
    if (!authorized) {
      router.push('/login');
    }
  }, [authorized, router]);

  if (!authorized) {
    return null;
  }

  return (
    <AppShell title={title}>
      <div className="max-w-3xl space-y-6">
        <Card
          title={title}
          subtitle={subtitle}
          action={<Badge variant="info">Em construção — Etapa 4</Badge>}
        >
          <p className="text-sm leading-relaxed text-ink-muted">
            {description}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {shortcuts.map((shortcut) => (
              <Link
                key={shortcut.href}
                href={shortcut.href}
                className="group flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-subtle px-4 py-3 text-left transition-colors hover:border-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink group-hover:text-brand">
                    {shortcut.label}
                  </p>
                  <p className="truncate text-xs text-ink-muted">
                    {shortcut.description}
                  </p>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
