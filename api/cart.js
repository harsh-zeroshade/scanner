import supabase from './db-client.js';
import { resolvePublicStore, storeIsActive } from './store.js';

const EMBED = '*, products(*)';

async function publicStore(req, res) {
  const store = await resolvePublicStore(req);
  if (!store) {
    res.status(404).json({ error: 'Store not found' });
    return null;
  }
  if (!storeIsActive(store)) {
    res.status(403).json({ error: 'This store is not accepting orders right now.' });
    return null;
  }
  return store;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Store-Key');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const session = req.query.session;
      if (!session) return res.status(200).json([]);
      const store = await publicStore(req, res);
      if (!store) return;
      const { data, error } = await supabase
        .from('cart_items')
        .select(EMBED)
        .eq('session_key', session)
        .eq('store_id', store.id)
        .order('id', { ascending: true });
      if (error) throw error;
      return res.status(200).json((data || []).filter((row) => row.products));
    }

    if (req.method === 'POST') {
      const { session_key, product_id, quantity = 1 } = req.body ?? {};
      if (!session_key || !product_id) return res.status(400).json({ error: 'session_key and product_id are required' });
      const store = await publicStore(req, res);
      if (!store) return;

      const { data: product, error: productError } = await supabase
        .from('products')
        .select('id, in_stock, store_id')
        .eq('id', product_id)
        .maybeSingle();
      if (productError) throw productError;
      if (!product || Number(product.store_id) !== Number(store.id)) {
        return res.status(404).json({ error: 'Product not found' });
      }
      if (product.in_stock === false) return res.status(400).json({ error: 'This item is out of stock' });

      const qty = Math.max(1, Math.floor(Number(quantity) || 1));
      const { data: existing, error: findError } = await supabase
        .from('cart_items')
        .select('id, quantity')
        .eq('session_key', session_key)
        .eq('store_id', store.id)
        .eq('product_id', product_id)
        .maybeSingle();
      if (findError) throw findError;
      if (existing) {
        const { data, error } = await supabase
          .from('cart_items')
          .update({ quantity: existing.quantity + qty })
          .eq('id', existing.id)
          .select(EMBED)
          .single();
        if (error) throw error;
        return res.status(200).json(data);
      }
      const { data, error } = await supabase
        .from('cart_items')
        .insert({ session_key, product_id, quantity: qty, store_id: store.id })
        .select(EMBED)
        .single();
      if (error) throw error;
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      const { id, quantity } = req.body ?? {};
      if (!id || quantity === undefined) return res.status(400).json({ error: 'id and quantity are required' });
      const store = await publicStore(req, res);
      if (!store) return;
      const qty = Math.floor(Number(quantity));
      if (!Number.isFinite(qty)) return res.status(400).json({ error: 'Quantity must be a number' });
      if (qty <= 0) {
        const { error } = await supabase.from('cart_items').delete().eq('id', id).eq('store_id', store.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }
      const { data, error } = await supabase
        .from('cart_items')
        .update({ quantity: qty })
        .eq('id', id)
        .eq('store_id', store.id)
        .select(EMBED)
        .single();
      if (error) throw error;
      return res.status(200).json(data);
    }

    if (req.method === 'DELETE') {
      const { id, session_key } = req.body ?? {};
      const store = await publicStore(req, res);
      if (!store) return;
      if (id) {
        const { error } = await supabase.from('cart_items').delete().eq('id', id).eq('store_id', store.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }
      if (session_key) {
        const { error } = await supabase
          .from('cart_items').delete().eq('session_key', session_key).eq('store_id', store.id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }
      return res.status(400).json({ error: 'id or session_key is required' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
