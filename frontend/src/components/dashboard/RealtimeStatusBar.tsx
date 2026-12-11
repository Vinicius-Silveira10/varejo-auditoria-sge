'use client';

import * as React from 'react';
import { RefreshCw, Wifi, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

export interface RealtimeStatusBarProps {
  wsConnected: boolean;
  lastUpdatedAt: string | null;
  refreshing: boolean;
  onRefresh: () => void;
}

export function RealtimeStatusBar({
  wsConnected,
  lastUpdatedAt,
  refreshing,
  onRefresh,
}: RealtimeStatusBarProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-page px-4 py-3 shadow-xs">
      <div className="flex flex-wrap items-center gap-3">
        {wsConnected ? (
          <Badge variant="success">
            <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ao vivo</span>
          </Badge>
        ) : (
          <Badge variant="info">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Polling 30s</span>
          </Badge>
        )}

        <span className="text-xs text-ink-muted">
          {lastUpdatedAt
            ? `Última atualização: ${lastUpdatedAt}`
            : 'Aguardando atualização'}
        </span>
      </div>

      <Button
        variant="secondary"
        size="sm"
        loading={refreshing}
        onClick={onRefresh}
        icon={<RefreshCw className="h-4 w-4" />}
      >
        Atualizar
      </Button>
    </div>
  );
}
