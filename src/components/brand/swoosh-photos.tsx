import Image from 'next/image';

/**
 * The picture band from Fadiva's flyers: food and shop side by side on a slant,
 * held between two sweeping curves. Decorative, so hidden from screen readers.
 */
export function SwooshPhotos() {
  return (
    <div className="relative h-64 overflow-hidden sm:h-[26rem] lg:h-[32rem]" aria-hidden="true">
      <div className="absolute inset-y-0 left-0 w-[56%] [clip-path:polygon(0_0,100%_0,78.6%_100%,0_100%)]">
        <Image src="/images/home/hero.webp" alt="" fill priority sizes="60vw" className="object-cover object-[50%_45%]" />
      </div>
      <div className="absolute inset-y-0 right-0 w-[56%] [clip-path:polygon(calc(21.4%_+_8px)_0,100%_0,100%_100%,8px_100%)]">
        <Image src="/images/home/supermarket.webp" alt="" fill priority sizes="60vw" className="object-cover object-center" />
      </div>
      <svg viewBox="0 0 1440 140" preserveAspectRatio="none" className="absolute inset-x-0 -top-px h-[26%] w-full">
        <path d="M0 0H1440V80Q720 196 0 80Z" className="fill-foreground" />
        <path d="M0 0H1440V64Q720 188 0 64Z" className="fill-brand" />
        <path d="M0 0H1440V14Q720 178 0 14Z" className="fill-surface" />
      </svg>
      <svg viewBox="0 0 1440 140" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-[20%] w-full">
        <path d="M0 140H1440V84Q720 -44 0 84Z" className="fill-brand" />
        <path d="M0 140H1440V124Q720 -34 0 124Z" className="fill-surface" />
      </svg>
    </div>
  );
}
