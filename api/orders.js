import supabase from './db-client.js';
import {
  requireActiveStoreAdmin, resolvePublicStore, storeIsActive,
} from './store.js';
import { buildGreetingMessage, sendWhatsAppMessages } from './whatsapp.js';

const STATUSES = ['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'];
const PAYMENTS = ['Cash', 'UPI', 'Card'];
const EMBED = '*, order_items(*)';

// Extra columns added by supabase/upgrade.sql. The API also keeps working if a
// column is missing (it retries without the extra fields).
const OPTIONAL_COLUMNS = [
  'store_id', 'coupon_code', 'pickup_otp', 'prescription_image', 'risk_flag',
  'points_earned', 'points_used', 'whatsapp_sent_at',
];

// Keep in sync with src/lib/useCoupon.ts
const COUPONS = {
  LUCKY7:    { type: 'percent', value: 15, min: 0 },
  WELCOME10: { type: 'percent', value: 10, min: 0 },
  FLAT50:    { type: 'flat',    value: 50, min: 300 },
  HEALTH20:  { type: 'percent', value: 20, min: 500 },
  SAVE100:   { type: 'flat',    value: 100, min: 700 },
};

function money(n) { return Math.round(Number(n) * 100) / 100; }

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

function buildReceipt({ storeName, orderCode, customerName, date, lines, subtotal, discount, total, paymentMethod }) {
  return [
    `*${storeName} — Digital Receipt*`,
    `Order: ${orderCode}`,
    `Token: #${orderCode.slice(-3)}`,
    `Customer: ${customerName}`,
    `Date: ${date}`,
    '',
    '*Items*',
    ...lines,
    '',
    `Subtotal: ₹${subtotal}`,
    ...(discount > 0 ? [`Discount: -₹${discount}`] : []),
    `*Total: ₹${total}*`,
    `Payment: ${paymentMethod} (pay at counter)`,
    'Pickup: In-store counter',
    '',
    'Thank you for shopping with us!',
  ].join('\n');
}

function buildPlacedMessage({ storeName, orderCode, customerName, total, pickupOtp }) {
  const first = String(customerName || '').trim().split(/\s+/)[0] || 'there';
  return [
    `Hi ${first},`,
    `We received your order ${orderCode} at ${storeName}.`,
    `Token: #${orderCode.slice(-3)} · Total to pay at counter: ₹${total}`,
    pickupOtp ? `Pickup code: ${pickupOtp}` : '',
    '',
    'We are packing your order now. We will message you again when it is ready for pickup.',
  ].filter(Boolean).join('\n');
}

function buildReadyMessage({ storeName, orderCode, customerName, total, pickupOtp }) {
  const first = String(customerName || '').trim().split(/\s+/)[0] || 'there';
  return [
    `Hi ${first},`,
    `Your order ${orderCode} is ready at the ${storeName} counter.`,
    pickupOtp ? `Please show pickup code ${pickupOtp} at the counter.` : 'Please show your token number at the counter.',
    `Amount to pay: ₹${total}`,
    '',
    'Thank you for shopping with us.',
  ].join('\n');
}

function isMissingColumn(error) {
  const text = `${error?.code || ''} ${error?.message || ''} ${error?.details || ''}`.toLowerCase();
  if (text.includes('pgrst204')) return true;
  if (text.includes('schema cache')) return true;
  if (text.includes('column') && (text.includes('does not exist') || text.includes('could not find'))) return true;
  return false;
}

function withoutOptional(row) {
  const copy = { ...row };
  for (const key of OPTIONAL_COLUMNS) delete copy[key];
  return copy;
}

function detectRisk({ phone, total, items }) {
  const reasons = [];
  const big = items.find((i) => i.quantity >= 10);
  if (big) reasons.push(`High quantity (${big.quantity} x ${big.name})`);
  if (total > 5000) reasons.push('Large order value');
  const digits = digitsOnly(phone);
  if (digits.length >= 10 && new Set(digits.split('')).size <= 2) reasons.push('Unusual phone number');
  return reasons.length ? reasons.join('; ') : null;
}

