import * as localDb from './localDb';
import { closedForAdmin, storeStatus } from './stores';
import type { Order, OrderStatus, Product, ProductInput, Settings, Store } from './types';

// The store admin session is saved per browser tab: which store is signed in and
// its passcode. Every admin request is scoped to that store.
const SESSION_KEY = 'medora_admin_session_v2';

type AdminSession = { storeId: number; passcode: string };

let activeStoreId = localDb.DEFAULT_STORE_ID;
let activePasscode = '';

function readSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSession;
    if (!parsed || !parsed.storeId || !parsed.passcode) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSession(session: AdminSession) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    /* ignore */
  }
  activeStoreId = session.storeId;
  activePasscode = session.passcode;
}

const restored = readSession();
if (restored) {
  activeStoreId = restored.storeId;
  activePasscode = restored.passcode;
}

export function getActiveStoreId(): number {
  return activeStoreId;
}

export function clearAdminKey() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem('medora_admin_key');
  } catch {
    /* ignore */
  }
  activeStoreId = localDb.DEFAULT_STORE_ID;
  activePasscode = '';
}

type ApiError = Error & { status?: number };

async function adminApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-store-key': activePasscode,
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

// ── Auth (store passcode) ────────────────────────────────────────────────────

export async function adminLogin(demo: boolean, passcode: string): Promise<Store> {
  const key = passcode.trim();
  if (!key) throw new Error('Enter the store passcode.');

  if (demo) {
    localDb.ensureDemoStores();
    const store = localDb.loadStores().find((s) => s.passcode === key);
    if (!store) {
      const err: ApiError = new Error('Wrong passcode. Ask the store owner for the admin passcode.');
      err.status = 401;
      throw err;
    }
    if (storeStatus(store) !== 'active') {
      const err: ApiError = new Error(closedForAdmin(store));
      err.status = 403;
      throw err;
    }
    writeSession({ storeId: store.id, passcode: store.passcode });
    return store;
  }

  const res = await fetch('/api/stores', {
    headers: { 'Content-Type': 'application/json', 'x-store-key': key },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err: ApiError = new Error(
      data?.error || (res.status === 401 ? 'Wrong passcode.' : `Request failed (${res.status})`),
    );
    err.status = res.status;
    throw err;
  }
  const store = data as Store;
  writeSession({ storeId: store.id, passcode: key });
  return store;
}

export async function adminCheck(demo: boolean): Promise<Store | null> {
  const session = readSession();
  if (!session) return null;
  activeStoreId = session.storeId;
  activePasscode = session.passcode;

  if (demo) {
    localDb.ensureDemoStores();
    const store = localDb.loadStores().find((s) => s.id === session.storeId && s.passcode === session.passcode);
    if (!store) {
      clearAdminKey();
      return null;
    }
    return store;
  }

  try {
    return await adminApi<Store>('/api/stores');
  } catch (err) {
    if ((err as ApiError).status === 401) clearAdminKey();
    return null;
  }
}

// Demo mode: block data calls when the subscription has ended or the store is suspended.
function requireActiveDemoStore(): Store {
  localDb.ensureDemoStores();
  const store = localDb.loadStores().find((s) => s.id === activeStoreId);
  if (!store) {
    const err: ApiError = new Error('Store not found.');
    err.status = 401;
    throw err;
  }
  if (storeStatus(store) !== 'active') {
    const err: ApiError = new Error(closedForAdmin(store));
    err.status = 403;
    throw err;
  }
  return store;
}

// ── Data ─────────────────────────────────────────────────────────────────────

export async function fetchAllOrders(demo: boolean): Promise<Order[]> {
  if (demo) {
    requireActiveDemoStore();
    return [...localDb.loadOrders(activeStoreId)].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }
  return adminApi<Order[]>('/api/orders');
}

export async function fetchAllProducts(demo: boolean): Promise<Product[]> {
  if (demo) {
    requireActiveDemoStore();
    return localDb.loadProducts(activeStoreId);
  }
  return adminApi<Product[]>('/api/products');
}

export async function fetchSettings(demo: boolean): Promise<Settings> {
  if (demo) {
    requireActiveDemoStore();
    return localDb.loadSettings(activeStoreId);
  }
  return adminApi<Settings>('/api/settings');
}

// ── Products ─────────────────────────────────────────────────────────────────

export async function createProduct(demo: boolean, input: ProductInput): Promise<Product> {
  if (demo) {
    requireActiveDemoStore();
    const list = localDb.loadProducts(activeStoreId);
    const id = list.reduce((max, p) => Math.max(max, Number(p.id) || 0), 1000) + 1;
    const product: Product = { ...input, id };
    localDb.saveProducts([...list, product], activeStoreId);
    return product;
  }
  return adminApi<Product>('/api/products', { method: 'POST', body: JSON.stringify(input) });
}

export async function updateProduct(demo: boolean, id: number, input: ProductInput): Promise<Product> {
  if (demo) {
    requireActiveDemoStore();
    const list = localDb.loadProducts(activeStoreId);
    const existing = list.find((p) => p.id === id);
    if (!existing) throw new Error('Product not found');
    const updated: Product = { ...existing, ...input, id };
    localDb.saveProducts(list.map((p) => (p.id === id ? updated : p)), activeStoreId);
    return updated;
  }
  return adminApi<Product>('/api/products', { method: 'PUT', body: JSON.stringify({ id, ...input }) });
}

export async function deleteProduct(demo: boolean, id: number): Promise<void> {
  if (demo) {
    requireActiveDemoStore();
    localDb.saveProducts(localDb.loadProducts(activeStoreId).filter((p) => p.id !== id), activeStoreId);
    return;
  }
  await adminApi(`/api/products?id=${encodeURIComponent(String(id))}`, { method: 'DELETE' });
}

// ── Settings ─────────────────────────────────────────────────────────────────

export async function saveStoreSettings(demo: boolean, patch: Partial<Settings>): Promise<Settings> {
  if (demo) {
    requireActiveDemoStore();
    return localDb.saveSettings(patch, activeStoreId);
  }
  return adminApi<Settings>('/api/settings', { method: 'PUT', body: JSON.stringify(patch) });
}

// ── Orders ───────────────────────────────────────────────────────────────────

export type AdminNotify = {
  attempted: boolean;
  sent: boolean;
  reason?: string;
  delivered?: number;
  error?: string;
};

export async function updateOrderStatus(
  demo: boolean,
  order: Order,
  status: OrderStatus,
  otp?: string,
): Promise<{ order: Order; notify?: AdminNotify }> {
  if (demo) {
    requireActiveDemoStore();
    if (status === 'delivered' && order.pickup_otp && String(otp || '').trim() !== order.pickup_otp) {
      throw new Error('Wrong pickup code. Ask the customer for the 4-digit code on their order page.');
    }
    const all = localDb.loadOrders(activeStoreId);
    const index = all.findIndex((o) => o.id === order.id);
    if (index < 0) throw new Error('Order not found');
    const updated: Order = { ...all[index], status };
    all[index] = updated;
    localDb.saveOrders(all, activeStoreId);
    return { order: updated };
  }
  const data = await adminApi<Order & { notify?: AdminNotify }>('/api/orders', {
    method: 'PUT',
    body: JSON.stringify({ id: order.id, status, otp }),
  });
  const { notify, ...rest } = data;
  return { order: { ...order, ...rest } as Order, notify };
}

export async function markWhatsappSent(demo: boolean, orderId: number): Promise<void> {
  if (!demo) return;
  requireActiveDemoStore();
  const all = localDb.loadOrders(activeStoreId);
  const index = all.findIndex((o) => o.id === orderId);
  if (index < 0) return;
  all[index] = { ...all[index], whatsapp_sent_at: new Date().toISOString() };
  localDb.saveOrders(all, activeStoreId);
}
