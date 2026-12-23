import Image from 'next/image';
import { cn } from '@/lib/cn';

/**
 * "Live" backdrop for the home hero: a real plate of food with a slow push-in,
 * a warm light glow and drifting light motes. Freezes under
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
      {/* phone: the plate fills the top and the words sit under it; desktop: it fills the right */}
      <div className="absolute inset-x-0 top-0 h-[19rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_45%,transparent)] sm:h-[24rem] lg:left-[34%] lg:h-full lg:[mask-image:linear-gradient(to_right,transparent,black_45%)]">
        <Image
          src="/images/home/hero.webp"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 66vw, 100vw"
          className="cafe-photo object-cover object-[50%_45%]"
        />
      </div>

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
    </div>
  );
}
