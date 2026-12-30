import supabase from './db-client.js';
import {
  isSuperAdmin, publicStore, requireStoreAdmin, storeIsActive, subscriptionError,
} from './store.js';

// Paid plans only. There is no free plan.
const PLANS = {
  starter: { key: 'starter', label: 'Starter', price: 499, days: 30 },
  growth: { key: 'growth', label: 'Growth', price: 999, days: 90 },
  pro: { key: 'pro', label: 'Pro', price: 1999, days: 365 },
};

function slugify(text) {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'store';
}

function validPasscode(value) {
  return /^[A-Za-z0-9_-]{4,24}$/.test(String(value || ''));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Store-Key, X-Super-Key, X-Admin-Key');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      // Owner: list all stores.
      if (isSuperAdmin(req)) {
        const { data, error } = await supabase
          .from('stores')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        return res.status(200).json(data || []);
      }

      // Store staff: check own passcode and open the dashboard.
      if (req.headers['x-store-key']) {
        const auth = await requireStoreAdmin(req);
        if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
        if (!storeIsActive(auth.store)) {
          return res.status(403).json({ error: subscriptionError(auth.store) });
        }
        return res.status(200).json(auth.store);
      }

      // Customer storefront: public info by slug (never the passcode).
      const slug = req.query.slug;
      if (slug) {
        const { data, error } = await supabase.from('stores').select('*').eq('slug', String(slug)).maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ error: 'Store not found' });
        return res.status(200).json(publicStore(data));
      }
      const { data, error } = await supabase.from('stores').select('*').order('id', { ascending: true }).limit(1);
      if (error) throw error;
      const store = (data && data[0]) || null;
      if (!store) return res.status(404).json({ error: 'Store not found' });
      return res.status(200).json(publicStore(store));
    }

    // Everything below is owner-only.
    if (!isSuperAdmin(req)) return res.status(401).json({ error: 'Owner login required' });

    if (req.method === 'POST') {
      const body = req.body ?? {};
      const name = String(body.name || '').trim();
      const passcode = String(body.passcode || '').trim();
      const plan = PLANS[String(body.plan || '')];
      const businessType = ['pharmacy', 'cafe', 'restaurant'].includes(String(body.business_type || '').toLowerCase())
        ? String(body.business_type).toLowerCase()
        : 'pharmacy';

      if (name.length < 2) return res.status(400).json({ error: 'Enter a store name (at least 2 letters).' });
      if (!validPasscode(passcode)) {
        return res.status(400).json({ error: 'Passcode must be 4 to 24 letters or numbers, with no spaces.' });
      }
      if (!plan) return res.status(400).json({ error: 'Choose a paid plan. There is no free plan.' });

      const { data: clash, error: clashError } = await supabase
        .from('stores').select('id').ilike('passcode', passcode).maybeSingle();
      if (clashError) throw clashError;
      if (clash) return res.status(400).json({ error: 'This passcode is already used by another store. Pick a different one.' });

      const base = slugify(name);
      let slug = base;
      for (let n = 2; n < 50; n += 1) {
        const { data: taken, error: takenError } = await supabase
          .from('stores').select('id').eq('slug', slug).maybeSingle();
        if (takenError) throw takenError;
        if (!taken) break;
        slug = `${base}-${n}`;
      }

      const now = new Date();
      const row = {
        slug,
        name,
        business_type: businessType,
        passcode,
        owner_name: String(body.owner_name || '').trim(),
        phone: String(body.phone || '').trim(),
        plan: plan.key,
        plan_label: `${plan.label} · ${plan.days} days`,
        price: plan.price,
        paid_total: plan.price,
        status: 'active',
        started_at: now.toISOString(),
        expires_at: new Date(now.getTime() + plan.days * 86400000).toISOString(),
        notes: String(body.notes || '').trim(),
        created_at: now.toISOString(),
      };

      const { data: store, error } = await supabase.from('stores').insert(row).select().single();
      if (error) throw error;

      // Give the new store its own settings row (best effort).
      try {
        await supabase.from('settings').insert({
          store_id: store.id,
          store_name: name,
          tagline: 'Order from your phone. Pay and collect at the counter.',
          whatsapp_number: '',
          discount_percent: 0,
          delivery_fee: 0,
          free_delivery_over: 0,
        });
      } catch {
        /* the settings endpoint creates defaults when the row is missing */
      }

      return res.status(201).json(store);
    }

    if (req.method === 'PUT') {
      const body = req.body ?? {};
      const id = body.id;
      if (!id) return res.status(400).json({ error: 'Store id is required' });

      const { data: existing, error: findError } = await supabase
        .from('stores').select('*').eq('id', id).maybeSingle();
      if (findError) throw findError;
      if (!existing) return res.status(404).json({ error: 'Store not found' });

      const action = String(body.action || '');

      if (action === 'renew') {
        const plan = PLANS[String(body.plan || '')];
        if (!plan) return res.status(400).json({ error: 'Choose a plan to renew.' });
        const baseTime = Math.max(Date.now(), new Date(existing.expires_at).getTime() || 0);
        const { data, error } = await supabase
          .from('stores')
          .update({
            plan: plan.key,
            plan_label: `${plan.label} · ${plan.days} days`,
            price: plan.price,
            paid_total: Number(existing.paid_total || 0) + plan.price,
            status: 'active',
            expires_at: new Date(baseTime + plan.days * 86400000).toISOString(),
          })
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        return res.status(200).json(data);
      }

      if (action === 'status') {
        const status = body.status === 'suspended' ? 'suspended' : 'active';
        const { data, error } = await supabase
          .from('stores').update({ status }).eq('id', id).select().single();
        if (error) throw error;
        return res.status(200).json(data);
      }

      if (action === 'update') {
        const name = String(body.name || '').trim();
        const passcode = String(body.passcode || '').trim();
        const businessType = ['pharmacy', 'cafe', 'restaurant'].includes(String(body.business_type || '').toLowerCase())
          ? String(body.business_type).toLowerCase()
          : null;
        if (name.length < 2) return res.status(400).json({ error: 'Enter a store name (at least 2 letters).' });
        if (!validPasscode(passcode)) {
          return res.status(400).json({ error: 'Passcode must be 4 to 24 letters or numbers, with no spaces.' });
        }
        const { data: clash, error: clashError } = await supabase
          .from('stores').select('id').ilike('passcode', passcode).neq('id', id).maybeSingle();
        if (clashError) throw clashError;
        if (clash) return res.status(400).json({ error: 'This passcode is already used by another store. Pick a different one.' });

        const { data, error } = await supabase
          .from('stores')
          .update({
            name,
            passcode,
            ...(businessType ? { business_type: businessType } : {}),
            owner_name: String(body.owner_name || '').trim(),
            phone: String(body.phone || '').trim(),
            notes: String(body.notes || '').trim(),
          })
          .eq('id', id)
          .select()
          .single();
        if (error) throw error;
        try {
          await supabase.from('settings').update({ store_name: name }).eq('store_id', id);
        } catch {
          /* settings row may use its own name */
        }
        return res.status(200).json(data);
      }

      return res.status(400).json({ error: 'Unknown action' });
    }

    if (req.method === 'DELETE') {
      const id = req.body?.id || req.query.id;
      if (!id) return res.status(400).json({ error: 'Store id is required' });
      if (Number(id) === 1) {
        return res.status(400).json({ error: 'The default store cannot be deleted. Suspend it instead.' });
      }
      const { error } = await supabase.from('stores').delete().eq('id', id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
