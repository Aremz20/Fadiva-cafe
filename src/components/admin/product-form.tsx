'use client';

import { Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { saveProduct } from '@/app/admin/catalog/actions';
import { ProductImage } from '@/components/brand/product-art';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { useFormAction } from '@/components/ui/use-form-action';
import { shrinkPhoto } from '@/lib/shrink-image';
import type { SectionSlug } from '@/lib/sections';

interface OptionValueDraft {
  id?: string;
  label: string;
  priceDeltaNaira: number;
  isAvailable: boolean;
  isDefault: boolean;
}
interface OptionDraft {
  id?: string;
  name: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  values: OptionValueDraft[];
}

export interface ProductFormProps {
  sectionSlug: SectionSlug;
  sectionEnum: 'SUPERMARKET' | 'CAFE' | 'BAKERY' | 'RESTAURANT';
  categories: { id: string; name: string }[];
  /** False when no storage is set up, so the upload button isn't offered. */
  uploads: boolean;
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
      id: string;
      name: string;
      required: boolean;
      minSelect: number;
      maxSelect: number;
      values: { id: string; label: string; priceDeltaKobo: number; isAvailable: boolean; isDefault: boolean }[];
    }[];
  };
}

const UNIT_TYPES = [
  ['UNIT', 'Each'],
  ['PACK', 'Pack'],
  ['BUNDLE', 'Bundle'],
  ['CRATE', 'Crate'],
  ['KG', 'Kilogram'],
  ['G', 'Gram'],
  ['L', 'Litre'],
  ['ML', 'Millilitre'],
] as const;

