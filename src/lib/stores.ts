// Store records and subscriptions (owner / super admin side).
// Demo mode saves everything in localStorage. Live mode uses /api/stores.

import { api } from './api';
import * as localDb from './localDb';
import type { Store, StoreInput } from './types';

// Demo owner passcode. On a live deployment set SUPER_ADMIN_KEY in Vercel.
export const DEMO_SUPER_KEY = 'super123';
const SUPER_KEY_STORAGE = 'medora_super_key';

export type PlanKey = 'starter' | 'growth' | 'pro';
export type Plan = { key: PlanKey; label: string; price: number; days: number; blurb: string };

// No free plan: every store needs a paid plan.
export const PLANS: Plan[] = [
  { key: 'starter', label: 'Starter', price: 499, days: 30, blurb: '30 days · one store' },
  { key: 'growth', label: 'Growth', price: 999, days: 90, blurb: '90 days · one store' },
  { key: 'pro', label: 'Pro', price: 1999, days: 365, blurb: '365 days · one store' },
];

export function planByKey(key: string): Plan | null {
  return PLANS.find((p) => p.key === key) ?? null;
}

export function formatMoney(n: number): string {
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}

export function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ── Super admin key (session) ────────────────────────────────────────────────

export function getSuperKey(): string {
  try {
    return sessionStorage.getItem(SUPER_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setSuperKey(key: string) {
  try {
    sessionStorage.setItem(SUPER_KEY_STORAGE, key);
  } catch {
    /* ignore */
  }
}

export function clearSuperKey() {
  try {
    sessionStorage.removeItem(SUPER_KEY_STORAGE);
  } catch {
    /* ignore */
  }
}

type ApiError = Error & { status?: number };

async function superApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-super-key': getSuperKey(),
      ...(options.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err: ApiError = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data as T;
}

// ── Subscription state ───────────────────────────────────────────────────────

export function storeStatus(store: Store): 'active' | 'expired' | 'suspended' {
  if (store.status === 'suspended') return 'suspended';
  if (!store.expires_at || new Date(store.expires_at).getTime() <= Date.now()) return 'expired';
  return 'active';
}

export function daysLeft(store: Store): number {
  const end = new Date(store.expires_at).getTime();
  if (!Number.isFinite(end)) return 0;
  return Math.ceil((end - Date.now()) / 86400000);
}

/** Message for the store staff when their subscription is not active. */
export function closedForAdmin(store: Store): string {
  if (storeStatus(store) === 'suspended') {
    return 'This store is suspended. Ask the owner to activate it again.';
  }
  return `The subscription ended on ${formatDateShort(store.expires_at)}. Ask the owner to renew it to open the dashboard.`;
}

/** Message customers see when the store is not taking orders. */
export function closedForCustomers(store: Store): string {
  return storeStatus(store) === 'suspended'
    ? 'This store is paused right now. Please ask the store staff or try again later.'
    : 'This store is not accepting orders right now. Please ask the store staff or try again later.';
}

// ── Demo helpers ─────────────────────────────────────────────────────────────

export function slugify(text: string): string {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'store';
}

export function makePasscode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

const BUSINESS_TYPES = ['pharmacy', 'cafe', 'restaurant'];

function validateStoreInput(input: StoreInput) {
  const name = String(input.name || '').trim();
  const passcode = String(input.passcode || '').trim();
  const businessType = BUSINESS_TYPES.includes(String(input.business_type || '').toLowerCase())
    ? String(input.business_type).toLowerCase()
    : 'pharmacy';
  if (name.length < 2) throw new Error('Enter a store name (at least 2 letters).');
  if (!/^[A-Za-z0-9_-]{4,24}$/.test(passcode)) {
    throw new Error('Passcode must be 4 to 24 letters or numbers, with no spaces.');
  }
  const plan = planByKey(String(input.plan || ''));
  if (!plan) throw new Error('Choose a paid plan. There is no free plan.');
  return {
    name,
    business_type: businessType,
    passcode,
    plan,
    owner_name: String(input.owner_name || '').trim(),
    phone: String(input.phone || '').trim(),
    notes: String(input.notes || '').trim(),
  };
}

// ── Owner login ──────────────────────────────────────────────────────────────

export async function superLogin(demo: boolean, key: string): Promise<void> {
  const k = key.trim();
  if (!k) throw new Error('Enter the owner passcode.');
  if (demo) {
    if (k !== DEMO_SUPER_KEY) {
      const err: ApiError = new Error('Wrong owner passcode. Demo passcode is super123.');
      err.status = 401;
      throw err;
    }
    setSuperKey(k);
    return;
  }
  setSuperKey(k);
  try {
    await superApi<Store[]>('/api/stores');
  } catch (err) {
    clearSuperKey();
    if ((err as ApiError).status === 401) throw new Error('Wrong owner passcode.');
    throw err;
  }
}

export async function superCheck(demo: boolean): Promise<boolean> {
  const key = getSuperKey();
  if (!key) return false;
  if (demo) return key === DEMO_SUPER_KEY;
  try {
    await superApi<Store[]>('/api/stores');
    return true;
  } catch {
    return false;
  }
}

// ── Stores (owner actions) ───────────────────────────────────────────────────

export async function fetchStores(demo: boolean): Promise<Store[]> {
  if (demo) {
    return [...localDb.loadStores()].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }
  return superApi<Store[]>('/api/stores');
}

export async function createStore(demo: boolean, input: StoreInput): Promise<Store> {
  const clean = validateStoreInput(input);
  if (demo) {
    const stores = localDb.loadStores();
    if (stores.some((s) => s.passcode.toLowerCase() === clean.passcode.toLowerCase())) {
      throw new Error('This passcode is already used by another store. Pick a different one.');
    }
    const base = slugify(clean.name);
    let slug = base;
    let n = 2;
    while (stores.some((s) => s.slug === slug)) {
      slug = `${base}-${n}`;
      n += 1;
    }
    const now = new Date();
    const id = stores.reduce((max, s) => Math.max(max, Number(s.id) || 0), 0) + 1;
    const store: Store = {
      id,
      slug,
      name: clean.name,
      business_type: clean.business_type,
      passcode: clean.passcode,
      owner_name: clean.owner_name,
      phone: clean.phone,
      plan: clean.plan.key,
      plan_label: `${clean.plan.label} · ${clean.plan.days} days`,
      price: clean.plan.price,
      paid_total: clean.plan.price,
      status: 'active',
      started_at: now.toISOString(),
      expires_at: new Date(now.getTime() + clean.plan.days * 86400000).toISOString(),
      notes: clean.notes,
      created_at: now.toISOString(),
    };
    localDb.saveStores([...stores, store]);
    return store;
  }
  return superApi<Store>('/api/stores', {
    method: 'POST',
    body: JSON.stringify({ ...clean, plan: clean.plan.key }),
  });
}

export async function updateStore(
  demo: boolean,
  id: number,
  patch: { name: string; owner_name: string; phone: string; passcode: string; notes: string; business_type?: string },
): Promise<Store> {
  const name = patch.name.trim();
  const passcode = patch.passcode.trim();
  const businessType = ['pharmacy', 'cafe', 'restaurant'].includes(String(patch.business_type || '').toLowerCase())
    ? String(patch.business_type).toLowerCase()
    : null;
  if (name.length < 2) throw new Error('Enter a store name (at least 2 letters).');
  if (!/^[A-Za-z0-9_-]{4,24}$/.test(passcode)) {
    throw new Error('Passcode must be 4 to 24 letters or numbers, with no spaces.');
  }
  if (demo) {
    const stores = localDb.loadStores();
    const existing = stores.find((s) => s.id === id);
    if (!existing) throw new Error('Store not found.');
    if (stores.some((s) => s.id !== id && s.passcode.toLowerCase() === passcode.toLowerCase())) {
      throw new Error('This passcode is already used by another store. Pick a different one.');
    }
    const updated: Store = {
      ...existing,
      name,
      ...(businessType ? { business_type: businessType } : {}),
      passcode,
      owner_name: patch.owner_name.trim(),
      phone: patch.phone.trim(),
      notes: patch.notes.trim(),
    };
    localDb.saveStores(stores.map((s) => (s.id === id ? updated : s)));
    // Keep the storefront name in sync unless the store changed it in settings.
    const settings = localDb.loadSettings(id);
    if (!settings.store_name || settings.store_name === existing.name) {
      localDb.saveSettings({ store_name: name }, id);
    }
    return updated;
  }
  return superApi<Store>('/api/stores', {
    method: 'PUT',
    body: JSON.stringify({ id, action: 'update', ...patch, ...(businessType ? { business_type: businessType } : {}) }),
  });
}

export async function renewStore(demo: boolean, id: number, planKey: string): Promise<Store> {
  const plan = planByKey(planKey);
  if (!plan) throw new Error('Choose a plan to renew.');
  if (demo) {
    const stores = localDb.loadStores();
    const existing = stores.find((s) => s.id === id);
    if (!existing) throw new Error('Store not found.');
    const base = Math.max(Date.now(), new Date(existing.expires_at).getTime() || 0);
    const updated: Store = {
      ...existing,
      plan: plan.key,
      plan_label: `${plan.label} · ${plan.days} days`,
      price: plan.price,
      paid_total: Number(existing.paid_total || 0) + plan.price,
      status: 'active',
      expires_at: new Date(base + plan.days * 86400000).toISOString(),
    };
    localDb.saveStores(stores.map((s) => (s.id === id ? updated : s)));
    return updated;
  }
  return superApi<Store>('/api/stores', {
    method: 'PUT',
    body: JSON.stringify({ id, action: 'renew', plan: plan.key }),
  });
}

export async function setStoreStatus(demo: boolean, id: number, status: 'active' | 'suspended'): Promise<Store> {
  if (demo) {
    const stores = localDb.loadStores();
    const existing = stores.find((s) => s.id === id);
    if (!existing) throw new Error('Store not found.');
    const updated: Store = { ...existing, status };
    localDb.saveStores(stores.map((s) => (s.id === id ? updated : s)));
    return updated;
  }
  return superApi<Store>('/api/stores', {
    method: 'PUT',
    body: JSON.stringify({ id, action: 'status', status }),
  });
}

export async function deleteStore(demo: boolean, id: number): Promise<void> {
  if (id === localDb.DEFAULT_STORE_ID) {
    throw new Error('The default store cannot be deleted. Suspend it instead.');
  }
  if (demo) {
    const stores = localDb.loadStores();
    localDb.saveStores(stores.filter((s) => s.id !== id));
    localDb.deleteStoreData(id);
    return;
  }
  await superApi('/api/stores', { method: 'DELETE', body: JSON.stringify({ id }) });
}

// Used by the customer storefront in demo mode to find the store for a QR link.
export function findStoreBySlug(slug: string): Store | null {
  return localDb.loadStores().find((s) => s.slug === slug) ?? null;
}

export { api as publicApi };
