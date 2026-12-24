import * as React from 'react';
import { cn } from '@/lib/cn';
import { formatNaira } from '@/lib/money';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-card border border-border bg-surface-2 shadow-card',
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = 'neutral',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: 'neutral' | 'gold' | 'success' | 'warning' | 'danger' }) {
  const tones = {
    neutral: 'bg-surface-3 text-muted',
    gold: 'bg-brand/40 text-foreground',
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning',
    danger: 'bg-danger/15 text-danger',
  } as const;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

/** Renders integer kobo as a Naira price. */
export function Price({
  kobo,
  className,
  decimals = true,
}: {
  kobo: number;
  className?: string;
  decimals?: boolean;
}) {
  return (
    <span className={cn('tabular-nums', className)}>{formatNaira(kobo, { decimals })}</span>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          'h-11 w-full rounded-card border border-border bg-surface px-3 text-base text-foreground placeholder:text-muted focus-visible:border-accent aria-[invalid=true]:border-danger sm:text-sm',
          className,
        )}
        {...props}
      />
    );
  },
);

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        'h-11 w-full rounded-card border border-border bg-surface px-3 text-base text-foreground focus-visible:border-accent aria-[invalid=true]:border-danger sm:text-sm',
        className,
      )}
      {...props}
    />
  );
});

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'w-full rounded-card border border-border bg-surface p-3 text-base text-foreground placeholder:text-muted focus-visible:border-accent aria-[invalid=true]:border-danger sm:text-sm',
        className,
      )}
      {...props}
    />
  );
});

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('mb-1.5 block text-sm font-medium text-foreground/90', className)} {...props} />;
}

export function FieldError({ children, id }: { children?: React.ReactNode; id?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm text-danger">
      {children}
    </p>
  );
}