const blankValue = (): OptionValueDraft => ({ label: '', priceDeltaNaira: 0, isAvailable: true, isDefault: false });
const slugify = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function ProductForm({ sectionSlug, sectionEnum, categories, uploads, product }: ProductFormProps) {
  const { state, pending, formProps } = useFormAction(saveProduct);
  const [f, setF] = useState({
    name: product?.name ?? '',
    slug: product?.slug ?? '',
    categoryId: product?.categoryId ?? '',
    priceNaira: product ? String(product.priceKobo / 100) : '',
    description: product?.description ?? '',
    imageUrl: product?.imageUrl ?? '',
    sku: product?.sku ?? '',
    barcode: product?.barcode ?? '',
    unitType: product?.unitType ?? '',
    packSize: product?.packSize ?? '',
    stockOnHand: String(product?.stockOnHand ?? 0),
    lowStockThreshold: String(product?.lowStockThreshold ?? 0),
  });
  const [flags, setFlags] = useState({
    isAvailable: product?.isAvailable ?? true,
    isFeatured: product?.isFeatured ?? false,
    trackInventory: product?.trackInventory ?? sectionEnum === 'SUPERMARKET',
  });
  const [slugEdited, setSlugEdited] = useState(Boolean(product));
  const [options, setOptions] = useState<OptionDraft[]>(
    (product?.options ?? []).map((o) => ({
      ...o,
      values: o.values.map((v) => ({ ...v, priceDeltaNaira: v.priceDeltaKobo / 100 })),
    })),
  );

  const bind = (name: keyof typeof f) => ({
    id: name,
    name,
    value: f[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setF((prev) => ({ ...prev, [name]: e.target.value })),
  });
  const tick = (name: keyof typeof flags) => ({
    type: 'checkbox' as const,
    name,
    checked: flags[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setFlags((prev) => ({ ...prev, [name]: e.target.checked })),
    className: 'h-4 w-4 accent-accent',
  });
  const patchOption = (i: number, patch: Partial<OptionDraft>) =>
    setOptions((all) => all.map((o, idx) => (idx === i ? { ...o, ...patch } : o)));
  const patchValue = (oi: number, vi: number, patch: Partial<OptionValueDraft>) =>
    setOptions((all) =>
      all.map((o, idx) => (idx === oi ? { ...o, values: o.values.map((v, j) => (j === vi ? { ...v, ...patch } : v)) } : o)),
    );

  const alreadyTracked = Boolean(product?.trackInventory);

  return (
    <form {...formProps} className="max-w-2xl space-y-6">
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="section" value={sectionEnum} />
      <input type="hidden" name="imageUrl" value={f.imageUrl} />
      <input type="hidden" name="optionsJson" value={JSON.stringify(options)} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="name">Name</Label>
          <Input
            {...bind('name')}
            required
            maxLength={140}
            onChange={(e) =>
              setF((prev) => ({ ...prev, name: e.target.value, slug: slugEdited ? prev.slug : slugify(e.target.value) }))
            }
          />
        </div>
        <div>
          <Label htmlFor="categoryId">Category</Label>
          <Select {...bind('categoryId')} required>
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="priceNaira">Price (₦)</Label>
          <Input {...bind('priceNaira')} type="number" min={0.01} step="0.01" inputMode="decimal" required />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="description">Description</Label>
          <Textarea {...bind('description')} rows={3} maxLength={2000} />
        </div>
      </div>

      <PhotoField
        name={f.name}
        sectionSlug={sectionSlug}
        sectionEnum={sectionEnum}
        uploads={uploads}
        imageUrl={f.imageUrl}
        onChange={(imageUrl) => setF((prev) => ({ ...prev, imageUrl }))}
      />

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label className="flex min-h-10 items-center gap-2"><input {...tick('isAvailable')} /> On sale</label>
        <label className="flex min-h-10 items-center gap-2"><input {...tick('isFeatured')} /> Feature on the home page</label>
        <label className="flex min-h-10 items-center gap-2"><input {...tick('trackInventory')} /> Count stock</label>
      </div>

      {flags.trackInventory && (
        <fieldset className="rounded-lg border border-border p-4">
          <legend className="px-1 text-sm font-medium">Stock</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="stockOnHand">On hand</Label>
              {alreadyTracked ? (
                <p className="text-sm">
                  {product!.stockOnHand}.{' '}
                  <a href={`/admin/inventory?q=${encodeURIComponent(product!.name)}`} className="text-accent underline">
                    Change it in Inventory
                  </a>
                </p>
              ) : (
                <Input {...bind('stockOnHand')} type="number" min={0} step={1} inputMode="numeric" />
              )}
            </div>
            <div>
              <Label htmlFor="lowStockThreshold">Warn me when it reaches</Label>
              <Input {...bind('lowStockThreshold')} type="number" min={0} step={1} inputMode="numeric" />
            </div>
          </div>
        </fieldset>
      )}

      <fieldset className="rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium">Options, such as size or sauce</legend>
        <div className="space-y-4">
          {options.map((opt, oi) => (
            <div key={opt.id ?? `new-${oi}`} className="rounded-md border border-border p-3">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-40 flex-1">
                  <Label htmlFor={`opt-${oi}`}>Group name</Label>
                  <Input id={`opt-${oi}`} value={opt.name} maxLength={80} placeholder="Sauce" onChange={(e) => patchOption(oi, { name: e.target.value })} />
                </div>
                <div className="w-28">
                  <Label htmlFor={`max-${oi}`}>Choose up to</Label>
                  <Input id={`max-${oi}`} type="number" min={1} max={10} value={opt.maxSelect} onChange={(e) => patchOption(oi, { maxSelect: Math.max(1, Math.trunc(Number(e.target.value)) || 1) })} />
                </div>
                <label className="flex h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={opt.required}
                    onChange={(e) => patchOption(oi, { required: e.target.checked, minSelect: e.target.checked ? 1 : 0 })}
                    className="h-4 w-4 accent-accent"
                  />
                  Required
                </label>
                <IconButton label={`Remove ${opt.name || 'group'}`} onClick={() => setOptions(options.filter((_, i) => i !== oi))} />
              </div>

              <ul className="mt-3 space-y-3">
                {opt.values.map((val, vi) => (
                  <li key={val.id ?? `new-${vi}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-3">
                    <Input
                      className="min-w-36 flex-1"
                      value={val.label}
                      maxLength={80}
                      placeholder="Egg sauce"
                      aria-label="Choice name"
                      onChange={(e) => patchValue(oi, vi, { label: e.target.value })}
                    />
                    <span className="flex items-center gap-1.5 text-sm text-muted">
                      + ₦
                      <Input
                        className="w-24"
                        type="number"
                        min={0}
                        step="0.01"
                        aria-label={`Extra cost of ${val.label || 'choice'}`}
                        value={val.priceDeltaNaira}
                        onChange={(e) => patchValue(oi, vi, { priceDeltaNaira: Math.max(0, Number(e.target.value) || 0) })}
                      />
                    </span>
                    <label className="flex min-h-10 items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={val.isAvailable} onChange={(e) => patchValue(oi, vi, { isAvailable: e.target.checked })} className="h-4 w-4 accent-accent" />
                      Available
                    </label>
                    <label className="flex min-h-10 items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={val.isDefault} onChange={(e) => patchValue(oi, vi, { isDefault: e.target.checked })} className="h-4 w-4 accent-accent" />
                      Preselected
                    </label>
                    {opt.values.length > 1 && (
                      <IconButton label={`Remove ${val.label || 'choice'}`} onClick={() => patchOption(oi, { values: opt.values.filter((_, j) => j !== vi) })} />
                    )}
                  </li>
                ))}
              </ul>
              <AddButton onClick={() => patchOption(oi, { values: [...opt.values, blankValue()] })}>Add choice</AddButton>
            </div>
          ))}
          <AddButton
            onClick={() => setOptions([...options, { name: '', required: false, minSelect: 0, maxSelect: 1, values: [blankValue()] }])}
          >
            Add option group
          </AddButton>
        </div>
      </fieldset>

      <details className="rounded-lg border border-border p-4" open={sectionEnum === 'SUPERMARKET'}>
        <summary className="cursor-pointer text-sm font-medium">More details</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="packSize">Pack size</Label>
            <Input {...bind('packSize')} placeholder="500 g" maxLength={64} />
          </div>
          <div>
            <Label htmlFor="unitType">Sold by</Label>
            <Select {...bind('unitType')}>
              <option value="">Not set</option>
              {UNIT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="sku">SKU</Label>
            <Input {...bind('sku')} maxLength={64} />
          </div>
          <div>
            <Label htmlFor="barcode">Barcode</Label>
            <Input {...bind('barcode')} maxLength={64} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="slug">Web address</Label>
            <Input
              {...bind('slug')}
              required
              onChange={(e) => {
                setSlugEdited(true);
                setF((prev) => ({ ...prev, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-') }));
              }}
            />
            <p className="mt-1 text-xs text-muted">/{sectionSlug}/{f.slug || '…'}. Changing this breaks old links to the product.</p>
          </div>
        </div>
      </details>

      {state.message && <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm">{state.message}</p>}
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : product ? 'Save changes' : 'Create product'}</Button>
        <a href={`/admin/catalog/${sectionSlug}`} className="inline-flex h-11 items-center px-3 text-sm text-muted hover:text-foreground">Cancel</a>
      </div>
    </form>
  );
}

function PhotoField({
  name,
  sectionSlug,
  sectionEnum,
  uploads,
  imageUrl,
  onChange,
}: {
  name: string;
  sectionSlug: SectionSlug;
  sectionEnum: string;
  uploads: boolean;
  imageUrl: string;
  onChange: (url: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    try {
      const photo = await shrinkPhoto(file);
      if (photo.size > 4 * 1024 * 1024) {
        setError('This photo is too large to send. Try taking it again, or choose another one.');
        setBusy(false);
        return;
      }
      const body = new FormData();
      body.set('file', photo);
      body.set('section', sectionEnum);
      const res = await fetch('/api/admin/uploads', { method: 'POST', body });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && json.url) onChange(json.url);
      else setError(json.error ?? 'The image could not be uploaded. Please try again.');
    } catch {
      setError('Your connection dropped. Please try again.');
    }
    setBusy(false);
    if (input.current) input.current.value = '';
  }

  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">Photo</span>
      <div className="flex items-center gap-4">
        <div className="w-24 shrink-0">
          <ProductImage name={name || 'New product'} section={sectionSlug} imageUrl={imageUrl || null} sizes="96px" />
        </div>
        <div className="space-y-2 text-sm">
          {uploads ? (
            <>
              <input
                ref={input}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                id="photo"
                onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
              />
              <label htmlFor="photo" className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-3 hover:bg-surface-3">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                {busy ? 'Uploading…' : imageUrl ? 'Replace photo' : 'Upload photo'}
              </label>
              <p className="text-muted">Take one with your phone or choose a picture. Square photos look best.</p>
            </>
          ) : (
            <p className="text-muted">Photo upload is off until image storage is set up. An illustration is shown for now.</p>
          )}
          {imageUrl && (
            <button type="button" className="min-h-10 text-danger hover:underline" onClick={() => onChange('')}>Remove photo</button>
          )}
          {error && <p role="alert" className="text-danger">{error}</p>}
        </div>
      </div>
    </div>
  );
}

function IconButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="inline-flex h-10 w-10 items-center justify-center rounded-md text-danger hover:bg-danger/10">
      <Trash2 className="h-4 w-4" />
    </button>
  );
}

function AddButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm text-accent hover:underline">
      <Plus className="h-4 w-4" aria-hidden="true" /> {children}
    </button>
  );
}
