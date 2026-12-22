import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { OwnerToConfirm } from '@/components/site/policy';
import { Card } from '@/components/ui/primitives';
import { toInternationalDigits } from '@/lib/phone';
import { realOrNull } from '@/lib/placeholder';
import { getDisplaySettings } from '@/server/settings';
import { whatsappAvailable, whatsappContactLink } from '@/server/whatsapp';

export const metadata: Metadata = { title: 'Contact us', description: 'How to reach Fadiva about an order or a question.' };

export default async function ContactPage() {
  const s = await getDisplaySettings();
  const phone = realOrNull(s.supportPhone);
  const dial = toInternationalDigits(phone);
  const email = realOrNull(s.supportEmail);
  const whatsapp = whatsappAvailable(s) ? whatsappContactLink() : null;

  const rows = [
    ...(whatsapp ? [{
      icon: MessageCircle,
      label: 'WhatsApp',
      value: <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Message us on WhatsApp</a>,
    }] : []),
    {
      icon: Phone,
      label: 'Phone',
      value: phone ? (
        dial ? <a href={`tel:+${dial}`} className="text-accent hover:underline">{phone}</a> : phone
      ) : (
        <OwnerToConfirm>phone number</OwnerToConfirm>
      ),
    },
    {
      icon: Mail,
      label: 'Email',
      value: email ? (
        <a href={`mailto:${email}`} className="break-all text-accent hover:underline">{email}</a>
      ) : (
        <OwnerToConfirm>support email</OwnerToConfirm>
      ),
    },
    { icon: MapPin, label: 'Address', value: realOrNull(s.addressText) ?? <OwnerToConfirm>store address</OwnerToConfirm> },
    { icon: Clock, label: 'Opening hours', value: realOrNull(s.openingHoursText) ?? <OwnerToConfirm>opening hours</OwnerToConfirm> },
  ];

  return (
    <div className="container-page py-10 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl sm:text-3xl">Contact us</h1>
        <p className="mt-3 text-muted">
          Asking about an order? Have your order number ready, or{' '}
          <Link href="/track" className="text-accent hover:underline">check its progress here</Link>.
        </p>
        <Card className="mt-6 divide-y divide-border">
          {rows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-4 p-4 sm:p-5">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <div>
                <h2 className="font-sans text-sm normal-case tracking-normal text-muted">{label}</h2>
                <div className="mt-0.5">{value}</div>
              </div>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}
