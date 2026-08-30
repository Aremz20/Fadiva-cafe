'use client';

import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  className?: string;
}) {
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(max ? Math.min(max, value + 1) : value + 1);

  return (
    <div className={cn('inline-flex items-center rounded-card border border-border', className)}>
      <button
        type="button"
        onClick={dec}
        disabled={value <= min}
        className="flex h-10 w-10 items-center justify-center rounded-l-card text-foreground/80 hover:bg-surface-3 disabled:opacity-40"
        aria-label="Decrease quantity"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-10 text-center text-sm tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={inc}
        disabled={max ? value >= max : false}
        className="flex h-10 w-10 items-center justify-center rounded-r-card text-foreground/80 hover:bg-surface-3 disabled:opacity-40"
        aria-label="Increase quantity"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
