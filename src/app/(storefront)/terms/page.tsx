import type { Metadata } from 'next';
import Link from 'next/link';
import { OwnerToConfirm, PolicyPage } from '@/components/site/policy';
import { getDisplaySettings } from '@/server/settings';

export const metadata: Metadata = {
  title: 'Terms and conditions',
  description: 'The terms that apply when you order from Fadiva online or on WhatsApp.',
};

export default async function TermsPage() {
  const s = await getDisplaySettings();
  return (
    <PolicyPage
      title="Terms and conditions"
      intro="These terms apply when you order from Fadiva on this site or on WhatsApp."
      updated="22 December 2026"
    >
      <h2>Who you are buying from</h2>
      <p>
        {s.legalName || <OwnerToConfirm>registered business name and RC number</OwnerToConfirm>}, trading as Fadiva
        (&ldquo;we&rdquo;, &ldquo;us&rdquo;).
      </p>

      <h2>Placing an order</h2>
      <p>
        You do not need an account. Please check your items, address and phone number before you pay. A wrong address or a
        phone we cannot reach may delay your order.
      </p>
      <p>
        When you pay online, your order is confirmed once the payment provider tells us the full amount has been received.
        Items in an unpaid order are held for a limited time, shown on your order page, and then released.
      </p>

      <h2>Ordering on WhatsApp</h2>
      <p>
        The total you see when you send an order on WhatsApp is an estimate. An attendant checks what is in stock and
        confirms the final amount. Your order goes ahead once you have paid that amount and we have confirmed the payment.
        Please pay only through your private order page or the details our attendant gives you on our official number.
      </p>

      <h2>Prices</h2>
      <p>
        Prices are in Nigerian naira and can change. You pay the price shown when you place your order. If a price changes
        while an item is in your cart, we tell you before you pay. A packaging fee applies to orders with food in them, and
        a delivery fee applies when we deliver. Both are shown before you pay.
      </p>

      <h2>If something is unavailable</h2>
      <p>
        We may sometimes be unable to supply an item you have paid for. If so, we will contact you to agree a replacement
        or refund you for that item.
      </p>

      <h2>Food and allergies</h2>
      <p>
        Our café, bakery and restaurant food is prepared in a shared kitchen, so we cannot promise that any dish is free of
        allergens. If you have an allergy, please <Link href="/contact">contact us</Link> before you order.
      </p>

      <h2>Delivery, cancellations and refunds</h2>
      <p>
        See <Link href="/delivery">delivery and pickup</Link> and <Link href="/refunds">refunds and cancellations</Link>.
        They form part of these terms.
      </p>

      <h2>Your legal rights</h2>
      <p>
        Nothing here takes away the rights you have under Nigerian consumer law. Nigerian law applies to these terms.
      </p>
    </PolicyPage>
  );
}
