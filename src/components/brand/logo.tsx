import { cn } from '@/lib/cn';

/**
 * Fadiva mark — a shopping cart fused with a fork, echoing the
 * "Supermarket & Café" identity. Pure SVG, currentColor-driven.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn('h-8 w-8', className)} aria-hidden="true" fill="none">
      <path
        d="M6 9h5l2.2 3M13.2 12l3.4 15.5a3 3 0 0 0 2.93 2.35h13.2a3 3 0 0 0 2.9-2.2L41 14.5H15"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="37" r="2.6" fill="currentColor" />
      <circle cx="33" cy="37" r="2.6" fill="currentColor" />
      {/* fork tines rising from the cart */}
      <path
        d="M27 14.5V6M31 14.5V6M23 14.5V6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Stand-in until Fadiva sends the official logo files: the cart mark beside the
 * name, with the yellow F of the printed logo.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-foreground', className)}>
      <LogoMark />
      <span className="font-display text-[1.7rem] font-black leading-none tracking-tight">
        <span className="text-brand">F</span>adiva
      </span>
    </span>
  );
}
