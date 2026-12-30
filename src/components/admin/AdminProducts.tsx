import { useMemo, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { Package, Pencil, Plus, Search, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { Product, ProductInput } from '../../lib/types';
import { rupee } from '../../lib/api';
import { aiDescribeProduct } from '../../lib/ai';
import { CSV_SAMPLE, localDescribeProduct, parseProductsCsv } from '../../lib/insights';
import { createProduct, deleteProduct, updateProduct } from '../../lib/admin';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=400&fit=crop';

type FormState = {
  name: string;
  brand: string;
  category: string;
  description: string;
  price: string;
  mrp: string;
  unit: string;
  image_url: string;
  badge: string;
  rating: string;
  stock_qty: string;
  in_stock: boolean;
};

const EMPTY_FORM: FormState = {
  name: '',
  brand: '',
  category: '',
  description: '',
  price: '',
  mrp: '',
  unit: '',
  image_url: '',
  badge: '',
  rating: '4.5',
  stock_qty: '',
  in_stock: true,
};

function toForm(product: Product): FormState {
  return {
    name: product.name || '',
    brand: product.brand || '',
    category: product.category || '',
    description: product.description || '',
    price: String(product.price ?? ''),
    mrp: String(product.mrp ?? ''),
    unit: product.unit || '',
    image_url: product.image_url || '',
    badge: product.badge || '',
    rating: String(product.rating ?? 4.5),
    stock_qty: product.stock_qty === null || product.stock_qty === undefined ? '' : String(product.stock_qty),
    in_stock: product.in_stock !== false,
  };
}

export default function AdminProducts({
  products,
  demo,
  onChanged,
}: {
  products: Product[];
  demo: boolean;
  onChanged: () => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [describing, setDescribing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const parsedCsv = useMemo(
    () => (csvText.trim() ? parseProductsCsv(csvText) : { rows: [], errors: [] }),
    [csvText],
  );

  const categories = useMemo(() => {
    const seen: string[] = [];
    for (const p of products) {
      if (p.category && !seen.includes(p.category)) seen.push(p.category);
    }
    return ['All', ...seen];
  }, [products]);

  const suggestions = useMemo(() => {
    const base = ['Pain Relief', 'Vitamins', 'First Aid', 'Skin Care', 'Devices', 'Baby Care'];
    return Array.from(new Set([...categories.filter((c) => c !== 'All'), ...base]));
  }, [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, category]);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditingId(product.id);
    setForm(toForm(product));
    setFormError('');
    setModalOpen(true);
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFormError('');
  };

  const buildInput = (): ProductInput | null => {
    const name = form.name.trim();
    const categoryName = form.category.trim();
    const price = Number(form.price);
    const mrp = form.mrp === '' ? price : Number(form.mrp);
    const rating = form.rating === '' ? 4.5 : Number(form.rating);
    const stockRaw = form.stock_qty.trim();
    let stockQty: number | null = null;
    if (stockRaw !== '') {
      const n = Number(stockRaw);
      if (!Number.isFinite(n) || n < 0) { setFormError('Stock quantity must be 0 or more'); return null; }
      stockQty = Math.floor(n);
    }
    if (!name) { setFormError('Product name is required'); return null; }
    if (!categoryName) { setFormError('Category is required'); return null; }
    if (!Number.isFinite(price) || price < 0) { setFormError('Enter a valid price'); return null; }
    if (!Number.isFinite(mrp) || mrp < 0) { setFormError('Enter a valid MRP'); return null; }
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) { setFormError('Rating must be between 0 and 5'); return null; }
    return {
      name,
      brand: form.brand.trim(),
      category: categoryName,
      description: form.description.trim(),
      price,
      mrp,
      unit: form.unit.trim() || '1 unit',
      image_url: form.image_url.trim() || FALLBACK_IMAGE,
      badge: form.badge.trim() ? form.badge.trim().toUpperCase() : null,
      in_stock: stockQty === 0 ? false : form.in_stock,
      rating,
      stock_qty: stockQty,
    };
  };

  const writeDescription = async () => {
    if (!form.name.trim()) { setFormError('Enter the product name first'); return; }
    setDescribing(true);
    setFormError('');
    const base = {
      name: form.name.trim(),
      brand: form.brand.trim(),
      category: form.category.trim() || 'General',
      unit: form.unit.trim() || '1 unit',
      price: Number(form.price) || 0,
    };
    try {
      const text = await aiDescribeProduct(base);
      if (!text) throw new Error('empty description');
      setField('description', text);
    } catch {
      setField('description', localDescribeProduct(base));
    } finally {
      setDescribing(false);
    }
  };

  const handleCsvFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    if (file.size > 1024 * 1024) {
      setImportError('CSV file is too large (max 1 MB).');
      return;
    }
    try {
      setCsvText(await file.text());
    } catch {
      setImportError('Could not read the file.');
    }
  };

  const importCsv = async () => {
    if (parsedCsv.rows.length === 0) return;
    setImporting(true);
    setImportError('');
    let added = 0;
    const failed: string[] = [];
    for (const row of parsedCsv.rows) {
      try {
        await createProduct(demo, row);
        added += 1;
      } catch (err) {
        failed.push(`${row.name}: ${(err as Error).message || 'failed'}`);
      }
    }
    setImporting(false);
    if (added > 0) onChanged();
    if (failed.length > 0) {
      setImportError(`${added} added, ${failed.length} failed. ${failed.slice(0, 3).join(' | ')}`);
      if (added > 0) setNotice(`Imported ${added} products. ${failed.length} rows failed.`);
    } else {
      setImportOpen(false);
      setCsvText('');
      setNotice(`Imported ${added} products from CSV.`);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const input = buildInput();
    if (!input) return;
    setSaving(true);
    try {
      if (editingId === null) {
        await createProduct(demo, input);
        setNotice(`Added "${input.name}" to the catalog.`);
      } else {
        await updateProduct(demo, editingId, input);
        setNotice(`Updated "${input.name}".`);
      }
      setModalOpen(false);
      onChanged();
    } catch (err) {
      setFormError((err as Error).message || 'Could not save the product');
    } finally {
      setSaving(false);
    }
  };

  const toggleStock = async (product: Product) => {
    setNotice('');
    try {
      await updateProduct(demo, product.id, { ...toInput(product), in_stock: !product.in_stock });
      setNotice(`${product.name} is now ${product.in_stock ? 'out of stock' : 'in stock'}.`);
      onChanged();
    } catch (err) {
      setNotice((err as Error).message || 'Could not update stock');
    }
  };

  const remove = async (product: Product) => {
    if (!window.confirm(`Delete "${product.name}" from the catalog?`)) return;
    setNotice('');
    try {
      await deleteProduct(demo, product.id);
      setNotice(`Deleted "${product.name}".`);
      onChanged();
    } catch (err) {
      setNotice((err as Error).message || 'Could not delete the product');
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="flex items-center justify-between rounded-2xl bg-[var(--brand-light)] px-4 py-3 text-[11.5px] font-bold text-[var(--brand)]">
          {notice}
          <button onClick={() => setNotice('')} className="underline">Dismiss</button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${category === c ? 'bg-[var(--brand)] text-white' : 'border border-[var(--brand-light)] bg-white text-[#5F7B72]'}`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-2 rounded-2xl border border-[var(--brand-light)] bg-white px-3 py-2 sm:w-52">
            <Search size={15} className="text-[#8AA19A]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products"
              className="w-full bg-transparent text-[12px] font-semibold text-[#173B34] outline-none placeholder:font-medium placeholder:text-[#A9BAB4]"
            />
          </div>
          <button
            onClick={() => { setImportOpen(true); setImportError(''); }}
            className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-[var(--brand-light)] bg-white px-3.5 py-2.5 text-[11.5px] font-extrabold text-[#3C5A52]"
          >
            <Upload size={14} /> Bulk import
          </button>
          <button
            onClick={openAdd}
            className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-[var(--brand)] px-4 py-2.5 text-[11.5px] font-extrabold text-white shadow-md shadow-[var(--brand)]/20"
          >
            <Plus size={15} /> Add product
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-light)] text-[var(--brand)]">
            <Package size={22} />
          </div>
          <p className="text-[13px] font-extrabold text-[#123A32]">No products found</p>
          <p className="mt-1 text-[11px] text-[#8AA19A]">Add a product or change the filters.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((p) => (
            <div key={p.id} className="flex gap-3 rounded-[20px] border border-[var(--brand-light)] bg-white p-3 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
              <img src={p.image_url} alt={p.name} className="h-16 w-16 shrink-0 rounded-xl bg-[var(--brand-light)] object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="line-clamp-1 text-[13px] font-extrabold text-[#123A32]">{p.name}</div>
                    <div className="text-[10.5px] font-semibold text-[#8AA19A]">
                      {p.brand || 'No brand'} · {p.category}
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${!p.in_stock ? 'bg-[#FDECE6] text-[#C2542C]' : typeof p.stock_qty === 'number' && p.stock_qty <= 10 ? 'bg-[#FFF3D6] text-[#8A5A0B]' : 'bg-[var(--brand-light)] text-[var(--brand)]'}`}>
                    {!p.in_stock
                      ? 'OUT OF STOCK'
                      : typeof p.stock_qty === 'number'
                      ? (p.stock_qty <= 10 ? `LOW · ${p.stock_qty} LEFT` : `IN STOCK · ${p.stock_qty}`)
                      : 'IN STOCK'}
                  </span>
                </div>
                <div className="mt-1 text-[12px] font-extrabold text-[var(--brand)]">
                  {rupee(p.price)}
                  <span className="ml-1 text-[10px] font-semibold text-[#A9BAB4] line-through">{rupee(p.mrp)}</span>
                  <span className="ml-1 text-[10px] font-semibold text-[#8AA19A]">· {p.unit}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    onClick={() => toggleStock(p)}
                    className="rounded-full border border-[var(--brand-light)] px-3 py-1.5 text-[10px] font-bold text-[#3C5A52]"
                  >
                    {p.in_stock ? 'Mark out of stock' : 'Mark in stock'}
                  </button>
                  <button
                    onClick={() => openEdit(p)}
                    className="flex items-center gap-1 rounded-full border border-[var(--brand-light)] px-3 py-1.5 text-[10px] font-bold text-[#3C5A52]"
                  >
                    <Pencil size={11} /> Edit
                  </button>
                  <button
                    onClick={() => remove(p)}
                    className="flex items-center gap-1 rounded-full border border-[#F1C9BC] px-3 py-1.5 text-[10px] font-bold text-[#C2542C]"
                  >
                    <Trash2 size={11} /> Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[var(--brand-dark)]/50 px-4 py-8 backdrop-blur-sm">
          <form onSubmit={save} className="w-full max-w-xl rounded-[26px] border border-[var(--brand-light)] bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-extrabold text-[#123A32]">
                {editingId === null ? 'Add product' : 'Edit product'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close" className="rounded-full bg-[var(--brand-light)] p-2 text-[#5F7B72]">
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <FormField label="Product name *" className="sm:col-span-2">
                <input value={form.name} onChange={(e) => setField('name', e.target.value)} placeholder="e.g. Dolo 650 Tablets" autoFocus className={inputClass} />
              </FormField>
              <FormField label="Brand">
                <input value={form.brand} onChange={(e) => setField('brand', e.target.value)} placeholder="e.g. Micro Labs" className={inputClass} />
              </FormField>
              <FormField label="Category *">
                <input value={form.category} onChange={(e) => setField('category', e.target.value)} list="admin-categories" placeholder="e.g. Pain Relief" className={inputClass} />
                <datalist id="admin-categories">
                  {suggestions.map((c) => <option key={c} value={c} />)}
                </datalist>
              </FormField>
              <FormField label="Price (₹) *">
                <input value={form.price} onChange={(e) => setField('price', e.target.value)} type="number" min="0" step="0.01" placeholder="28" className={inputClass} />
              </FormField>
              <FormField label="MRP (₹)">
                <input value={form.mrp} onChange={(e) => setField('mrp', e.target.value)} type="number" min="0" step="0.01" placeholder="32" className={inputClass} />
              </FormField>
              <FormField label="Unit / pack size">
                <input value={form.unit} onChange={(e) => setField('unit', e.target.value)} placeholder="e.g. Strip of 15 tablets" className={inputClass} />
              </FormField>
              <FormField label="Rating (0–5)">
                <input value={form.rating} onChange={(e) => setField('rating', e.target.value)} type="number" min="0" max="5" step="0.1" className={inputClass} />
              </FormField>
              <FormField label="Stock quantity (optional)">
                <input value={form.stock_qty} onChange={(e) => setField('stock_qty', e.target.value)} type="number" min="0" step="1" placeholder="e.g. 25" className={inputClass} />
              </FormField>
              <FormField label="Badge (optional)" className="sm:col-span-2">
                <input value={form.badge} onChange={(e) => setField('badge', e.target.value)} placeholder="e.g. BESTSELLER, 10% OFF" className={inputClass} />
              </FormField>
              <FormField label="Image URL" className="sm:col-span-2">
                <input value={form.image_url} onChange={(e) => setField('image_url', e.target.value)} placeholder="https://..." className={inputClass} />
              </FormField>
              <FormField label="Description" className="sm:col-span-2">
                <textarea value={form.description} onChange={(e) => setField('description', e.target.value)} rows={2} placeholder="Short description shown to customers" className={`${inputClass} resize-none`} />
                <button
                  type="button"
                  onClick={writeDescription}
                  disabled={describing}
                  className="mt-1.5 flex items-center gap-1.5 rounded-full border border-[var(--brand-light)] bg-[var(--brand-light)] px-3 py-1.5 text-[10.5px] font-extrabold text-[var(--brand)] disabled:opacity-60"
                >
                  <Sparkles size={12} /> {describing ? 'Writing…' : 'Write with AI'}
                </button>
              </FormField>
              <label className="flex items-center gap-2 text-[12px] font-bold text-[#3C5A52] sm:col-span-2">
                <input type="checkbox" checked={form.in_stock} onChange={(e) => setField('in_stock', e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
                Available in stock
              </label>
            </div>

            {formError && (
              <p className="mt-3 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{formError}</p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-full border border-[var(--brand-light)] px-5 py-2.5 text-[12px] font-bold text-[#3C5A52]">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-full bg-[var(--brand)] px-5 py-2.5 text-[12px] font-extrabold text-white shadow-md shadow-[var(--brand)]/20 disabled:opacity-60">
                {saving ? 'Saving…' : editingId === null ? 'Add product' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {importOpen && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[var(--brand-dark)]/50 px-4 py-8 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-[26px] border border-[var(--brand-light)] bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-extrabold text-[#123A32]">Bulk import products</h2>
                <p className="mt-1 text-[11px] font-medium text-[#7C948D]">Upload a CSV file or paste rows. The first row is the header.</p>
              </div>
              <button type="button" onClick={() => setImportOpen(false)} aria-label="Close" className="rounded-full bg-[var(--brand-light)] p-2 text-[#5F7B72]">
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--brand-light)] px-3.5 py-2 text-[11px] font-extrabold text-[#3C5A52]">
                <Upload size={13} /> Choose CSV file
                <input type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={handleCsvFile} />
              </label>
              <button
                type="button"
                onClick={() => setCsvText(CSV_SAMPLE)}
                className="rounded-full border border-[var(--brand-light)] px-3.5 py-2 text-[11px] font-bold text-[#5F7B72]"
              >
                Insert header example
              </button>
            </div>
            <p className="mt-2 rounded-xl bg-[var(--brand-light)] px-3 py-2 text-[10px] leading-[15px] font-medium text-[#5F7B72]">
              Columns: name (required), brand, category, price (required), mrp, unit, stock_qty, image_url, badge, rating, in_stock (true/false), description
            </p>
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={7}
              placeholder={`${CSV_SAMPLE}\nDolo 650,Micro Labs,Pain Relief,28,32,Strip of 15 tablets,40,,BESTSELLER,Fever and pain relief`}
              className={`${inputClass} mt-2 font-mono text-[10.5px]`}
            />
            {parsedCsv.rows.length > 0 && (
              <p className="mt-2 rounded-xl bg-[var(--brand-light)] px-3 py-2 text-[11px] font-bold text-[var(--brand)]">
                {parsedCsv.rows.length} product{parsedCsv.rows.length === 1 ? '' : 's'} ready to import
              </p>
            )}
            {parsedCsv.errors.length > 0 && (
              <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto rounded-xl bg-[#FFF8E6] px-3 py-2 text-[10.5px] font-semibold text-[#8A5A0B]">
                {parsedCsv.errors.map((msg) => <li key={msg}>• {msg}</li>)}
              </ul>
            )}
            {importError && <p className="mt-2 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{importError}</p>}

            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setImportOpen(false)} className="rounded-full border border-[var(--brand-light)] px-5 py-2.5 text-[12px] font-bold text-[#3C5A52]">
                Cancel
              </button>
              <button
                type="button"
                onClick={importCsv}
                disabled={importing || parsedCsv.rows.length === 0}
                className="rounded-full bg-[var(--brand)] px-5 py-2.5 text-[12px] font-extrabold text-white shadow-md shadow-[var(--brand)]/20 disabled:opacity-50"
              >
                {importing ? 'Importing…' : `Import ${parsedCsv.rows.length || ''} product${parsedCsv.rows.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-[var(--brand-light)] bg-[#FAFCFB] px-3 py-2.5 text-[12px] font-semibold text-[#173B34] outline-none transition placeholder:font-medium placeholder:text-[#B9C9C3] focus:border-[var(--brand)]';

function FormField({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[10.5px] font-bold text-[#7C948D]">{label}</span>
      {children}
    </label>
  );
}

function toInput(product: Product): ProductInput {
  return {
    name: product.name,
    brand: product.brand || '',
    category: product.category,
    description: product.description || '',
    price: Number(product.price),
    mrp: Number(product.mrp ?? product.price),
    unit: product.unit || '1 unit',
    image_url: product.image_url || FALLBACK_IMAGE,
    badge: product.badge ?? null,
    in_stock: product.in_stock !== false,
    rating: Number(product.rating ?? 4.5),
    stock_qty: product.stock_qty ?? null,
  };
}
