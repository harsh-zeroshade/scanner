// Local (no-AI) helpers: sales insights, smart order check, catalog assistant
// fallback, product description fallback, CSV import and daily summary.
// Server AI (api/ai.js) is used when configured; these keep every feature usable
// without keys.

import type { Order, Product, ProductInput } from './types';
import { round2 } from './messages';
import { storeTypeKey, STORE_TYPE_META } from './storeType';

// ── Sales insights ───────────────────────────────────────────────────────────

export type DayStat = { dateKey: string; label: string; orders: number; revenue: number };

function keyOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function last7Days(orders: Order[]): DayStat[] {
  const days: DayStat[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.push({
      dateKey: keyOf(d),
      label: d.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 3),
      orders: 0,
      revenue: 0,
    });
  }
  const map = new Map(days.map((d) => [d.dateKey, d]));
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    const created = new Date(o.created_at);
    if (Number.isNaN(created.getTime())) continue;
    const bucket = map.get(keyOf(created));
    if (!bucket) continue;
    bucket.orders += 1;
    bucket.revenue = round2(bucket.revenue + Number(o.total || 0));
  }
  return days;
}

export type TopProduct = { name: string; qty: number; revenue: number };

export function topProducts(orders: Order[], limit = 5): TopProduct[] {
  const map = new Map<string, TopProduct>();
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    for (const item of o.order_items ?? []) {
      const row = map.get(item.name) ?? { name: item.name, qty: 0, revenue: 0 };
      row.qty += Number(item.quantity || 0);
      row.revenue = round2(row.revenue + Number(item.price || 0) * Number(item.quantity || 0));
      map.set(item.name, row);
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, limit);
}

export function lowStockProducts(products: Product[], threshold = 10): Product[] {
  return products.filter((p) => typeof p.stock_qty === 'number' && p.stock_qty <= threshold);
}

// ── Smart order check (fraud / unusual order heuristics) ─────────────────────

export function detectOrderRisk(input: {
  phone: string;
  total: number;
  items: { name: string; quantity: number }[];
}): string | null {
  const reasons: string[] = [];
  const big = input.items.find((i) => i.quantity >= 10);
  if (big) reasons.push(`High quantity (${big.quantity} × ${big.name})`);
  if (input.total > 5000) reasons.push('Large order value');
  const digits = String(input.phone || '').replace(/\D/g, '');
  if (digits.length >= 10 && new Set(digits.split('')).size <= 2) reasons.push('Unusual phone number');
  return reasons.length ? reasons.join('; ') : null;
}

// ── Catalog assistant (local fallback) ───────────────────────────────────────

const SYMPTOM_HINTS: { keywords: string[]; match: string[] }[] = [
  { keywords: ['fever', 'temperature', 'bukhar', 'headache', 'body ache', 'pain', 'dard'], match: ['paracetamol', 'dolo', 'combiflam', 'crocin', 'pain', 'relief'] },
  { keywords: ['cough', 'cold', 'throat', 'sore', 'zukam', 'khansi', 'sneeze'], match: ['cough', 'cold', 'throat', 'decongestant', 'steam', 'vapor'] },
  { keywords: ['acidity', 'gas', 'heartburn', 'stomach', 'pet', 'digestion', 'indigestion'], match: ['acidity', 'gas', 'antacid', 'digest', 'omeprazole', 'pantoprazole', 'eno'] },
  { keywords: ['vitamin', 'weakness', 'energy', 'immunity', 'tired'], match: ['vitamin', 'multivitamin', 'immunity', 'calcium', 'iron', 'zinc', 'energy'] },
  { keywords: ['baby', 'diaper', 'infant', 'child'], match: ['baby', 'diaper', 'lotion', 'powder'] },
  { keywords: ['skin', 'rash', 'cream', 'itch', 'dry'], match: ['skin', 'cream', 'lotion', 'soap', 'moistur'] },
  { keywords: ['allergy', 'allergic', 'itching'], match: ['allergy', 'cetirizine', 'antihistamine', 'levocetirizine'] },
  { keywords: ['bp', 'blood pressure', 'sugar', 'diabetes', 'glucose'], match: ['bp', 'blood pressure', 'sugar', 'diabetes', 'glucometer', 'monitor'] },
  { keywords: ['first aid', 'bandage', 'cut', 'wound', 'burn', 'injury'], match: ['bandage', 'first aid', 'antiseptic', 'wound', 'tape', 'gauze', 'spray'] },
];

