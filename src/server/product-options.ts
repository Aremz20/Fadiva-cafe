import 'server-only';
import type { Prisma } from '@prisma/client';
import { nairaToKobo } from '@/lib/money';

export interface OptionDraft {
  id?: string;
  name: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  values: { id?: string; label: string; priceDeltaNaira: number; isAvailable: boolean; isDefault: boolean }[];
}

/**
 * Save a product's options by updating what is already there.
 *
 * Customers' carts point at option value ids. The old code deleted and
 * recreated every option on each save, so changing one price emptied the
 * choices in every cart that held the product. Ids that aren't this product's
 * own are ignored and treated as new.
 */
export async function syncProductOptions(
  tx: Prisma.TransactionClient,
  productId: string,
  drafts: readonly OptionDraft[],
): Promise<void> {
  const current = await tx.productOption.findMany({ where: { productId }, include: { values: { select: { id: true } } } });
  const byId = new Map(current.map((o) => [o.id, new Set(o.values.map((v) => v.id))]));
  const keptOptions = new Set<string>();

  for (const [i, draft] of drafts.entries()) {
    const fields = {
      name: draft.name,
      required: draft.required,
      minSelect: draft.required ? Math.max(1, draft.minSelect) : draft.minSelect,
      maxSelect: draft.maxSelect,
      sortOrder: i,
    };
    const knownValues = draft.id && !keptOptions.has(draft.id) ? byId.get(draft.id) : undefined;
    const option = knownValues
      ? await tx.productOption.update({ where: { id: draft.id }, data: fields })
      : await tx.productOption.create({ data: { productId, ...fields } });
    keptOptions.add(option.id);

    const keptValues = new Set<string>();
    for (const [j, value] of draft.values.entries()) {
      const valueFields = {
        label: value.label,
        priceDeltaKobo: nairaToKobo(value.priceDeltaNaira),
        isAvailable: value.isAvailable,
        isDefault: value.isDefault,
        sortOrder: j,
      };
      if (value.id && knownValues?.has(value.id) && !keptValues.has(value.id)) {
        await tx.productOptionValue.update({ where: { id: value.id }, data: valueFields });
        keptValues.add(value.id);
      } else {
        keptValues.add((await tx.productOptionValue.create({ data: { optionId: option.id, ...valueFields } })).id);
      }
    }
    await tx.productOptionValue.deleteMany({ where: { optionId: option.id, id: { notIn: [...keptValues] } } });
  }
  await tx.productOption.deleteMany({ where: { productId, id: { notIn: [...keptOptions] } } });
}
