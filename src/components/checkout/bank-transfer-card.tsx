'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/primitives';
import { formatNaira } from '@/lib/money';

export function BankTransferCard({
  bank,
  totalKobo,
  orderNumber,
  whatsappHref,
}: {
  bank: { bank: string; name: string; number: string };
  totalKobo: number;
  orderNumber: string;
  whatsappHref: string | null;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-lg sm:text-xl">Pay by bank transfer</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <Detail label="Amount" value={formatNaira(totalKobo)} />
        <Detail label="Bank" value={bank.bank} />
        <Detail label="Account name" value={bank.name} />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Detail label="Account number" value={bank.number} large />
          <Button
            variant="outline"
            onClick={() =>
              void navigator.clipboard
                .writeText(bank.number)
                .then(() => setCopied(true))
                .catch(() => undefined)
            }
          >
            <span aria-live="polite">{copied ? 'Copied' : 'Copy number'}</span>
          </Button>
        </div>
        <Detail label="Narration or reference" value={orderNumber} />
      </dl>
      <p className="mt-5 text-sm">
        Send the exact amount and check the account name before you pay. We start on your order once
        the money reaches our account, and this page then shows it as confirmed.
      </p>
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-11 items-center text-sm text-accent hover:underline"
        >
          Tell us on WhatsApp once you&apos;ve paid
        </a>
      )}
    </Card>
  );
}

function Detail({ label, value, large }: { label: string; value: string; large?: boolean }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd
        className={`select-all break-words font-medium ${large ? 'text-xl tabular-nums tracking-wide' : 'text-base'}`}
      >
        {value}
      </dd>
    </div>
  );
}
