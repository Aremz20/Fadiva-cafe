import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { bankDetails } from '@/lib/bank-details';
import { inBusinessTz } from '@/lib/business-time';
import { handles } from '@/lib/contact-list';
import { realOrNull } from '@/lib/placeholder';
import { ARMS, SECTION_META, SECTION_SLUGS } from '@/lib/sections';
import { configuredProviders } from '@/server/payments/registry';
import { getDisplaySettings } from '@/server/settings';

const HELP = [
  { href: '/track', label: 'Track your order' },
  { href: '/delivery', label: 'Delivery and pickup' },
  { href: '/refunds', label: 'Refunds and cancellations' },
  { href: '/contact', label: 'Contact us' },
];
const LEGAL = [
  { href: '/privacy', label: 'Privacy policy' },
  { href: '/terms', label: 'Terms and conditions' },
  { href: '/privacy#cookies', label: 'Cookies' },
  { href: '/login', label: 'Staff sign in' },
];

export async function SiteFooter() {
  const s = await getDisplaySettings();
  const details = [realOrNull(s.addressText), realOrNull(s.openingHoursText), realOrNull(s.supportPhone)].filter(Boolean);
  const providers = configuredProviders().map((p) => (p === 'OPAY' ? 'OPay' : 'Moniepoint'));
  const pay = providers.length > 0 ? `Pay securely with ${providers.join(' or ')}` : bankDetails(s) ? 'Pay by bank transfer' : null;
  return (
    <footer className="mt-16 theme-ink bg-surface text-foreground sm:mt-24">
      <div className="container-page grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 lg:col-span-1">
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-muted">
            A supermarket, café, bakery and restaurant in one place, and one cart for all of it.
          </p>
          {details.map((d) => (
            <p key={d} className="mt-2 max-w-xs text-sm text-muted">{d}</p>
          ))}
          {handles(s.instagram).map((h) => (
            <p key={h} className="text-sm">
              <a href={`https://www.instagram.com/${h}/`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center text-accent">
                @{h} on Instagram
              </a>
            </p>
          ))}
        </div>
        <FooterList title="Shop" links={[...SECTION_SLUGS.map((slug) => ({ href: `/${slug}`, label: SECTION_META[slug].label })), { href: '/delight', label: ARMS.delight.name }]} />
        <FooterList title="Help" links={HELP} />
        <FooterList title="About" links={LEGAL} />
      </div>
      <div className="border-t border-border/70">
        <div className="container-page flex flex-col gap-2 py-6 text-sm text-muted sm:flex-row sm:justify-between">
          <span>© {inBusinessTz().getFullYear()} {s.legalName || s.businessName}</span>
          {pay && <span>{pay}</span>}
        </div>
      </div>
    </footer>
  );
}

function FooterList({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="text-base">{title}</h2>
      <ul className="mt-2 text-sm text-foreground/80">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="inline-flex min-h-10 items-center hover:underline">{l.label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
