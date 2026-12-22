import type { Metadata } from 'next';
import Link from 'next/link';
import { OwnerToConfirm, PolicyPage } from '@/components/site/policy';

export const metadata: Metadata = {
  title: 'Refunds and cancellations',
  description: 'Fadiva orders are not refundable once paid. When we put things right.',
};

export default function RefundsPage() {
  return (
    <PolicyPage
      title="Refunds and cancellations"
      intro="What happens when you cancel, and what we do when something goes wrong."
      updated="22 December 2026"
    >
      <h2>No refunds on paid orders</h2>
      <p>
        We sell food and groceries, so once you have paid for an order we do not give refunds, including if you change
        your mind. Please check your order carefully before you pay.
      </p>

      <h2>Before you pay</h2>
      <p>You can walk away from an unpaid order at any time. It expires by itself and you owe nothing.</p>

      <h2>When you do get your money back</h2>
      <ul>
        <li>You were charged twice for the same order.</li>
        <li>Your payment reached us after the order had been cancelled.</li>
        <li>We could not supply something you paid for, and you did not want a replacement.</li>
        <li>We cancelled your order.</li>
      </ul>

      <h2>Wrong, damaged or spoiled items</h2>
      <p>
        Check your order when you get it. If something is wrong, <Link href="/contact">contact us</Link> straight away
        with your order number and a photo, and we will replace it or put it right. Nothing on this page takes away any
        right the law gives you.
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
