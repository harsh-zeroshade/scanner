import supabase from './db-client.js';
import {
  requireActiveStoreAdmin, resolvePublicStore, storeIsActive,
} from './store.js';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=400&fit=crop';

function parseProduct(body) {
  const name = String(body.name ?? '').trim();
  const category = String(body.category ?? '').trim();
  const price = Number(body.price);
  const mrp = body.mrp === undefined || body.mrp === '' ? price : Number(body.mrp);
  const rating = body.rating === undefined || body.rating === '' ? 4.5 : Number(body.rating);

  let stockQty = null;
  if (body.stock_qty !== undefined && body.stock_qty !== null && body.stock_qty !== '') {
    const n = Number(body.stock_qty);
    if (!Number.isFinite(n) || n < 0) return { error: 'Stock quantity must be 0 or more' };
    stockQty = Math.floor(n);
  }

  if (!name) return { error: 'Product name is required' };
  if (!category) return { error: 'Category is required' };
  if (!Number.isFinite(price) || price < 0) return { error: 'Enter a valid price' };
  if (!Number.isFinite(mrp) || mrp < 0) return { error: 'Enter a valid MRP' };
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) return { error: 'Rating must be between 0 and 5' };

  return {
    value: {
      name,
      brand: String(body.brand ?? '').trim(),
      category,
      description: String(body.description ?? '').trim(),
      price,
      mrp,
      unit: String(body.unit ?? '').trim() || '1 unit',
      image_url: String(body.image_url ?? '').trim() || FALLBACK_IMAGE,
      badge: body.badge ? String(body.badge).trim().toUpperCase() : null,
      in_stock: stockQty === 0 ? false : body.in_stock !== false,
      rating,
      stock_qty: stockQty,
    },
  };
}

// stock_qty arrives with supabase/upgrade.sql. Keep saving products on the old schema.
function needsStockFallback(error) {
  const text = `${error?.code || ''} ${error?.message || ''} ${error?.details || ''}`.toLowerCase();
  return text.includes('pgrst204') || text.includes('stock_qty') || (text.includes('column') && text.includes('schema cache'));
}

function withoutStock(value) {
  const copy = { ...value };
  delete copy.stock_qty;
  return copy;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Store-Key, X-Super-Key, X-Admin-Key');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      // Store staff: full list of the signed-in store.
      if (req.headers['x-store-key']) {
        const auth = await requireActiveStoreAdmin(req);
        if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
        const { data, error } = await supabase
          .from('products')
          .select('*')
          .eq('store_id', auth.store.id)
          .order('id', { ascending: true });
        if (error) throw error;
        return res.status(200).json(data);
      }

      // Customer storefront: products of the store in ?store=slug (or the first store).
      const store = await resolvePublicStore(req);
      if (!store) return res.status(404).json({ error: 'Store not found' });
      if (!storeIsActive(store)) {
        return res.status(403).json({ error: 'This store is not accepting orders right now.' });
      }
      let query = supabase.from('products').select('*').eq('store_id', store.id);
      const category = req.query.category;
      const q = req.query.q;
      if (category && category !== 'All') query = query.eq('category', category);
      if (q) query = query.ilike('name', `%${q}%`);
      const { data, error } = await query.order('id', { ascending: true });
      if (error) throw error;
      return res.status(200).json(data);
    }

    const auth = await requireActiveStoreAdmin(req);
    if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
    const store = auth.store;

    if (req.method === 'POST') {
      const parsed = parseProduct(req.body ?? {});
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      const row = { ...parsed.value, store_id: store.id };
      let { data, error } = await supabase.from('products').insert(row).select().single();
      if (error && needsStockFallback(error)) {
        const retry = await supabase.from('products').insert(withoutStock(row)).select().single();
        data = retry.data;
        error = retry.error;
      }
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      const { id } = req.body ?? {};
      if (!id) return res.status(400).json({ error: 'Product id is required' });
      const parsed = parseProduct(req.body ?? {});
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      let { data, error } = await supabase
        .from('products')
        .update(parsed.value)
        .eq('id', id)
        .eq('store_id', store.id)
        .select()
        .single();
      if (error && needsStockFallback(error)) {
        const retry = await supabase
          .from('products')
          .update(withoutStock(parsed.value))
          .eq('id', id)
          .eq('store_id', store.id)
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (error) throw error;
      return res.status(200).json(data);
    }

    if (req.method === 'DELETE') {
      const id = req.query.id || req.body?.id;
      if (!id) return res.status(400).json({ error: 'Product id is required' });
      const { error } = await supabase.from('products').delete().eq('id', id).eq('store_id', store.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
