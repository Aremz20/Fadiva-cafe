import type { Metadata } from 'next';
import Link from 'next/link';
import { OwnerToConfirm, PolicyPage } from '@/components/site/policy';
import { realOrNull } from '@/lib/placeholder';
import { getDisplaySettings } from '@/server/settings';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What Fadiva collects when you order, why, who sees it and how to ask for it to be removed.',
};

export default async function PrivacyPage() {
  const s = await getDisplaySettings();
  const email = realOrNull(s.supportEmail);
  return (
    <PolicyPage
      title="Privacy policy"
      intro="What we collect when you order, why we need it, and what you can ask us to do with it."
      updated="22 December 2026"
    >
      <h2>Who we are</h2>
      <p>
        This site is run by {s.legalName || <OwnerToConfirm>registered business name and RC number</OwnerToConfirm>}{' '}
        (&ldquo;Fadiva&rdquo;). We decide how the information below is used, and we handle it under the Nigeria Data
        Protection Act 2023.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>Your name, phone number and email, so we can confirm your order and reach you about it.</li>
        <li>Your delivery address, or your chosen pickup time and place.</li>
        <li>What you ordered, any note you add, and how you paid.</li>
        <li>
          A payment reference from OPay or Moniepoint. You enter card and bank details on their pages. We never see or
          store them.
        </li>
        <li>If you pay by bank transfer, the reference and amount of that transfer.</li>
        <li>
          Your internet address, in scrambled form and only for a short time, to stop people abusing sign-in, order
          lookup and checkout.
        </li>
      </ul>

      <h2>What we use it for</h2>
      <p>
        To prepare and deliver your order, take payment, send order updates, answer questions, deal with refunds and keep
        the business records the law requires. We do not sell your information, and we do not use it for advertising.
      </p>

      <h2>Who else sees it</h2>
      <ul>
        <li>OPay and Moniepoint (Monnify), when you pay with them.</li>
        <li>The person delivering your order, who needs your name, phone and address.</li>
        <li>The companies that host this site and its database, and those that send our emails and text messages.</li>
        <li>
          WhatsApp, if you choose to order there. The message we prepare has your order number and items, but not your
          phone, email or address. Anything else you type is covered by WhatsApp&apos;s own policy.
        </li>
      </ul>
      <p>Some of these companies store data outside Nigeria.</p>

      <h2>Your order page</h2>
      <p>
        Each order has its own private link, which we email to you. Anyone with that link can see the order, so please do
        not share it.
      </p>

      <h2 id="cookies">Cookies and storage on your device</h2>
      <p>
        We use no advertising or tracking cookies, which is why you see no cookie banner. Your cart is saved in your own
        browser so it is still there when you come back. Clearing your browser data empties it. A sign-in cookie is set
        only for Fadiva staff.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep order records for 1 year. Where tax or company law requires longer (usually six years for sales and
        payment records), we keep those records for as long as it requires.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of what we hold about you, ask us to correct it, or ask us to delete it. We may have to keep
        some records, such as proof of payment, for as long as the law says. You can also complain to the Nigeria Data
        Protection Commission.
      </p>
      <p>
        {email ? (
          <>
            Write to <a href={`mailto:${email}`}>{email}</a>.
          </>
        ) : (
          <OwnerToConfirm>email address for privacy requests</OwnerToConfirm>
        )}{' '}
        See also our <Link href="/contact">contact page</Link>.
      </p>
    </PolicyPage>
  );
}
