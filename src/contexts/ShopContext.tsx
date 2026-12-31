import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { api, getSession } from '../lib/api';
import type { CartItem, CheckoutDetails, Order, Product, Settings, Store } from '../lib/types';
import * as localDb from '../lib/localDb';
import { buildReceiptMessage, generateOtp, pointsBalance, pointsFor, round2 } from '../lib/messages';
import { detectOrderRisk } from '../lib/insights';
import { couponDiscountFor } from '../lib/useCoupon';
import { closedForCustomers, storeStatus } from '../lib/stores';
import { useNotifications } from '../lib/useNotifications';

const DEMO_NOTICE = 'Demo mode — data is saved in this browser only.';

type ShopValue = {
  session: string;
  store: Store | null;
  storeSlug: string;
  path: (to: string) => string;
  closedMessage: string | null;
  products: Product[];
  cart: CartItem[];
  orders: Order[];
  settings: Settings | null;
  loading: boolean;
  busy: boolean;
  demoMode: boolean;
  error: string | null;
  actionError: string | null;
  notifPermission: NotificationPermission;
  setActionError: (v: string | null) => void;
  refresh: () => Promise<void>;
  addToCart: (productId: number, quantity?: number) => Promise<void>;
  setQty: (id: number, quantity: number) => Promise<void>;
  removeFromCart: (id: number) => Promise<void>;
  clearCart: () => Promise<void>;
  placeOrder: (details: CheckoutDetails) => Promise<Order>;
  requestNotifPermission: () => Promise<void>;
};

const ShopContext = createContext<ShopValue | null>(null);

