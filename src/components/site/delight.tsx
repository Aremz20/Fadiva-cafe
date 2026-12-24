import Image from 'next/image';
import Link from 'next/link';
import { buttonClass } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { DELIGHT_SECTIONS, SECTION_META, type SectionSlug } from '@/lib/sections';
import { whatsappContactLink } from '@/server/whatsapp';

/** Page heading in its arm's colour, as on the flyer: black for the shop, yellow for the food. */
export function ArmBanner({
  tone,
  photo,
  children,
}: {
  tone: 'supermarket' | 'delight';
  photo: string;
  children: React.ReactNode;
}) {
  return (
    <header
      className={cn(
        'relative overflow-hidden rounded-card',
        tone === 'supermarket' ? 'theme-ink bg-surface text-foreground' : 'bg-brand text-brand-fg',
      )}
    >
      <div className="absolute inset-y-0 right-0 w-[36%] [clip-path:ellipse(100%_120%_at_100%_50%)] sm:w-1/2">
        <Image src={photo} alt="" fill priority sizes="50vw" className="object-cover" />
      </div>
      <div className="relative w-[64%] px-5 py-8 sm:w-1/2 sm:px-10 sm:py-16">{children}</div>
    </header>
  );
}

/** Moves between the three parts of Fadiva's Delight. */
export function DelightTabs({ current }: { current?: SectionSlug }) {
  return (
    <nav aria-label="Fadiva’s Delight" className="mb-4 flex gap-1 overflow-x-auto">
      {DELIGHT_SECTIONS.map((slug) => (
        <Link
          key={slug}
          href={`/${slug}`}
          aria-current={slug === current ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-11 items-center border-b-4 px-3 font-semibold sm:px-4',
            slug === current ? 'border-brand' : 'border-transparent text-muted hover:text-foreground',
          )}
        >
          {SECTION_META[slug].label}
        </Link>
      ))}
    </nav>
  );
}

const EXPERIENCE = [
  { title: 'Read', text: 'Pick a book from our library café and settle in with a drink.' },
  { title: 'Play', text: 'Bring friends and take over a table game.' },
  { title: 'Work', text: 'Use our workstation when you need to get something done.' },
  { title: 'Meet in private', text: 'Ask us about the private area for a quieter moment.' },
];

/** What the café offers beyond the menu. Words only until Fadiva sends its own photos. */
export function Experience({ className }: { className?: string }) {
  const chat = whatsappContactLink('Hello Fadiva, I would like to ask about the private area or workstation.');
  return (
    <section className={cn('grid gap-8 lg:grid-cols-2 lg:gap-16', className)}>
      <div>
        <h2 className="text-3xl sm:text-5xl">Come for the food. Stay for the experience.</h2>
        <p className="mt-4 max-w-md text-muted">
          Fadiva&rsquo;s Delight is a library café as well as a kitchen. Stop by even when you&rsquo;re not hungry.
        </p>
        {chat && (
          <a href={chat} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: 'outline', className: 'mt-6' })}>
            Ask about a space on WhatsApp
          </a>
        )}
      </div>
      <dl className="divide-y divide-border border-y border-border">
        {EXPERIENCE.map((e) => (
          <div key={e.title} className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt className="font-display text-xl font-extrabold">{e.title}</dt>
            <dd className="text-muted">{e.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function BulkBread({ className }: { className?: string }) {
  const chat = whatsappContactLink('Hello Fadiva, I would like to ask about bulk bread supply.');
  return (
    <section className={cn('grid overflow-hidden rounded-card bg-surface-3 sm:grid-cols-[2fr_3fr]', className)}>
      <div className="relative min-h-44">
        <Image src={SECTION_META.bakery.photo} alt="" fill sizes="(min-width: 640px) 40vw, 100vw" className="object-cover" />
      </div>
      <div className="p-6 sm:p-10">
        <h2 className="text-2xl sm:text-3xl">Bread in bulk</h2>
        <p className="mt-3 max-w-lg text-muted">
          For offices, schools, shops and distributors. Tell us how many loaves you need and how often.
        </p>
        {chat ? (
          <a href={chat} target="_blank" rel="noopener noreferrer" className={buttonClass({ className: 'mt-5' })}>
            Ask for a bulk price
          </a>
        ) : (
          <Link href="/contact" className={buttonClass({ className: 'mt-5' })}>Contact us</Link>
        )}
      </div>
    </section>
  );
}
