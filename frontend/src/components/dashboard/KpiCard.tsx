import * as React from 'react';
import { Card } from '@/components/ui/Card';

export type KpiTone = 'default' | 'info' | 'success' | 'warning' | 'danger';

export interface KpiCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  tone?: KpiTone;
  subtext?: string;
  isPositiveEmpty?: boolean;
}

const valueToneClasses: Record<KpiTone, string> = {
  default: 'text-ink',
  info: 'text-[#2563EB]',
  success: 'text-[#16A34A]',
  warning: 'text-[#D97706]',
  danger: 'text-[#DC2626]',
};

const iconToneClasses: Record<KpiTone, string> = {
  default: 'bg-subtle text-ink-muted',
  info: 'bg-[#EFF6FF] text-[#2563EB]',
  success: 'bg-[#F0FDF4] text-[#16A34A]',
  warning: 'bg-[#FFFBEB] text-[#D97706]',
  danger: 'bg-[#FEF2F2] text-[#DC2626]',
};

export function KpiCard({
  title,
  value,
  icon,
  tone = 'default',
  subtext,
  isPositiveEmpty = false,
}: KpiCardProps) {
  return (
    <Card className="flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <h3
          className="text-xs font-medium uppercase tracking-wider text-ink-muted"
          title={subtext}
        >
          {title}
        </h3>
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl p-2.5 ${iconToneClasses[tone]}`}
        >
          {icon}
        </span>
      </div>

      <p
        className={[
          'mt-3 tabular-nums',
          isPositiveEmpty
            ? 'text-base font-medium text-[#16A34A]'
            : `text-2xl font-semibold ${valueToneClasses[tone]}`,
        ].join(' ')}
      >
        {value}
      </p>

      {subtext && <p className="mt-2 text-xs text-ink-muted">{subtext}</p>}
    </Card>
  );
}
