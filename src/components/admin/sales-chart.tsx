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

export function SalesChart({ data }: { data: { label: string; naira: number }[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="rgb(var(--muted))" />
          <YAxis
            tick={{ fontSize: 11 }}
            stroke="rgb(var(--muted))"
            tickFormatter={(v: number) => `₦${(v / 1000).toFixed(0)}k`}
          />
          <Tooltip
            formatter={(v: number) => [`₦${v.toLocaleString('en-NG')}`, 'Sales']}
            contentStyle={{
              background: 'rgb(var(--surface))',
              border: '1px solid rgb(var(--border))',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Bar dataKey="naira" fill="rgb(var(--accent))" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
