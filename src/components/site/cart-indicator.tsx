'use client';

import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cartCount, useCart } from '@/lib/cart-store';

export function CartIndicator() {
  const lines = useCart((s) => s.lines);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const count = mounted ? cartCount(lines) : 0;

  return (
    <Link
      href="/cart"
      className="relative inline-flex h-11 items-center gap-2 rounded-card px-3 text-sm text-foreground/80 hover:bg-surface-3 hover:text-foreground"
      aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
    >
      <ShoppingBag className="h-5 w-5" />
      <span className="hidden sm:inline">Cart</span>
      {count > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-semibold text-accent-fg">
          {count}
        </span>
      )}
    </Link>
  );
}
