import type { Metadata } from 'next';
import Link from 'next/link';
import { OwnerToConfirm, PolicyPage } from '@/components/site/policy';

export const metadata: Metadata = {
  title: 'Refunds and cancellations',
  description: 'How to cancel a Fadiva order, and when and how you get your money back.',
};

export default function RefundsPage() {
  return (
    <PolicyPage
      title="Refunds and cancellations"
      intro="How to cancel, and how you get your money back when something goes wrong."
      updated="22 December 2026"
    >
      <h2>Before you pay</h2>
      <p>You can walk away from an unpaid order at any time. It expires by itself and you owe nothing.</p>

      <h2>After you pay</h2>
      <p>
        <Link href="/contact">Contact us</Link> with your order number as soon as you can. Whether we can still cancel
        depends on how far along the order is:
      </p>
      <p>
        <OwnerToConfirm>the latest point an order can be cancelled, for groceries and for prepared food</OwnerToConfirm>
      </p>

      <h2>When we refund you</h2>
      <ul>
        <li>You were charged twice for the same order.</li>
        <li>Your payment reached us after the order had been cancelled.</li>
        <li>We could not supply something you paid for, and you did not want a replacement.</li>
        <li>We cancelled your order.</li>
      </ul>

      <h2>Wrong, damaged or spoiled items</h2>
      <p>Check your order when you get it. If something is wrong, contact us with your order number and a photo.</p>
      <p>
        <OwnerToConfirm>how soon a problem must be reported, and which items can be returned</OwnerToConfirm>
      </p>

      <h2>How refunds are paid</h2>
      <p>
        We send refunds back the way you paid, through OPay, Moniepoint or bank transfer. Your bank may take a few working
        days to show the money.
      </p>
      <p>
        <OwnerToConfirm>how many working days Fadiva takes to send a refund</OwnerToConfirm>
      </p>
      <p>We will never ask for your card PIN, one-time code or banking password to give you a refund.</p>
    </PolicyPage>
  );
}
