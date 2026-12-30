// Shared helpers for multi-store requests.
// - Customer storefront calls carry ?store=<slug> (or store in the body).
// - Store staff calls carry the x-store-key header (the store passcode).
// - Owner calls carry x-super-key (SUPER_ADMIN_KEY env var, default "super123").

import supabase from './db-client.js';

export function getSuperKey() {
  return process.env.SUPER_ADMIN_KEY || 'super123';
}

export function isSuperAdmin(req) {
  const key = (req.headers || {})['x-super-key'];
  return typeof key === 'string' && key.length > 0 && key === getSuperKey();
}

export function storeIsActive(store) {
  if (!store) return false;
  if (store.status === 'suspended') return false;
  const end = new Date(store.expires_at).getTime();
  return Number.isFinite(end) && end > Date.now();
}

export function subscriptionError(store) {
  if (store?.status === 'suspended') return 'This store is suspended. Ask the owner to activate it again.';
  const date = store?.expires_at
    ? new Date(store.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
  return `The subscription ended on ${date}. Ask the owner to renew it to open the dashboard.`;
}

export function publicStore(store) {
  return {
    id: store.id,
    slug: store.slug,
    name: store.name,
    plan: store.plan,
    plan_label: store.plan_label,
    status: store.status,
    expires_at: store.expires_at,
  };
}

export async function findStoreBySlug(slug) {
  const { data, error } = await supabase.from('stores').select('*').eq('slug', String(slug)).maybeSingle();
  if (error) throw error;
  return data;
}

export async function findStoreByPasscode(passcode) {
  const { data, error } = await supabase.from('stores').select('*').ilike('passcode', String(passcode)).maybeSingle();
  if (error) throw error;
  return data;
}

export async function defaultStore() {
  const { data, error } = await supabase.from('stores').select('*').order('id', { ascending: true }).limit(1);
  if (error) throw error;
  return (data && data[0]) || null;
}

/** Store for a customer request: by ?store=slug, or the first store. */
export async function resolvePublicStore(req) {
  const slug = req.query?.store || req.body?.store || '';
  if (slug) return findStoreBySlug(slug);
  return defaultStore();
}

/** Store staff member from the x-store-key header. */
export async function requireStoreAdmin(req) {
  const header = req.headers || {};
  const raw = header['x-store-key'] || (typeof header.authorization === 'string'
    ? header.authorization.replace(/^Bearer\s+/i, '')
    : '');
  const key = typeof raw === 'string' ? raw.trim() : '';
  if (!key) return { error: { status: 401, message: 'Store login required' } };
  const store = await findStoreByPasscode(key);
  if (!store) return { error: { status: 401, message: 'Wrong store passcode' } };
  return { store };
}

/** Common check for admin endpoints: signed in + subscription active. */
export async function requireActiveStoreAdmin(req) {
  const auth = await requireStoreAdmin(req);
  if (auth.error) return auth;
  if (!storeIsActive(auth.store)) {
    return { error: { status: 403, message: subscriptionError(auth.store) } };
  }
  return auth;
}
