import type { Metadata } from 'next';
import Link from 'next/link';
import { AtSign, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { OwnerToConfirm } from '@/components/site/policy';
import { Card } from '@/components/ui/primitives';
import { toInternationalDigits } from '@/lib/phone';
import { handles, splitList } from '@/lib/contact-list';
import { realOrNull } from '@/lib/placeholder';
import { getDisplaySettings } from '@/server/settings';
import { whatsappAvailable, whatsappContactLink } from '@/server/whatsapp';

export const metadata: Metadata = { title: 'Contact us', description: 'How to reach Fadiva about an order or a question.' };

export default async function ContactPage() {
  const s = await getDisplaySettings();
  const phones = splitList(realOrNull(s.supportPhone));
  const address = realOrNull(s.addressText);
  const instagram = handles(s.instagram);
  const email = realOrNull(s.supportEmail);
  const whatsapp = whatsappAvailable(s) ? whatsappContactLink() : null;

  const rows = [
    ...(whatsapp ? [{
      icon: MessageCircle,
      label: 'WhatsApp',
      value: <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="text-accent">Message us on WhatsApp</a>,
    }] : []),
    {
      icon: Phone,
      label: 'Phone',
      value: phones.length > 0 ? (
        <ContactLinks
          links={phones.map((phone) => {
            const dial = toInternationalDigits(phone);
            return { href: dial && `tel:+${dial}`, text: phone };
          })}
        />
      ) : (
        <OwnerToConfirm>phone number</OwnerToConfirm>
      ),
    },
    {
      icon: Mail,
      label: 'Email',
      value: email ? (
        <a href={`mailto:${email}`} className="break-all text-accent">{email}</a>
      ) : (
        <OwnerToConfirm>support email</OwnerToConfirm>
      ),
    },
    {
      icon: MapPin,
      label: 'Address',
      value: address ? (
        <>
          {address}
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 flex min-h-10 w-fit items-center text-accent"
          >
            Get directions
          </a>
        </>
      ) : (
        <OwnerToConfirm>store address</OwnerToConfirm>
      ),
    },
    ...(instagram.length > 0 ? [{
      icon: AtSign,
      label: 'Instagram',
      value: <ContactLinks links={instagram.map((h) => ({ href: `https://www.instagram.com/${h}/`, text: `@${h}` }))} />,
    }] : []),
    { icon: Clock, label: 'Opening hours', value: realOrNull(s.openingHoursText) ?? <OwnerToConfirm>opening hours</OwnerToConfirm> },
  ];

  return (
    <div className="container-page py-10 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl sm:text-3xl">Contact us</h1>
        <p className="mt-3 text-muted">
          Asking about an order? Have your order number ready, or{' '}
          <Link href="/track" className="text-accent">check its progress here</Link>.
        </p>
        <Card className="mt-6 divide-y divide-border">
          {rows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-4 p-4 sm:p-5">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <div>
                <h2 className="font-sans text-sm font-normal tracking-normal text-muted">{label}</h2>
                <div className="mt-0.5">{value}</div>
              </div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

/** One tappable line each: a phone can only dial a single number. */
function ContactLinks({ links }: { links: { href: string | null; text: string }[] }) {
  return (
    <ul>
      {links.map((l) => (
        <li key={l.text}>
          {l.href ? (
            <a href={l.href} className="inline-flex min-h-10 items-center text-accent" {...(l.href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              {l.text}
            </a>
          ) : (
            l.text
          )}
        </li>
      ))}
    </ul>
  );
}
