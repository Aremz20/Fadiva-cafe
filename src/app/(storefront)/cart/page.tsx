import type { Metadata } from 'next';
import { CartView } from '@/components/cart/cart-view';

export const metadata: Metadata = { title: 'Your cart' };

export default function CartPage() {
  return (
    <div className="container-page py-12">
      <h1 className="text-3xl">Your cart</h1>
      <p className="mt-2 text-sm text-muted">
        One cart across Supermarket, Café and Restaurant — checkout once.
      </p>
      <div className="mt-8">
        <CartView />
      </div>
    </div>
  );
}
