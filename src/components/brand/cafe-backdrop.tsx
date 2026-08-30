import { cn } from '@/lib/cn';

/**
 * "Live" café backdrop for the home hero — a warm ambient scene with a slow
 * light glow, a rising ribbon of steam off a cup and drifting light motes.
 * Pure CSS/SVG (no video, no external asset); freezes under
 * `prefers-reduced-motion`. Animation classes/keyframes are in globals.css.
 */
export function CafeBackdrop({ className }: { className?: string }) {
  const motes = [
    { left: '12%', top: '68%', size: 5, dur: 15, delay: 0 },
    { left: '24%', top: '82%', size: 3, dur: 19, delay: 3 },
    { left: '38%', top: '58%', size: 4, dur: 17, delay: 7 },
    { left: '52%', top: '76%', size: 3, dur: 22, delay: 1 },
    { left: '63%', top: '40%', size: 6, dur: 14, delay: 5 },
    { left: '71%', top: '66%', size: 3, dur: 20, delay: 9 },
    { left: '82%', top: '52%', size: 4, dur: 16, delay: 2 },
    { left: '90%', top: '72%', size: 5, dur: 18, delay: 6 },
  ];

  return (
    <div className={cn('cafe-backdrop pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden="true">
      {/* window light */}
      <div className="cafe-glow absolute -right-24 -top-32 h-[28rem] w-[28rem] rounded-full bg-gold-300/25 blur-[90px]" />

      {/* drifting light motes */}
      {motes.map((m, i) => (
        <span
          key={i}
          className="cafe-mote absolute rounded-full bg-gold-200/60"
          style={{
            left: m.left,
            top: m.top,
            width: m.size,
            height: m.size,
            animationDuration: `${m.dur}s`,
            animationDelay: `${m.delay}s`,
          }}
        />
      ))}

      {/* cup + steam, lower-left */}
      <svg
        viewBox="0 0 200 200"
        className="absolute -bottom-6 left-[4%] h-64 w-64 text-accent/25 sm:left-[8%]"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g className="cafe-steam" stroke="currentColor" strokeWidth="4">
          <path d="M84 96c-8-10 8-18 0-30s8-18 0-30" />
          <path d="M104 96c-8-12 8-20 0-32s8-16 0-28" />
          <path d="M124 96c-8-10 8-16 0-28s8-18 0-28" />
        </g>
        <path d="M56 104h96v34a34 34 0 0 1-34 34H90a34 34 0 0 1-34-34z" />
        <path d="M152 110h14a20 20 0 0 1 0 40h-8" />
        <path d="M48 182h112" />
      </svg>

      {/* scrim so hero text stays legible */}
      <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/85 to-surface/40" />
      <div className="absolute inset-0 bg-gradient-to-t from-surface/90 via-transparent to-surface/30" />
    </div>
  );
}
