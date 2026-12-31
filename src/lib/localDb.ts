// Local (demo) data store used when the backend is unreachable.
// Data is saved in localStorage so the customer flow and admin dashboard work
// together in the same browser. Each store has its own data. The default store
// (id 1) keeps the original keys so older demo data still loads.

import { demoProductsFor } from './dummyProducts';
import type { CartItem, CustomerProfile, Order, Product, Settings, Store } from './types';

const LEGACY_KEYS = {
  products: 'medora_demo_products_v1',
  orders: 'medora_demo_orders_v1',
  settings: 'medora_demo_settings_v1',
  carts: 'medora_demo_carts_v1',
};

type DataKind = keyof typeof LEGACY_KEYS;

const STORES_KEY = 'medora_demo_stores_v2';
const OLD_STORES_KEY = 'medora_demo_stores_v1';
const PROFILE_KEY = 'medora_customer_profile_v1';

export const DEFAULT_STORE_ID = 1;

function keyFor(storeId: number, kind: DataKind): string {
  if (!storeId || storeId === DEFAULT_STORE_ID) return LEGACY_KEYS[kind];
  return `medora_demo_store_${storeId}_${kind}_v1`;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  store_name: 'Brew & Bloom Cafe',
  whatsapp_number: '',
  delivery_fee: 0,
  free_delivery_over: 0,
  discount_percent: 0,
  tagline: 'Order from your phone. Pay and collect at the counter.',
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked — ignore */
  }
}

// ── Stores (super admin data) ────────────────────────────────────────────────

// Remove old pharmacy demo data once, so the new cafe and restaurant demo shows up.
function clearOldDemoData() {
  try {
    localStorage.removeItem(OLD_STORES_KEY);
    (Object.keys(LEGACY_KEYS) as DataKind[]).forEach((kind) => localStorage.removeItem(LEGACY_KEYS[kind]));
    const keep: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && /^medora_demo_store_\d+_/.test(k)) keep.push(k);
    }
    keep.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

