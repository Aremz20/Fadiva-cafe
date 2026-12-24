import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArmBanner, BulkBread, Experience } from '@/components/site/delight';
import { ARMS, DELIGHT_SECTIONS, SECTION_META } from '@/lib/sections';

export const metadata: Metadata = {
  title: 'Fadiva’s Delight, library café in Jahi, Abuja',
  description:
    'A library café, à la carte restaurant and small bakery in Jahi, Abuja. Eat in, read, work or play table games, or order for delivery and pickup.',
};

export default function DelightPage() {
  return (
    <div className="container-page py-8 sm:py-12">
      <ArmBanner tone="delight" photo={SECTION_META.cafe.photo}>
        <h1 className="text-3xl sm:text-5xl">{ARMS.delight.name}</h1>
        <p className="mt-3 max-w-md">A library café, à la carte restaurant and small bakery in Jahi, Abuja.</p>
        <p className="slogan mt-5 bg-foreground text-surface">{ARMS.delight.slogan}</p>
      </ArmBanner>

      <ul className="mt-6 grid gap-6 sm:mt-10 sm:grid-cols-3">
        {DELIGHT_SECTIONS.map((slug) => (
          <li key={slug}>
            <Link href={`/${slug}`} className="group grid grid-cols-[7rem_1fr] items-center gap-4 sm:block">
              <span className="relative block aspect-square overflow-hidden rounded-card sm:aspect-[4/3]">
                <Image src={SECTION_META[slug].photo} alt="" fill sizes="(min-width: 640px) 33vw, 7rem" className="object-cover" />
              </span>
              <span className="block sm:mt-4">
                <span className="font-display text-2xl font-black group-hover:underline">{SECTION_META[slug].label}</span>
                <span className="mt-1 block text-muted">{SECTION_META[slug].description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <Experience className="mt-16 sm:mt-24" />
      <BulkBread className="mt-16 sm:mt-24" />
    </div>
  );
}
