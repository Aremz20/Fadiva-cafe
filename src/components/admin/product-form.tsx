'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Plus, Trash2 } from 'lucide-react';
import { saveProduct, type CatalogFormState } from '@/app/admin/catalog/actions';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/primitives';

interface OptionValueDraft {
  id?: string;
  label: string;
  priceDeltaNaira: number;
  isAvailable: boolean;
  isDefault: boolean;
}
interface OptionDraft {
  name: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  values: OptionValueDraft[];
}

export interface ProductFormProps {
  sectionSlug: string;
  sectionEnum: 'SUPERMARKET' | 'CAFE' | 'RESTAURANT';
  categories: { id: string; name: string }[];
  product?: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
    priceKobo: number;
    categoryId: string;
    isAvailable: boolean;
    isFeatured: boolean;
    sku: string | null;
    barcode: string | null;
    unitType: string | null;
    packSize: string | null;
    trackInventory: boolean;
    stockOnHand: number;
    lowStockThreshold: number;
    options: {
      name: string;
      required: boolean;
      minSelect: number;
      maxSelect: number;
      values: { id: string; label: string; priceDeltaKobo: number; isAvailable: boolean; isDefault: boolean }[];
    }[];
  };
}

const UNIT_TYPES = ['UNIT', 'PACK', 'BUNDLE', 'CRATE', 'KG', 'G', 'L', 'ML'];

function SubmitButton({ isEdit }: { isEdit: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Create product'}
    </Button>
  );
}

