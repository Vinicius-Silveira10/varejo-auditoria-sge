'use client';

import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '@/components/ui/Card';
import { StateMessage } from '@/components/ui/StateMessage';
import type { DashboardSnapshot } from '@/services/dashboard.service';

export interface DashboardChartsProps {
  snapshot: DashboardSnapshot;
}

const CHART_COLORS = {
  blue: '#2563EB',
  green: '#16A34A',
  amber: '#D97706',
  red: '#DC2626',
} as const;

export function DashboardCharts({ snapshot }: DashboardChartsProps) {
  const percentData = [
    {
      name: 'Acurácia',
      valor: snapshot.acuracia ?? 0,
      color: CHART_COLORS.green,
    },
    {
      name: 'OTIF',
      valor: snapshot.otif ?? 0,
      color: CHART_COLORS.blue,
    },
    {
      name: 'Ocupação',
      valor: snapshot.ocupacao ?? 0,
      color: CHART_COLORS.amber,
    },
  ];

  const healthData = [
    {
      name: 'Pedidos',
      valor: snapshot.pedidosPendentes ?? 0,
      color: CHART_COLORS.blue,
    },
    {
      name: 'Recontagens',
      valor: snapshot.recontagens ?? 0,
      color: CHART_COLORS.amber,
    },
    {
      name: 'Dead Stock',
      valor: snapshot.deadStock ?? 0,
      color: CHART_COLORS.amber,
    },
    {
      name: 'Rupturas',
      valor: snapshot.rupturas ?? 0,
      color: CHART_COLORS.red,
    },
  ];

  const allHealthZero =
    snapshot.failedCount === 0 &&
    healthData.every((item) => item.valor === 0);

  return (
    <section
      aria-label="Gráficos gerenciais"
      className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <Card
        title="Indicadores Percentuais"
        subtitle="Acurácia, OTIF e Ocupação Global (0–100%)"
      >
        <figure aria-label="Gráfico de barras de indicadores percentuais">
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={percentData}
                margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
              >
                <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fill: '#475569', fontSize: 12 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                />
                <Tooltip
                  formatter={(val) => [`${val ?? 0}%`, 'Percentual']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="valor" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {percentData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="mt-3 flex flex-wrap gap-4 text-xs text-ink-muted">
            {percentData.map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span>
                  {item.name}: <strong className="text-ink">{item.valor}%</strong>
                </span>
              </span>
            ))}
          </figcaption>
        </figure>
      </Card>

      <Card
        title="Saúde & Pendências"
        subtitle="Pedidos pendentes, recontagens, dead stock e rupturas"
      >
        {allHealthZero ? (
          <StateMessage
            variant="empty"
            title="Operação sem pendências críticas"
            message="Nenhuma pendência, ruptura ou item parado acima de 90 dias registrado."
          />
        ) : (
          <figure aria-label="Gráfico de barras de saúde do estoque e pendências">
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart
                  data={healthData}
                  margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#475569', fontSize: 12 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                  />
                  <Tooltip
                    formatter={(val) => [val ?? 0, 'Quantidade']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="valor" radius={[6, 6, 0, 0]} maxBarSize={52}>
                    {healthData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <figcaption className="mt-3 flex flex-wrap gap-4 text-xs text-ink-muted">
              {healthData.map((item) => (
                <span
                  key={item.name}
                  className="inline-flex items-center gap-1.5"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>
                    {item.name}:{' '}
                    <strong className="text-ink">{item.valor}</strong>
                  </span>
                </span>
              ))}
            </figcaption>
          </figure>
        )}
      </Card>
    </section>
  );
}