const DISCLAIMER_PHARMACY = 'This is only a suggestion, not medical advice. Please confirm with the pharmacist.';
const disclaimerFor = (key: string, staff: string) => key === 'pharmacy' ? DISCLAIMER_PHARMACY : `This is only a suggestion. Please confirm with the ${staff}.`;

export function localAssistantReply(text: string, products: Product[], businessType?: string): { reply: string; productIds: number[] } {
  const typeKey = storeTypeKey(businessType);
  const staff = STORE_TYPE_META[typeKey].staff;
  const DISCLAIMER = disclaimerFor(typeKey, staff);
  const q = String(text || '').toLowerCase();
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  const scores = new Map<number, number>();
  const add = (p: Product, s: number) => scores.set(p.id, (scores.get(p.id) ?? 0) + s);

  for (const p of products) {
    const hay = `${p.name} ${p.brand} ${p.category} ${p.description}`.toLowerCase();
    for (const t of tokens) if (hay.includes(t)) add(p, 2);
  }
  if (typeKey === 'pharmacy') {
  for (const hint of SYMPTOM_HINTS) {
    if (hint.keywords.some((k) => q.includes(k))) {
      for (const p of products) {
        const hay = `${p.name} ${p.description} ${p.category}`.toLowerCase();
        if (hint.match.some((m) => hay.includes(m))) add(p, p.in_stock ? 3 : -3);
      }
    }
  }
  }

  const ranked = products
    .map((p) => ({ p, s: scores.get(p.id) ?? 0 }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);

  const inStock = ranked.filter((x) => x.p.in_stock).slice(0, 4).map((x) => x.p);
  if (inStock.length > 0) {
    return {
      reply: `Here are items from this store that may help: ${inStock.map((p) => p.name).join(', ')}. Tap Add to put one in your bucket. ${DISCLAIMER}`,
      productIds: inStock.map((p) => p.id),
    };
  }

  // Out-of-stock match → suggest available items in the same category.
  const outMatch = ranked.find((x) => !x.p.in_stock);
  if (outMatch) {
    const alts = products.filter((p) => p.in_stock && p.category === outMatch.p.category).slice(0, 3);
    if (alts.length > 0) {
      return {
        reply: `${outMatch.p.name} is out of stock right now. Available in ${outMatch.p.category}: ${alts.map((p) => p.name).join(', ')}. ${DISCLAIMER}`,
        productIds: alts.map((p) => p.id),
      };
    }
    return {
      reply: `${outMatch.p.name} is out of stock right now. Please ask the ${staff} for a substitute. ${DISCLAIMER}`,
      productIds: [],
    };
  }

  return {
    reply: typeKey === 'pharmacy'
      ? "I could not find a matching item in this store's catalog. Try a medicine name, brand or symptom like fever, cough, pain or vitamins. Please ask the pharmacist for advice."
      : `I could not find a matching item in this store's catalog. Try an item name or category. Please ask the ${staff} for advice.`,
    productIds: [],
  };
}

// ── Product description (local fallback) ─────────────────────────────────────

export function localDescribeProduct(input: {
  name: string;
  brand: string;
  category: string;
  unit: string;
  price: number;
}): string {
  const name = input.name.trim() || 'This product';
  const brand = input.brand.trim();
  const category = input.category.trim() || 'Pharmacy';
  const unit = input.unit.trim();
  const parts = [
    `${name}${brand ? ` from ${brand}` : ''} is a ${category.toLowerCase()} item available at our store counter.`,
    unit ? `Each pack contains ${unit.replace(/^pack of /i, '')}.` : '',
    Number.isFinite(input.price) && input.price > 0 ? `Priced at ₹${input.price}.` : '',
    'Ask our store staff for details.',
  ];
  return parts.filter(Boolean).join(' ');
}

// ── Daily summary (local fallback) ───────────────────────────────────────────

export function localSummary(input: { orders: Order[]; products: Product[]; storeName: string }): string {
  const { orders, products, storeName } = input;
  const now = new Date();
  const today = orders.filter((o) => {
    if (o.status === 'cancelled') return false;
    const d = new Date(o.created_at);
    return d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const revenue = round2(today.reduce((s, o) => s + Number(o.total || 0), 0));
  const inProgress = orders.filter((o) => ['placed', 'confirmed', 'packed'].includes(o.status)).length;
  const ready = orders.filter((o) => o.status === 'out_for_delivery').length;
  const collected = today.filter((o) => o.status === 'delivered').length;
  const top = topProducts(orders, 1)[0];
  const low = lowStockProducts(products);
  const out = products.filter((p) => !p.in_stock);

  return [
    `📋 Daily summary — ${storeName} (${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})`,
    `• Orders today: ${today.length}`,
    `• Sales today: ₹${revenue.toLocaleString('en-IN')}`,
    `• Collected today: ${collected} · Ready at counter: ${ready} · In progress: ${inProgress}`,
    top ? `• Top seller: ${top.name} (${top.qty} sold)` : '• No sales yet.',
    low.length > 0
      ? `• Low stock: ${low.map((p) => `${p.name} (${p.stock_qty})`).join(', ')}`
      : out.length > 0
      ? `• Out of stock: ${out.map((p) => p.name).join(', ')}`
      : '• Stock looks healthy.',
    '',
    low.length > 0 || out.length > 0
      ? 'Tip: restock the items above before the next rush.'
      : 'Tip: keep the counter ready for the next pickup.',
  ].join('\n');
}

// ── Bulk CSV import ──────────────────────────────────────────────────────────

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

const CSV_ALIASES: Record<string, string> = {
  name: 'name', product: 'name', product_name: 'name', title: 'name',
  brand: 'brand', category: 'category',
  price: 'price', selling_price: 'price',
  mrp: 'mrp',
  unit: 'unit', pack: 'unit', pack_size: 'unit',
  image: 'image_url', image_url: 'image_url', photo: 'image_url',
  badge: 'badge',
  rating: 'rating',
  in_stock: 'in_stock', instock: 'in_stock', stock_status: 'in_stock',
  description: 'description', desc: 'description',
  stock: 'stock_qty', stock_qty: 'stock_qty', quantity: 'stock_qty', qty: 'stock_qty',
};

export function parseProductsCsv(text: string): { rows: ProductInput[]; errors: string[] } {
  const errors: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { rows: [], errors: ['Add a header row and at least one product row.'] };

  const headers = splitCsvLine(lines[0]).map((h) => CSV_ALIASES[h.toLowerCase().replace(/\s+/g, '_')] || '');
  if (!headers.includes('name')) return { rows: [], errors: ['The first row must be a header that includes "name".'] };

  const rows: ProductInput[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]);
    const get = (key: string) => {
      const idx = headers.indexOf(key);
      return idx >= 0 ? (cells[idx] ?? '').trim() : '';
    };
    const name = get('name');
    if (!name) { errors.push(`Row ${i + 1}: name is missing — skipped.`); continue; }
    const category = get('category') || 'General';
    const price = Number(get('price'));
    if (!Number.isFinite(price) || price < 0) { errors.push(`Row ${i + 1}: price is not valid — skipped.`); continue; }
    const mrpRaw = get('mrp');
    const mrp = mrpRaw === '' ? price : Number(mrpRaw);
    if (!Number.isFinite(mrp) || mrp < 0) { errors.push(`Row ${i + 1}: MRP is not valid — skipped.`); continue; }
    const ratingRaw = get('rating');
    const ratingNum = ratingRaw === '' ? 4.5 : Number(ratingRaw);
    const rating = Number.isFinite(ratingNum) && ratingNum >= 0 && ratingNum <= 5 ? ratingNum : 4.5;
    const stockRaw = get('stock_qty');
    let stockQty: number | null = null;
    if (stockRaw !== '') {
      const n = Number(stockRaw);
      if (Number.isFinite(n) && n >= 0) stockQty = Math.floor(n);
      else errors.push(`Row ${i + 1}: stock quantity is not valid — ignored.`);
    }
    const inStockRaw = get('in_stock').toLowerCase();
    const inStock = inStockRaw === '' ? true : !['false', 'no', '0', 'out', 'out_of_stock'].includes(inStockRaw);
    rows.push({
      name,
      brand: get('brand'),
      category,
      description: get('description'),
      price,
      mrp,
      unit: get('unit') || '1 unit',
      image_url: get('image_url'),
      badge: get('badge') ? get('badge').toUpperCase() : null,
      in_stock: stockQty === 0 ? false : inStock,
      rating,
      stock_qty: stockQty,
    });
  }
  return { rows, errors };
}

export const CSV_SAMPLE = 'name,brand,category,price,mrp,unit,stock_qty,image_url,badge,description';
