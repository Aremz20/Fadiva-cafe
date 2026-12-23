import { Card } from '@/components/ui/primitives';
import { deliveryFeePending } from '@/lib/delivery-fee';
import { formatNaira } from '@/lib/money';

interface SummaryOrder {
  orderNumber: string;
  status: string;
  fulfillmentType: string;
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

export function OrderSummaryCard({ order, totalLabel = 'Total' }: { order: SummaryOrder; totalLabel?: string }) {
  return (
    <Card className="h-fit p-4 sm:p-5">
      <h2 className="text-lg">Your items</h2>
      <ul className="mt-3 divide-y divide-border">
        {order.items.map((item) => {
          const opts = Array.isArray(item.selectedOptions) ? (item.selectedOptions as { valueLabel: string }[]) : [];
          return (
            <li key={item.id} className="flex justify-between gap-4 py-2 text-sm">
              <span>
                {item.quantity} × {item.nameSnapshot}
                {opts.length > 0 && <span className="block text-muted">{opts.map((o) => o.valueLabel).join(', ')}</span>}
              </span>
              <span className="tabular-nums">{formatNaira(item.lineTotalKobo)}</span>
            </li>
          );
        })}
      </ul>
      <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
        <Row label="Subtotal" value={order.subtotalKobo} muted />
        {order.packagingFeeKobo > 0 && <Row label="Packaging fee" value={order.packagingFeeKobo} muted />}
        {order.deliveryFeeKobo > 0 && <Row label="Delivery fee" value={order.deliveryFeeKobo} muted />}
        {deliveryFeePending(order) && (
          <div className="flex justify-between gap-4 text-muted">
            <dt>Delivery fee</dt>
            <dd>To be confirmed</dd>
          </div>
        )}
        {order.discountKobo > 0 && <Row label="Discount" value={-order.discountKobo} muted />}
        <Row label={totalLabel} value={order.totalKobo} className="border-t border-border pt-2 text-base font-semibold" />
      </dl>
    </Card>
  );
}

function Row({ label, value, muted, className }: { label: string; value: number; muted?: boolean; className?: string }) {
  return (
    <div className={`flex justify-between gap-4 ${muted ? 'text-muted' : ''} ${className ?? ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatNaira(value)}</dd>
    </div>
  );
}