async function sendIfConfigured(phone, messages) {
  try {
    return await sendWhatsAppMessages(phone, messages);
  } catch (err) {
    return { attempted: true, sent: false, error: err?.message || 'WhatsApp request failed' };
  }
}

async function loadStoreSettings(store) {
  try {
    const { data, error } = await supabase.from('settings').select('*').eq('store_id', store.id).maybeSingle();
    if (!error && data) return data;
  } catch {
    /* settings table may not have store_id yet */
  }
  return { store_name: store.name, discount_percent: 0 };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Store-Key, X-Super-Key, X-Admin-Key');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (req.method === 'GET') {
      const { session, id } = req.query;
      const isStaffCall = Boolean(req.headers['x-store-key']);

      if (id) {
        const { data, error } = await supabase.from('orders').select(EMBED).eq('id', id).single();
        if (error) throw error;
        if (isStaffCall) {
          const auth = await requireActiveStoreAdmin(req);
          if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
          if (Number(data.store_id) !== Number(auth.store.id)) {
            return res.status(403).json({ error: 'Order not found for this store' });
          }
          return res.status(200).json(data);
        }
        if (data.session_key !== session) {
          return res.status(403).json({ error: 'You can only view your own order' });
        }
        return res.status(200).json(data);
      }

      if (isStaffCall) {
        const auth = await requireActiveStoreAdmin(req);
        if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
        const { data, error } = await supabase
          .from('orders')
          .select(EMBED)
          .eq('store_id', auth.store.id)
          .order('created_at', { ascending: false });
        if (error) throw error;
        return res.status(200).json(data);
      }

      if (!session) return res.status(401).json({ error: 'Session is required' });
      const store = await resolvePublicStore(req);
      if (!store) return res.status(404).json({ error: 'Store not found' });
      if (!storeIsActive(store)) {
        return res.status(403).json({ error: 'This store is not accepting orders right now.' });
      }
      const { data, error } = await supabase
        .from('orders')
        .select(EMBED)
        .eq('session_key', session)
        .eq('store_id', store.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }

    if (req.method === 'POST') {
      const store = await resolvePublicStore(req);
      if (!store) return res.status(404).json({ error: 'Store not found' });
      if (!storeIsActive(store)) {
        return res.status(403).json({ error: 'This store is not accepting orders right now.' });
      }

      const body = req.body ?? {};
      const { session_key, customer_name, phone, payment_method, note, coupon_code, prescription_image } = body;
      const name = String(customer_name || '').trim();
      const cleanPhone = digitsOnly(phone);
      const payment = String(payment_method || '');

      if (!session_key) return res.status(400).json({ error: 'Session is required' });
      if (!name) return res.status(400).json({ error: 'Please enter your name' });
      if (!/^\d{10,13}$/.test(cleanPhone)) return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp number' });
      if (!PAYMENTS.includes(payment)) return res.status(400).json({ error: 'Please choose a payment method' });

      let prescription = null;
      if (prescription_image) {
        if (typeof prescription_image !== 'string' || !prescription_image.startsWith('data:image/')) {
          return res.status(400).json({ error: 'Prescription must be an image' });
        }
        if (prescription_image.length > 1500000) {
          return res.status(413).json({ error: 'Prescription image is too large. Please upload a smaller photo.' });
        }
        prescription = prescription_image;
      }

      const { data: cart, error: cartError } = await supabase
        .from('cart_items')
        .select('*, products(*)')
        .eq('session_key', session_key)
        .eq('store_id', store.id)
        .order('id', { ascending: true });
      if (cartError) throw cartError;

      const validCart = (cart || []).filter((row) => row.products && Number(row.products.store_id ?? store.id) === Number(store.id));
      if (validCart.length === 0) return res.status(400).json({ error: 'Your bucket is empty' });

      const blocked = validCart.find((row) => row.products.in_stock === false);
      if (blocked) {
        return res.status(400).json({ error: `"${blocked.products.name}" is out of stock. Remove it from your bucket to continue.` });
      }

      const config = await loadStoreSettings(store);
      const storeName = config.store_name || store.name;
      const discountPercent = Number(config.discount_percent ?? 0);

      const subtotal = money(validCart.reduce((sum, row) => sum + Number(row.products.price) * row.quantity, 0));
      const storeDiscount = money(subtotal * discountPercent / 100);

      let couponCode = '';
      let couponDiscount = 0;
      if (coupon_code) {
        const key = String(coupon_code).trim().toUpperCase();
        const coupon = COUPONS[key];
        if (coupon && subtotal >= coupon.min) {
          couponCode = key;
          couponDiscount = coupon.type === 'percent'
            ? money(subtotal * coupon.value / 100)
            : Math.min(coupon.value, subtotal);
        }
      }

      // Loyalty points: 100 points = ₹10 off, only from collected orders of this session and store.
      let pointsUsed = 0;
      let pointsSaving = 0;
      const requestedPoints = Math.floor(Number(body.points_to_use) || 0);
      if (requestedPoints >= 100) {
        try {
          const { data: pastOrders, error: pastError } = await supabase
            .from('orders')
            .select('id, status, points_earned, points_used')
            .eq('session_key', session_key)
            .eq('store_id', store.id)
            .eq('status', 'delivered');
          if (!pastError && Array.isArray(pastOrders)) {
            const balance = pastOrders.reduce(
              (sum, o) => sum + Math.max(0, Number(o.points_earned || 0)) - Math.max(0, Number(o.points_used || 0)),
              0,
            );
            const usable = Math.min(requestedPoints - (requestedPoints % 100), balance - (balance % 100));
            if (usable >= 100) {
              pointsSaving = Math.min(subtotal, money((usable / 100) * 10));
              pointsUsed = Math.round(pointsSaving * 10);
            }
          }
        } catch {
          /* points columns may not exist yet */
        }
      }

      const discount = Math.min(subtotal, money(storeDiscount + couponDiscount + pointsSaving));
      const total = money(subtotal - discount);
      const pointsEarned = Math.floor(Math.max(0, total) / 10);
      const pickupOtp = String(Math.floor(1000 + Math.random() * 9000));
      const riskFlag = detectRisk({
        phone: cleanPhone,
        total,
        items: validCart.map((row) => ({ name: row.products.name, quantity: Number(row.quantity) || 0 })),
      });

      const orderCode = 'MD-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90) + 10);
      const now = new Date().toISOString();
      const dateLabel = new Date(now).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

      const lines = validCart.map((row) => `${row.quantity} x ${row.products.name} (${row.products.unit}) — ₹${money(Number(row.products.price) * row.quantity)}`);
      const receipt = buildReceipt({
        storeName,
        orderCode,
        customerName: name,
        date: dateLabel,
        lines,
        subtotal,
        discount,
        total,
        paymentMethod: payment,
      });

      const payload = {
        order_code: orderCode,
        session_key,
        store_id: store.id,
        customer_name: name,
        phone: cleanPhone,
        address: storeName,
        payment_method: payment,
        delivery_slot: 'At counter',
        note: String(note || '').trim(),
        subtotal,
        delivery_fee: 0,
        discount,
        total,
        status: 'placed',
        whatsapp_receipt: receipt,
        created_at: now,
        coupon_code: couponCode || null,
        pickup_otp: pickupOtp,
        prescription_image: prescription,
        risk_flag: riskFlag,
        points_earned: pointsEarned,
        points_used: pointsUsed,
      };

      let { data: order, error: orderError } = await supabase.from('orders').insert(payload).select().single();
      if (orderError && isMissingColumn(orderError)) {
        const retry = await supabase.from('orders').insert(withoutOptional(payload)).select().single();
        order = retry.data;
        orderError = retry.error;
      }
      if (orderError) throw orderError;

      const items = validCart.map((row) => ({
        order_id: order.id,
        product_id: row.product_id,
        name: row.products.name,
        unit: row.products.unit,
        price: Number(row.products.price),
        quantity: row.quantity,
        image_url: row.products.image_url,
      }));
      const { error: itemsError } = await supabase.from('order_items').insert(items);
      if (itemsError) throw itemsError;

      const { error: clearError } = await supabase
        .from('cart_items')
        .delete()
        .eq('session_key', session_key)
        .eq('store_id', store.id);
      if (clearError) throw clearError;

      // Decrease stock when the product has a stock_qty number (ignored on old schema).
      for (const row of validCart) {
        const qty = Number(row.products.stock_qty);
        if (!Number.isFinite(qty)) continue;
        const left = Math.max(0, qty - Number(row.quantity || 0));
        try {
          const { error: stockError } = await supabase
            .from('products')
            .update({ stock_qty: left, in_stock: left === 0 ? false : row.products.in_stock !== false })
            .eq('id', row.product_id)
            .eq('store_id', store.id);
          if (stockError) break;
        } catch {
          break;
        }
      }

      const { data: full, error: fullError } = await supabase
        .from('orders')
        .select(EMBED)
        .eq('id', order.id)
        .single();
      if (fullError) throw fullError;

      const placedMessage = buildPlacedMessage({
        storeName,
        orderCode,
        customerName: name,
        total,
        pickupOtp: full.pickup_otp || undefined,
      });
      const notifyPlaced = await sendIfConfigured(cleanPhone, [placedMessage]);

      return res.status(201).json({ ...full, notifyPlaced });
    }

    if (req.method === 'PUT') {
      const auth = await requireActiveStoreAdmin(req);
      if (auth.error) return res.status(auth.error.status).json({ error: auth.error.message });
      const store = auth.store;

      const { id, status, otp } = req.body ?? {};
      if (!id || !STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Valid id and status are required' });
      }

      const { data: existing, error: existingError } = await supabase
        .from('orders')
        .select(EMBED)
        .eq('id', id)
        .eq('store_id', store.id)
        .single();
      if (existingError) throw existingError;

      if (status === 'delivered' && existing.pickup_otp && String(otp || '').trim() !== String(existing.pickup_otp)) {
        return res.status(400).json({ error: 'Wrong pickup code. Ask the customer for the 4-digit code on their order page.' });
      }

      const { data, error } = await supabase
        .from('orders')
        .update({ status })
        .eq('id', id)
        .eq('store_id', store.id)
        .select(EMBED)
        .single();
      if (error) throw error;

      const config = await loadStoreSettings(store);
      const storeName = config.store_name || store.name;
      let notify = { attempted: false, sent: false, reason: 'no_message_for_status' };

      if (status === 'delivered') {
        const greeting = buildGreetingMessage(data.customer_name, storeName);
        notify = await sendIfConfigured(data.phone, [data.whatsapp_receipt, greeting]);
      } else if (status === 'out_for_delivery') {
        const ready = buildReadyMessage({
          storeName,
          orderCode: data.order_code,
          customerName: data.customer_name,
          total: data.total,
          pickupOtp: data.pickup_otp || undefined,
        });
        notify = await sendIfConfigured(data.phone, [ready]);
      }

      if (notify.sent) {
        const sentAt = new Date().toISOString();
        try {
          await supabase.from('orders').update({ whatsapp_sent_at: sentAt }).eq('id', data.id);
          data.whatsapp_sent_at = sentAt;
        } catch {
          /* column may not exist yet */
        }
      }

      return res.status(200).json({ ...data, notify });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