export function ShopProvider({ children }: { children: ReactNode }) {
  const session = getSession();
  const location = useLocation();
  const RESERVED = ['admin', 'superadmin', 'bucket', 'orders', 'order', 's'];
  const sMatch = location.pathname.match(/^\/s\/([^/]+)/);
  const firstSeg = location.pathname.split('/').filter(Boolean)[0] || '';
  const routeSlug = sMatch
    ? decodeURIComponent(sMatch[1])
    : firstSeg && !RESERVED.includes(firstSeg)
    ? decodeURIComponent(firstSeg)
    : '';

  const [store, setStore] = useState<Store | null>(null);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const demoModeRef = useRef(false);
  const busyRef = useRef(false);
  const storeRef = useRef<Store | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { permission: notifPermission, request: requestNotifPermission, notify } = useNotifications();

  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  const storeId = () => storeRef.current?.id ?? localDb.DEFAULT_STORE_ID;

  const path = useCallback((to: string) => {
    if (!routeSlug) return to;
    const base = location.pathname.startsWith('/s/')
      ? `/s/${encodeURIComponent(routeSlug)}`
      : `/${encodeURIComponent(routeSlug)}`;
    return `${base}${to === '/' ? '' : to}`;
  }, [routeSlug, location.pathname]);

  const applyDemoState = useCallback(() => {
    localDb.ensureDemoStores();
    const stores = localDb.loadStores();
    const info = routeSlug
      ? stores.find((s) => s.slug === routeSlug)
      : stores.find((s) => s.id === localDb.DEFAULT_STORE_ID) ?? stores[0];

    demoModeRef.current = true;
    setDemoMode(true);
    setError(DEMO_NOTICE);

    if (!info) {
      storeRef.current = null;
      setStore(null);
      setProducts([]);
      setCart([]);
      setOrders([]);
      setSettings(null);
      setClosedMessage('Store not found. Check the QR code or ask the store staff for the correct link.');
      return;
    }

    storeRef.current = info;
    setStore(info);

    if (storeStatus(info) !== 'active') {
      setProducts([]);
      setCart([]);
      setOrders([]);
      setSettings(null);
      setClosedMessage(closedForCustomers(info));
      return;
    }

    setClosedMessage(null);
    setProducts(localDb.loadProducts(info.id));
    setCart(localDb.loadCart(session, info.id));
    setOrders(localDb.loadOrders(info.id).filter((o) => o.session_key === session));
    setSettings(localDb.loadSettings(info.id));
  }, [session, routeSlug]);

  const loadFromServer = useCallback(async (): Promise<boolean> => {
    try {
      const info = await api<Store>(`/api/stores${routeSlug ? `?slug=${encodeURIComponent(routeSlug)}` : ''}`);
      if (!info || !info.id) return false;

      demoModeRef.current = false;
      setDemoMode(false);
      storeRef.current = info;
      setStore(info);
      setError(null);

      if (storeStatus(info) !== 'active') {
        setProducts([]);
        setCart([]);
        setOrders([]);
        setSettings(null);
        setClosedMessage(closedForCustomers(info));
        return true;
      }

      const qs = `store=${encodeURIComponent(info.slug)}`;
      const [p, c, o, s] = await Promise.all([
        api<Product[]>(`/api/products?${qs}`),
        api<CartItem[]>(`/api/cart?session=${encodeURIComponent(session)}&${qs}`),
        api<Order[]>(`/api/orders?session=${encodeURIComponent(session)}&${qs}`),
        api<Settings>(`/api/settings?${qs}`),
      ]);
      setClosedMessage(null);
      setProducts(p ?? []);
      setCart(c ?? []);
      setOrders(o ?? []);
      setSettings(s ?? null);
      return true;
    } catch {
      /* backend unreachable — fall back to demo data */
      return false;
    }
  }, [session, routeSlug]);

  const refresh = useCallback(async (tryServer = true) => {
    if (tryServer) {
      const ok = await loadFromServer();
      if (!ok) applyDemoState();
    } else if (demoModeRef.current) {
      applyDemoState();
    } else {
      const ok = await loadFromServer();
      if (!ok) applyDemoState();
    }
    setLoading(false);
  }, [loadFromServer, applyDemoState]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load on mount / store change
    refresh(true).catch(() => {});
  }, [refresh]);

  // Keep the customer view in sync with admin changes (status, products, settings)
  useEffect(() => {
    const tick = () => {
      if (document.hidden || busyRef.current) return;
      refresh(false).catch(() => {});
    };
    const interval = window.setInterval(tick, 5000);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', tick);
    };
  }, [refresh]);

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    busyRef.current = true;
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError((e as Error).message || 'Something went wrong');
      throw e;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  // ── Cart mutations ──────────────────────────────────────────────────────────

  const addToCart = useCallback(async (productId: number, quantity = 1) => {
    const sid = storeId();
    const slug = storeRef.current?.slug || '';
    if (demoModeRef.current) {
      await run(async () => {
        setCart(localDb.demoAddToCart(session, productId, quantity, sid));
      });
    } else {
      await run(async () => {
        await api('/api/cart', {
          method: 'POST',
          body: JSON.stringify({ session_key: session, product_id: productId, quantity, store: slug }),
        });
        await refresh(false);
      });
    }
  }, [run, session, refresh]);

  const setQty = useCallback(async (id: number, quantity: number) => {
    const sid = storeId();
    const slug = storeRef.current?.slug || '';
    if (demoModeRef.current) {
      await run(async () => {
        setCart(localDb.demoSetQty(session, id, quantity, sid));
      });
    } else {
      await run(async () => {
        await api('/api/cart', { method: 'PUT', body: JSON.stringify({ id, quantity, store: slug }) });
        await refresh(false);
      });
    }
  }, [run, session, refresh]);

  const removeFromCart = useCallback(async (id: number) => {
    const sid = storeId();
    const slug = storeRef.current?.slug || '';
    if (demoModeRef.current) {
      await run(async () => {
        setCart(localDb.demoRemoveFromCart(session, id, sid));
      });
    } else {
      await run(async () => {
        await api('/api/cart', { method: 'DELETE', body: JSON.stringify({ id, store: slug }) });
        await refresh(false);
      });
    }
  }, [run, session, refresh]);

  const clearCart = useCallback(async () => {
    const sid = storeId();
    const slug = storeRef.current?.slug || '';
    if (demoModeRef.current) {
      await run(async () => {
        localDb.saveCart(session, [], sid);
        setCart([]);
      });
    } else {
      await run(async () => {
        await api('/api/cart', { method: 'DELETE', body: JSON.stringify({ session_key: session, store: slug }) });
        await refresh(false);
      });
    }
  }, [run, session, refresh]);

  // ── Place order (in-store self pickup) ──────────────────────────────────────

  const placeOrder = useCallback(async (details: CheckoutDetails): Promise<Order> => {
    let created: Order | null = null;
    const sid = storeId();
    const slug = storeRef.current?.slug || '';

    if (demoModeRef.current) {
      await run(async () => {
        const storeSettings = localDb.loadSettings(sid);
        const productsNow = localDb.loadProducts(sid);
        const items = localDb.loadCart(session, sid);
        if (items.length === 0) throw new Error('Your bucket is empty');

        const blocked = items.find((i) => !productsNow.some((p) => p.id === i.product_id && p.in_stock));
        if (blocked) {
          const fresh = productsNow.find((p) => p.id === blocked.product_id);
          throw new Error(`"${fresh?.name || blocked.products.name}" is out of stock. Remove it from your bucket to continue.`);
        }

        const fresh = items.map((i) => ({
          ...i,
          products: productsNow.find((p) => p.id === i.product_id)!,
        }));

        const ordersNow = localDb.loadOrders(sid);
        const subtotal = round2(fresh.reduce((s, i) => s + Number(i.products.price) * i.quantity, 0));
        const storeDiscount = round2(subtotal * Number(storeSettings.discount_percent || 0) / 100);
        const coupon = couponDiscountFor(details.coupon_code, subtotal);

        const requestedPoints = Math.floor(Number(details.points_to_use) || 0);
        const balance = pointsBalance(ordersNow.filter((o) => o.session_key === session));
        const usablePoints = Math.min(requestedPoints - (requestedPoints % 100), balance - (balance % 100));
        const pointsSaving = usablePoints >= 100 ? Math.min(subtotal, round2((usablePoints / 100) * 10)) : 0;
        const pointsUsed = Math.round(pointsSaving * 10);

        const discount = Math.min(subtotal, round2(storeDiscount + coupon.saving + pointsSaving));
        const total = round2(subtotal - discount);
        const pointsEarned = pointsFor(total);
        const pickupOtp = generateOtp();
        const now = new Date().toISOString();
        const orderCode = 'MD-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90) + 10);
        const id = ordersNow.reduce((max, o) => Math.max(max, Number(o.id) || 0), 0) + 1;

        const riskFlag = detectOrderRisk({
          phone: details.phone.trim(),
          total,
          items: fresh.map((i) => ({ name: i.products.name, quantity: i.quantity })),
        });

        const receipt = buildReceiptMessage({
          storeName: storeSettings.store_name,
          orderCode,
          customerName: details.customer_name.trim(),
          createdAt: now,
          items: fresh.map((i) => ({
            name: i.products.name,
            unit: i.products.unit,
            price: Number(i.products.price),
            quantity: i.quantity,
          })),
          subtotal,
          discount,
          total,
          paymentMethod: details.payment_method,
        });

        const demoOrder: Order = {
          id,
          order_code: orderCode,
          session_key: session,
          store_id: sid,
          customer_name: details.customer_name.trim(),
          phone: details.phone.trim(),
          address: storeSettings.store_name,
          payment_method: details.payment_method,
          delivery_slot: 'At counter',
          note: details.note ?? '',
          subtotal,
          delivery_fee: 0,
          discount,
          total,
          status: 'placed',
          whatsapp_receipt: receipt,
          created_at: now,
          coupon_code: coupon.code || undefined,
          pickup_otp: pickupOtp,
          prescription_image: details.prescription_image || undefined,
          risk_flag: riskFlag,
          points_earned: pointsEarned,
          points_used: pointsUsed,
          order_items: fresh.map((i, index) => ({
            id: id * 100 + index + 1,
            order_id: id,
            product_id: i.product_id,
            name: i.products.name,
            unit: i.products.unit,
            price: Number(i.products.price),
            quantity: i.quantity,
            image_url: i.products.image_url,
          })),
        };

        localDb.decrementStock(fresh.map((i) => ({ product_id: i.product_id, quantity: i.quantity })), sid);
        localDb.saveProfile({ name: details.customer_name.trim(), phone: details.phone.trim() });
        setProducts(localDb.loadProducts(sid));
        const all = [demoOrder, ...ordersNow];
        localDb.saveOrders(all, sid);
        localDb.saveCart(session, [], sid);
        setOrders(all.filter((o) => o.session_key === session));
        setCart([]);
        created = demoOrder;
      });
    } else {
      await run(async () => {
        created = await api<Order>('/api/orders', {
          method: 'POST',
          body: JSON.stringify({ session_key: session, store: slug, ...details }),
        });
        localDb.saveProfile({ name: details.customer_name.trim(), phone: details.phone.trim() });
        await refresh(false);
      });
    }

    const order = created as unknown as Order;
    if (order) {
      notify(
        'Order placed',
        `Token #${String(order.order_code).slice(-3)}. Pay and collect at the counter. Your receipt comes on WhatsApp after collection.`,
      );
    }
    return order;
  }, [run, session, refresh, notify]);

  return (
    <ShopContext.Provider value={{
      session, store, storeSlug: routeSlug || store?.slug || '', path, closedMessage,
      products, cart, orders, settings, loading, busy, demoMode, error, actionError,
      notifPermission, setActionError,
      refresh: () => refresh(true),
      addToCart, setQty, removeFromCart, clearCart, placeOrder, requestNotifPermission,
    }}>
      {children}
    </ShopContext.Provider>
  );
}

export function useShop(): ShopValue {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used inside ShopProvider');
  return ctx;
}
