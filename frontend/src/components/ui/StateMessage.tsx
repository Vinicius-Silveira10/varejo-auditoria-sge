import * as React from 'react';
import { AlertCircle, CheckCircle2, Inbox, Loader2 } from 'lucide-react';
import { Button } from './Button';

export type StateVariant = 'loading' | 'empty' | 'error' | 'success';

export interface StateMessageProps {
  variant: StateVariant;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function StateMessage({
  variant,
  title,
  message,
  actionLabel,
  onAction,
  className = '',
}: StateMessageProps) {
  const isError = variant === 'error';
  const role = isError ? 'alert' : 'status';

  const containerStyle =
    variant === 'error'
      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
      : variant === 'success'
        ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
        : 'bg-subtle border-border text-ink';

  const Icon =
    variant === 'loading'
      ? Loader2
      : variant === 'error'
        ? AlertCircle
        : variant === 'success'
          ? CheckCircle2
          : Inbox;

  return (
    <div
      role={role}
      className={[
        'flex flex-col gap-3 rounded-lg border p-4 text-sm sm:flex-row sm:items-center sm:justify-between',
        containerStyle,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-start gap-3">
        <Icon
          className={[
            'mt-0.5 h-5 w-5 shrink-0',
            variant === 'loading' ? 'animate-spin text-brand' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-hidden="true"
        />
        <div>
          {title && <p className="font-semibold">{title}</p>}
          <p className={variant === 'empty' ? 'text-ink-muted' : ''}>
            {message}
          </p>
        </div>
      </div>

      {actionLabel && onAction && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onAction}
          className="shrink-0"
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
