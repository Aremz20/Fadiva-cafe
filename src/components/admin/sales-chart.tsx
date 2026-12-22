'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const compact = new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 });

export function SalesChart({ data }: { data: { label: string; naira: number; orders: number }[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
          <XAxis dataKey="label" minTickGap={16} tick={{ fontSize: 11 }} stroke="rgb(var(--muted))" />
          <YAxis
            tick={{ fontSize: 11 }}
            stroke="rgb(var(--muted))"
            width={56}
            tickFormatter={(v: number) => `₦${compact.format(v)}`}
          />
          <Tooltip
            formatter={(v: number, _name, item: { payload?: { orders?: number } }) => [
              `₦${v.toLocaleString('en-NG')} from ${item.payload?.orders ?? 0} order(s)`,
              'Sales',
            ]}
            contentStyle={{
              background: 'rgb(var(--surface))',
              border: '1px solid rgb(var(--border))',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Bar dataKey="naira" fill="rgb(var(--accent))" radius={[3, 3, 0, 0]} maxBarSize={40} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
