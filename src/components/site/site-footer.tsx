import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { SECTION_META, SECTION_SLUGS } from '@/lib/sections';

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border/70 bg-surface-2">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-muted">
            A supermarket, café and restaurant under one roof. Order for delivery or pickup.
          </p>
        </div>

        <div>
          <h3 className="eyebrow mb-3 normal-case">Shop</h3>
          <ul className="space-y-2 text-sm text-foreground/80">
            {SECTION_SLUGS.map((slug) => (
              <li key={slug}>
                <Link href={`/${slug}`} className="hover:text-accent">
                  {SECTION_META[slug].label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="eyebrow mb-3 normal-case">Account</h3>
          <ul className="space-y-2 text-sm text-foreground/80">
            <li><Link href="/account" className="hover:text-accent">Orders &amp; addresses</Link></li>
            <li><Link href="/cart" className="hover:text-accent">Cart</Link></li>
            <li><Link href="/login" className="hover:text-accent">Sign in</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="eyebrow mb-3 normal-case">Good to know</h3>
          <p className="text-sm text-muted">
            Prices are subject to change. A flat packaging fee applies to food orders.
          </p>
        </div>
      </div>
      <div className="border-t border-border/70">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-6 text-xs text-muted sm:flex-row">
          <span>© {new Date().getFullYear()} Fadiva. All rights reserved.</span>
          <span>Paystack-free · Pay with OPay or Moniepoint</span>
        </div>
      </div>
    </footer>
  );
}