// Demo data is for cafe and restaurant (food) only.
export function ensureDemoStores(): Store[] {
  const stored = read<Store[] | null>(STORES_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  clearOldDemoData();
  const now = new Date();
  const expires = new Date(now.getTime() + 365 * 86400000).toISOString();
  const seeded: Store[] = [
    {
      id: DEFAULT_STORE_ID,
      slug: 'brew-bloom-cafe',
      name: 'Brew & Bloom Cafe',
      business_type: 'cafe',
      passcode: 'admin123',
      owner_name: 'Cafe owner',
      phone: '',
      plan: 'pro',
      plan_label: 'Pro · 365 days',
      price: 1999,
      paid_total: 1999,
      status: 'active',
      started_at: now.toISOString(),
      expires_at: expires,
      notes: 'Demo cafe store',
      created_at: now.toISOString(),
    },
    {
      id: 2,
      slug: 'spice-route-restaurant',
      name: 'Spice Route Restaurant',
      business_type: 'restaurant',
      passcode: 'admin456',
      owner_name: 'Restaurant owner',
      phone: '',
      plan: 'pro',
      plan_label: 'Pro · 365 days',
      price: 1999,
      paid_total: 1999,
      status: 'active',
      started_at: now.toISOString(),
      expires_at: expires,
      notes: 'Demo restaurant store',
      created_at: new Date(now.getTime() - 1000).toISOString(),
    },
  ];
  write(STORES_KEY, seeded);
  return seeded;
}

export function loadStores(): Store[] {
  return ensureDemoStores();
}

export function saveStores(stores: Store[]) {
  write(STORES_KEY, stores);
}

/** Remove all catalog, order and settings data of one store (keeps the store record). */
export function deleteStoreData(storeId: number) {
  try {
    (Object.keys(LEGACY_KEYS) as DataKind[]).forEach((kind) => {
      localStorage.removeItem(keyFor(storeId, kind));
    });
  } catch {
    /* ignore */
  }
}

// ── Products ─────────────────────────────────────────────────────────────────

export function loadProducts(storeId = DEFAULT_STORE_ID): Product[] {
  const stored = read<Product[] | null>(keyFor(storeId, 'products'), null);
  if (Array.isArray(stored)) return stored;
  const store = loadStores().find((s) => s.id === storeId);
  return demoProductsFor(store?.business_type);
}

export function saveProducts(products: Product[], storeId = DEFAULT_STORE_ID) {
  write(keyFor(storeId, 'products'), products);
}

// ── Settings ─────────────────────────────────────────────────────────────────

export function loadSettings(storeId = DEFAULT_STORE_ID): Settings {
  const store = loadStores().find((s) => s.id === storeId);
  const stored = read<Partial<Settings>>(keyFor(storeId, 'settings'), {});
  const defaultColor = store?.business_type === 'cafe' ? '#8B5A2B' : store?.business_type === 'restaurant' ? '#C2542C' : '#0B7A5C';
  return {
    ...DEFAULT_SETTINGS,
    store_name: store?.name || DEFAULT_SETTINGS.store_name,
    theme_color: defaultColor,
    ...stored,
    id: 1,
  };
}

export function saveSettings(patch: Partial<Settings>, storeId = DEFAULT_STORE_ID): Settings {
  const next: Settings = { ...loadSettings(storeId), ...patch, id: 1 };
  write(keyFor(storeId, 'settings'), next);
  return next;
}

// ── Orders ───────────────────────────────────────────────────────────────────

export function loadOrders(storeId = DEFAULT_STORE_ID): Order[] {
  const stored = read<Order[]>(keyFor(storeId, 'orders'), []);
  return Array.isArray(stored) ? stored : [];
}

export function saveOrders(orders: Order[], storeId = DEFAULT_STORE_ID) {
  write(keyFor(storeId, 'orders'), orders);
}

// ── Cart ─────────────────────────────────────────────────────────────────────

type CartRow = { id: number; product_id: number; quantity: number };

function loadAllCarts(storeId: number): Record<string, CartRow[]> {
  return read<Record<string, CartRow[]>>(keyFor(storeId, 'carts'), {});
}

export function loadCart(session: string, storeId = DEFAULT_STORE_ID): CartItem[] {
  const all = loadAllCarts(storeId);
  const products = loadProducts(storeId);
  return (all[session] ?? [])
    .map((row) => {
      const product = products.find((p) => p.id === row.product_id);
      if (!product) return null;
      return {
        id: row.id,
        session_key: session,
        product_id: row.product_id,
        quantity: row.quantity,
        products: product,
      } as CartItem;
    })
    .filter((item): item is CartItem => item !== null);
}

export function saveCart(session: string, items: CartItem[], storeId = DEFAULT_STORE_ID) {
  const all = loadAllCarts(storeId);
  if (items.length === 0) delete all[session];
  else all[session] = items.map((i) => ({ id: i.id, product_id: i.product_id, quantity: i.quantity }));
  write(keyFor(storeId, 'carts'), all);
}

function nextCartId(items: CartItem[]): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export function demoAddToCart(session: string, productId: number, quantity = 1, storeId = DEFAULT_STORE_ID): CartItem[] {
  const items = loadCart(session, storeId);
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const existing = items.find((i) => i.product_id === productId);
  if (existing) {
    existing.quantity += qty;
  } else {
    const product = loadProducts(storeId).find((p) => p.id === productId);
    if (!product) throw new Error('Product not found');
    if (!product.in_stock) throw new Error('This item is out of stock');
    items.push({
      id: nextCartId(items),
      session_key: session,
      product_id: productId,
      quantity: qty,
      products: product,
    });
  }
  saveCart(session, items, storeId);
  return loadCart(session, storeId);
}

export function demoSetQty(session: string, id: number, quantity: number, storeId = DEFAULT_STORE_ID): CartItem[] {
  const items = loadCart(session, storeId);
  const qty = Math.floor(Number(quantity));
  const next = qty <= 0
    ? items.filter((i) => i.id !== id)
    : items.map((i) => (i.id === id ? { ...i, quantity: qty } : i));
  saveCart(session, next, storeId);
  return loadCart(session, storeId);
}

export function demoRemoveFromCart(session: string, id: number, storeId = DEFAULT_STORE_ID): CartItem[] {
  const next = loadCart(session, storeId).filter((i) => i.id !== id);
  saveCart(session, next, storeId);
  return loadCart(session, storeId);
}

// ── Customer profile (name + phone prefill) ──────────────────────────────────

export function loadProfile(): CustomerProfile | null {
  const stored = read<Partial<CustomerProfile> | null>(PROFILE_KEY, null);
  if (!stored || (!stored.name && !stored.phone)) return null;
  return { name: String(stored.name || ''), phone: String(stored.phone || '') };
}

export function saveProfile(profile: CustomerProfile) {
  write(PROFILE_KEY, profile);
}

// ── Stock (demo mode) ────────────────────────────────────────────────────────

/** Reduce stock_qty when an order is placed; mark out of stock at zero. */
export function decrementStock(items: { product_id: number; quantity: number }[], storeId = DEFAULT_STORE_ID) {
  const products = loadProducts(storeId);
  let changed = false;
  const next = products.map((p) => {
    const item = items.find((i) => i.product_id === p.id);
    if (!item || typeof p.stock_qty !== 'number') return p;
    const left = Math.max(0, p.stock_qty - item.quantity);
    changed = true;
    return { ...p, stock_qty: left, in_stock: left === 0 ? false : p.in_stock };
  });
  if (changed) saveProducts(next, storeId);
}

// ── Demo reset ───────────────────────────────────────────────────────────────

/** Clear catalog, orders, settings and carts of one store. The store record and profile stay. */
export function resetDemoData(storeId = DEFAULT_STORE_ID) {
  deleteStoreData(storeId);
}
