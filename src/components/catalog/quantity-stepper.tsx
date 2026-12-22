'use client';

import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
  className,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  /** What is being counted, for screen readers. */
  label?: string;
  className?: string;
}) {
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));

  return (
    <div className={cn('inline-flex items-center rounded-card border border-border', className)}>
      <button
        type="button"
        onClick={dec}
        disabled={value <= min}
        className="flex h-11 w-11 items-center justify-center rounded-l-card text-foreground/80 hover:bg-surface-3 disabled:opacity-40"
        aria-label={label ? `Fewer ${label}` : 'Decrease quantity'}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-10 text-center text-sm tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={inc}
        disabled={value >= max}
        className="flex h-11 w-11 items-center justify-center rounded-r-card text-foreground/80 hover:bg-surface-3 disabled:opacity-40"
        aria-label={label ? `More ${label}` : 'Increase quantity'}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
