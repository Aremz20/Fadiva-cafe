import { Card } from '@/components/ui/primitives';
import { formatNaira } from '@/lib/money';

interface SummaryOrder {
  orderNumber: string;
  subtotalKobo: number;
  packagingFeeKobo: number;
  deliveryFeeKobo: number;
  discountKobo: number;
  totalKobo: number;
  items: {
    id: string;
    quantity: number;
    nameSnapshot: string;
    lineTotalKobo: number;
    selectedOptions: unknown;
  }[];
}

export function OrderSummaryCard({ order }: { order: SummaryOrder }) {
  return (
    <Card className="p-5">
      <h2 className="text-lg">Order {order.orderNumber}</h2>
      <ul className="mt-4 divide-y divide-border">
        {order.items.map((item) => {
          const opts = Array.isArray(item.selectedOptions)
            ? (item.selectedOptions as { valueLabel: string }[])
            : [];
          return (
            <li key={item.id} className="flex justify-between py-2 text-sm">
              <span>
                {item.quantity} × {item.nameSnapshot}
                {opts.length > 0 && (
                  <span className="block text-xs text-muted">
                    {opts.map((o) => o.valueLabel).join(', ')}
                  </span>
                )}
              </span>
              <span className="tabular-nums">{formatNaira(item.lineTotalKobo)}</span>
            </li>
          );
        })}
      </ul>
      <dl className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
        <Row label="Subtotal" value={order.subtotalKobo} muted />
        {order.packagingFeeKobo > 0 && <Row label="Packaging fee" value={order.packagingFeeKobo} muted />}
        {order.deliveryFeeKobo > 0 && <Row label="Delivery fee" value={order.deliveryFeeKobo} muted />}
        {order.discountKobo > 0 && <Row label="Discount" value={-order.discountKobo} muted />}
        <Row label="Total" value={order.totalKobo} className="border-t border-border pt-2 text-base font-semibold" />
      </dl>
    </Card>
  );
}

function Row({
  label,
  value,
  muted,
  className,
}: {
  label: string;
  value: number;
  muted?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex justify-between ${muted ? 'text-muted' : ''} ${className ?? ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatNaira(value)}</dd>
    </div>
  );
}
