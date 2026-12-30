import supabase from './db-client.js';
import {
  requireActiveStoreAdmin, resolvePublicStore, storeIsActive,
} from './store.js';

const DEFAULT_TAGLINE = 'Order from your phone. Pay and collect at the counter.';

async function loadSettings(store) {
  const { data, error } = await supabase.from('settings').select('*').eq('store_id', store.id).maybeSingle();
  if (error) throw error;
  if (data) return data;
  const defaultColor = store.business_type === 'cafe' ? '#8B5A2B' : store.business_type === 'restaurant' ? '#C2542C' : '#0B7A5C';
  return {
    id: null,
    store_id: store.id,
    store_name: store.name,
    whatsapp_number: '',
    delivery_fee: 0,
    free_delivery_over: 0,
    discount_percent: 0,
    tagline: DEFAULT_TAGLINE,
    theme_color: defaultColor,
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Store-Key, X-Super-Key, X-Admin-Key');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      if (req.headers['x-store-key']) {
        const auth = await requireActiveStoreAdmin(req);
        if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
        return res.status(200).json(await loadSettings(auth.store));
      }

      const store = await resolvePublicStore(req);
      if (!store) return res.status(404).json({ error: 'Store not found' });
      if (!storeIsActive(store)) {
        return res.status(403).json({ error: 'This store is not accepting orders right now.' });
      }
      return res.status(200).json(await loadSettings(store));
    }

    if (req.method === 'PUT') {
      const auth = await requireActiveStoreAdmin(req);
      if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
      const store = auth.store;
      const body = req.body ?? {};
      const patch = {};

      if ('store_name' in body) {
        const name = String(body.store_name ?? '').trim();
        if (!name) return res.status(400).json({ error: 'Store name is required' });
        patch.store_name = name;
      }
      if ('tagline' in body) patch.tagline = String(body.tagline ?? '').trim();
      if ('theme_color' in body) {
        const c = String(body.theme_color ?? '').trim();
        if (c && /^#[0-9A-Fa-f]{6}$/.test(c)) patch.theme_color = c;
      }
      if ('whatsapp_number' in body) patch.whatsapp_number = String(body.whatsapp_number ?? '').trim();

      for (const field of ['discount_percent', 'delivery_fee', 'free_delivery_over']) {
        if (!(field in body)) continue;
        const n = Number(body[field]);
        if (!Number.isFinite(n) || n < 0) return res.status(400).json({ error: `${field} must be a positive number` });
        if (field === 'discount_percent' && n > 100) return res.status(400).json({ error: 'Discount cannot be more than 100%' });
        patch[field] = n;
      }

      if (Object.keys(patch).length === 0) return res.status(400).json({ error: 'Nothing to update' });

      const existing = await loadSettings(store);
      if (existing.id) {
        const { data, error } = await supabase
          .from('settings').update(patch).eq('id', existing.id).select().single();
        if (error) throw error;
        return res.status(200).json(data);
      }
      const { data, error } = await supabase
        .from('settings')
        .insert({ ...patch, store_id: store.id, store_name: patch.store_name || store.name })
        .select()
        .single();
      if (error) throw error;
      return res.status(200).json(data);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
