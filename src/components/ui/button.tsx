import * as React from 'react';
import { cn } from '@/lib/cn';

const variants = {
  primary: 'bg-brand text-brand-fg hover:bg-brand/80',
  outline: 'border border-foreground/70 text-foreground hover:bg-foreground hover:text-surface',
  ghost: 'text-foreground/80 hover:bg-surface-3 hover:text-foreground',
  danger: 'bg-danger text-white hover:opacity-90',
} as const;

const sizes = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-7 text-base',
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

const base =
  'inline-flex items-center justify-center gap-2 rounded-card font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50';

/** Shared class string so a `next/link` can be styled identically to a Button. */
export function buttonClass(opts: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(base, variants[opts.variant ?? 'primary'], sizes[opts.size ?? 'md'], opts.className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', type = 'button', ...props },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClass({ variant, size, className })} {...props} />;
});