export function ProductForm({ sectionSlug, sectionEnum, categories, product }: ProductFormProps) {
  const isSupermarket = sectionEnum === 'SUPERMARKET';
  const [state, formAction] = useActionState<CatalogFormState, FormData>(saveProduct, {});
  const [slugEdited, setSlugEdited] = useState(Boolean(product));
  const [slug, setSlug] = useState(product?.slug ?? '');
  const [trackInv, setTrackInv] = useState(product?.trackInventory ?? false);

  const [options, setOptions] = useState<OptionDraft[]>(
    (product?.options ?? []).map((o) => ({
      name: o.name,
      required: o.required,
      minSelect: o.minSelect,
      maxSelect: o.maxSelect,
      values: o.values.map((v) => ({
        id: v.id,
        label: v.label,
        priceDeltaNaira: v.priceDeltaKobo / 100,
        isAvailable: v.isAvailable,
        isDefault: v.isDefault,
      })),
    })),
  );

  function slugify(v: string) {
    return v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  return (
    <form action={formAction} className="max-w-2xl space-y-5">
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="section" value={sectionEnum} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="optionsJson" value={JSON.stringify(options)} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            name="name"
            defaultValue={product?.name}
            required
            onChange={(e) => {
              if (!slugEdited) setSlug(slugify(e.target.value));
            }}
          />
        </div>
        <div>
          <Label htmlFor="slugField">URL slug</Label>
          <Input
            id="slugField"
            value={slug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(slugify(e.target.value));
            }}
            required
          />
        </div>
        <div>
          <Label htmlFor="categoryId">Category</Label>
          <Select id="categoryId" name="categoryId" defaultValue={product?.categoryId} required>
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="priceNaira">Price (₦)</Label>
          <Input
            id="priceNaira"
            name="priceNaira"
            type="number"
            min={0}
            step="0.01"
            defaultValue={product ? product.priceKobo / 100 : ''}
            required
          />
        </div>
        <div>
          <Label htmlFor="imageUrl">Image URL (optional)</Label>
          <Input id="imageUrl" name="imageUrl" defaultValue={product?.imageUrl ?? ''} placeholder="/uploads/…" />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" rows={3} defaultValue={product?.description ?? ''} />
        </div>
      </div>

      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isAvailable" defaultChecked={product?.isAvailable ?? true} className="accent-accent" />
          Available to order
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isFeatured" defaultChecked={product?.isFeatured ?? false} className="accent-accent" />
          Featured on home
        </label>
      </div>

      {isSupermarket && (
        <fieldset className="rounded-lg border border-border p-4">
          <legend className="px-1 text-sm font-medium">Supermarket details</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="sku">SKU</Label>
              <Input id="sku" name="sku" defaultValue={product?.sku ?? ''} />
            </div>
            <div>
              <Label htmlFor="barcode">Barcode</Label>
              <Input id="barcode" name="barcode" defaultValue={product?.barcode ?? ''} />
            </div>
            <div>
              <Label htmlFor="unitType">Unit type</Label>
              <Select id="unitType" name="unitType" defaultValue={product?.unitType ?? ''}>
                <option value="">—</option>
                {UNIT_TYPES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="packSize">Pack size</Label>
              <Input id="packSize" name="packSize" defaultValue={product?.packSize ?? ''} placeholder="500 g" />
            </div>
            <label className="col-span-full flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="trackInventory"
                checked={trackInv}
                onChange={(e) => setTrackInv(e.target.checked)}
                className="accent-accent"
              />
              Track stock levels for this product
            </label>
            {trackInv && (
              <>
                <div>
                  <Label htmlFor="stockOnHand">Stock on hand</Label>
                  <Input id="stockOnHand" name="stockOnHand" type="number" min={0} defaultValue={product?.stockOnHand ?? 0} />
                </div>
                <div>
                  <Label htmlFor="lowStockThreshold">Low-stock threshold</Label>
                  <Input
                    id="lowStockThreshold"
                    name="lowStockThreshold"
                    type="number"
                    min={0}
                    defaultValue={product?.lowStockThreshold ?? 0}
                  />
                </div>
              </>
            )}
          </div>
        </fieldset>
      )}

      {!isSupermarket && (
        <fieldset className="rounded-lg border border-border p-4">
          <legend className="px-1 text-sm font-medium">Options (size / spice / sauce …)</legend>
          <div className="space-y-4">
            {options.map((opt, oi) => (
              <div key={oi} className="rounded-md border border-border p-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex-1">
                    <Label>Group name</Label>
                    <Input
                      value={opt.name}
                      onChange={(e) => updateOption(oi, { name: e.target.value })}
                      placeholder="Sauce"
                    />
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input
                      type="checkbox"
                      checked={opt.required}
                      onChange={(e) => updateOption(oi, { required: e.target.checked, minSelect: e.target.checked ? 1 : 0 })}
                      className="accent-accent"
                    />
                    Required
                  </label>
                  <div className="w-24">
                    <Label>Max pick</Label>
                    <Input
                      type="number"
                      min={1}
                      value={opt.maxSelect}
                      onChange={(e) => updateOption(oi, { maxSelect: Number(e.target.value) || 1 })}
                    />
                  </div>
                  <button type="button" onClick={() => setOptions(options.filter((_, i) => i !== oi))} className="pb-2 text-danger">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 space-y-2">
                  {opt.values.map((val, vi) => (
                    <div key={vi} className="flex flex-wrap items-center gap-2">
                      <Input
                        className="h-9 flex-1"
                        value={val.label}
                        placeholder="Egg Sauce"
                        onChange={(e) => updateValue(oi, vi, { label: e.target.value })}
                      />
                      <div className="flex items-center gap-1 text-xs text-muted">
                        +₦
                        <Input
                          className="h-9 w-24"
                          type="number"
                          min={0}
                          step="0.01"
                          value={val.priceDeltaNaira}
                          onChange={(e) => updateValue(oi, vi, { priceDeltaNaira: Number(e.target.value) || 0 })}
                        />
                      </div>
                      <label className="flex items-center gap-1 text-xs">
                        <input
                          type="checkbox"
                          checked={val.isAvailable}
                          onChange={(e) => updateValue(oi, vi, { isAvailable: e.target.checked })}
                          className="accent-accent"
                        />
                        in stock
                      </label>
                      <label className="flex items-center gap-1 text-xs">
                        <input
                          type="checkbox"
                          checked={val.isDefault}
                          onChange={(e) => updateValue(oi, vi, { isDefault: e.target.checked })}
                          className="accent-accent"
                        />
                        default
                      </label>
                      <button type="button" onClick={() => removeValue(oi, vi)} className="text-danger">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => updateOption(oi, { values: [...opt.values, blankValue()] })}
                    className="inline-flex items-center gap-1 text-xs text-accent"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add choice
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setOptions([...options, { name: '', required: false, minSelect: 0, maxSelect: 1, values: [blankValue()] }])}
              className="inline-flex items-center gap-1 text-sm text-accent"
            >
              <Plus className="h-4 w-4" /> Add option group
            </button>
          </div>
        </fieldset>
      )}

      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <div className="flex gap-3">
        <SubmitButton isEdit={Boolean(product)} />
        <a href={`/admin/catalog/${sectionSlug}`} className="inline-flex h-11 items-center px-3 text-sm text-muted hover:text-foreground">
          Cancel
        </a>
      </div>
    </form>
  );

  function updateOption(i: number, patch: Partial<OptionDraft>) {
    setOptions(options.map((o, idx) => (idx === i ? { ...o, ...patch } : o)));
  }
  function updateValue(oi: number, vi: number, patch: Partial<OptionValueDraft>) {
    setOptions(
      options.map((o, idx) =>
        idx === oi ? { ...o, values: o.values.map((v, j) => (j === vi ? { ...v, ...patch } : v)) } : o,
      ),
    );
  }
  function removeValue(oi: number, vi: number) {
    setOptions(options.map((o, idx) => (idx === oi ? { ...o, values: o.values.filter((_, j) => j !== vi) } : o)));
  }
  function blankValue(): OptionValueDraft {
    return { label: '', priceDeltaNaira: 0, isAvailable: true, isDefault: false };
  }
}
