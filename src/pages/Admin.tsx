import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, BellOff, ClipboardList, LayoutDashboard, LogOut, Package, QrCode, RefreshCw,
  Settings as SettingsIcon, ShieldCheck, Store as StoreIcon,
} from 'lucide-react';
import { useShop } from '../contexts/ShopContext';
import { playNewOrderBeep } from '../lib/sound';
import {
  adminCheck, adminLogin, clearAdminKey, fetchAllOrders, fetchAllProducts, fetchSettings,
} from '../lib/admin';
import { daysLeft, formatDateShort, storeStatus } from '../lib/stores';
import { defaultBrandColor } from '../lib/storeType';
import type { Order, Product, Settings, Store } from '../lib/types';
import AdminOverview from '../components/admin/AdminOverview';
import AdminOrders from '../components/admin/AdminOrders';
import AdminProducts from '../components/admin/AdminProducts';
import AdminSettings from '../components/admin/AdminSettings';
import AdminQR from '../components/admin/AdminQR';

type Tab = 'overview' | 'orders' | 'products' | 'qr' | 'settings';

const TABS: { key: Tab; label: string; Icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { key: 'orders', label: 'Orders', Icon: ClipboardList },
  { key: 'products', label: 'Products', Icon: Package },
  { key: 'qr', label: 'QR Code', Icon: QrCode },
  { key: 'settings', label: 'Settings', Icon: SettingsIcon },
];

export default function Admin() {
  const { loading, demoMode } = useShop();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [adminStore, setAdminStore] = useState<Store | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try { return localStorage.getItem('medora_admin_sound') !== '0'; } catch { return true; }
  });
  const placedCountRef = useRef<number | null>(null);

  useEffect(() => {
    if (loading) return;
    let active = true;
    adminCheck(demoMode)
      .then((store) => {
        if (!active) return;
        if (store) {
          setAdminStore(store);
          setAuthed(true);
        } else {
          setAuthed(false);
        }
      })
      .catch(() => { if (active) setAuthed(false); });
    return () => { active = false; };
  }, [loading, demoMode]);

  const handleAuthLost = useCallback((message: string) => {
    clearAdminKey();
    setAuthed(false);
    setAdminStore(null);
    setOrders([]);
    setProducts([]);
    setSettings(null);
    setTab('overview');
    setLoginError(message);
  }, []);

  const loadAll = useCallback(async (quiet = false) => {
    if (!authed) return;
    if (!quiet) setDataLoading(true);
    try {
      const [o, p, s] = await Promise.all([
        fetchAllOrders(demoMode),
        fetchAllProducts(demoMode),
        fetchSettings(demoMode),
      ]);
      setOrders(o);
      setProducts(p);
      setSettings(s);
      setLoadError('');
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 401 || e.status === 403) {
        handleAuthLost(e.message || 'Session ended. Enter the passcode again.');
      } else if (!quiet) {
        setLoadError(e.message || 'Could not load the dashboard data');
      }
    } finally {
      if (!quiet) setDataLoading(false);
    }
  }, [authed, demoMode, handleAuthLost]);

  useEffect(() => {
    if (authed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load data after sign-in
      loadAll().catch(() => {});
    }
  }, [authed, loadAll]);

  useEffect(() => {
    if (!authed) return;
    const id = window.setInterval(() => {
      if (!document.hidden) loadAll(true).catch(() => {});
    }, 6000);
    return () => window.clearInterval(id);
  }, [authed, loadAll]);

  // Short chime when a new order arrives while the dashboard is open.
  useEffect(() => {
    const placedCount = orders.filter((o) => o.status === 'placed').length;
    if (placedCountRef.current !== null && placedCount > placedCountRef.current && soundOn) {
      playNewOrderBeep();
    }
    placedCountRef.current = placedCount;
  }, [orders, soundOn]);

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      try { localStorage.setItem('medora_admin_sound', next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    try {
      const store = await adminLogin(demoMode, keyInput);
      setKeyInput('');
      setAdminStore(store);
      setAuthed(true);
    } catch (err) {
      setLoginError((err as Error).message || 'Login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    clearAdminKey();
    setAuthed(false);
    setAdminStore(null);
    setKeyInput('');
    setOrders([]);
    setProducts([]);
    setSettings(null);
    setTab('overview');
    setLoginError('');
  };

  const storeName = settings?.store_name || adminStore?.name || 'Medora Pharmacy';
  const brand = settings?.theme_color || defaultBrandColor(adminStore?.business_type);
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand', brand);
    root.style.setProperty('--brand-dark', `color-mix(in srgb, ${brand} 72%, black)`);
    root.style.setProperty('--brand-light', `color-mix(in srgb, ${brand} 16%, white)`);
  }, [brand]);
  const activeCount = orders.filter((o) => ['placed', 'confirmed', 'packed', 'out_for_delivery'].includes(o.status)).length;
  const subState = adminStore ? storeStatus(adminStore) : 'active';
  const left = adminStore ? daysLeft(adminStore) : 0;

  if (loading || authed === null) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#FAF8F4]">
        <RefreshCw size={26} className="animate-spin text-[var(--brand)]" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[var(--brand-dark)] px-5 py-10">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm rounded-3xl border border-black/5 bg-white p-7 shadow-[0_30px_80px_rgba(4,35,28,0.35)]"
        >
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-dark)] text-white">
            <ShieldCheck size={26} />
          </div>
          <h1 className="text-center text-[20px] font-extrabold text-[#123A32]">Store login</h1>
          <p className="mt-1 text-center text-[11.5px] font-medium text-[#7C948D]">
            For store staff. Enter the passcode given by the store owner.
          </p>

          <label className="mt-6 block">
            <span className="mb-1.5 block text-[10.5px] font-bold text-[#7C948D]">Store passcode</span>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Enter passcode"
              autoFocus
              className="w-full rounded-xl border border-[var(--brand-light)] bg-[#FAFCFB] px-3.5 py-3 text-[13px] font-bold text-[#173B34] outline-none transition focus:border-[var(--brand)]"
            />
          </label>
          {loginError && (
            <p className="mt-2 rounded-xl bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]">{loginError}</p>
          )}
          {demoMode && (
            <p className="mt-3 rounded-xl bg-[#F6F3EC] px-3 py-2 text-[10.5px] font-semibold text-[#6B5A33]">
              Demo store: Medora Pharmacy. Passcode <b className="tracking-wider">admin123</b>.
            </p>
          )}
          <button
            type="submit"
            disabled={loggingIn}
            className="mt-5 w-full rounded-2xl bg-[var(--brand-dark)] py-3.5 text-[13px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60"
          >
            {loggingIn ? 'Checking…' : 'Sign in'}
          </button>
          <div className="mt-4 flex items-center justify-between text-[11px] font-bold">
            <Link to="/" className="text-[var(--brand)]">Back to store</Link>
            <Link to="/superadmin" className="text-[#8A5A0B]">Store owner? Open owner console</Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F6F4EF] text-[#123A32]">
      <header className="sticky top-0 z-10 border-b border-[#E5E0D5] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-dark)] text-white">
              <StoreIcon size={19} />
            </span>
            <div>
              <div className="text-[15px] font-extrabold">{storeName}</div>
              <div className="text-[10.5px] font-semibold text-[#7C948D]">Orders, stock and counter pickup</div>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {adminStore && (
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${subState === 'active' ? 'bg-[var(--brand-light)] text-[var(--brand-dark)]' : 'bg-[#FDECE6] text-[#C2542C]'}`}>
                {subState === 'active'
                  ? `${adminStore.plan_label || 'Plan'} · ${left} ${left === 1 ? 'day' : 'days'} left`
                  : subState === 'expired'
                  ? `Expired on ${formatDateShort(adminStore.expires_at)}`
                  : 'Suspended'}
              </span>
            )}
            {demoMode && (
              <span className="rounded-full bg-[#F6F3EC] px-2.5 py-1 text-[10px] font-extrabold text-[#6B5A33]">DEMO DATA</span>
            )}
            <button
              onClick={toggleSound}
              title={soundOn ? 'New order sound is on' : 'New order sound is muted'}
              className="flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-3 py-2 text-[11px] font-bold text-[#3C5A52]"
            >
              {soundOn ? <Bell size={13} /> : <BellOff size={13} />} {soundOn ? 'Sound on' : 'Muted'}
            </button>
            <button
              onClick={() => loadAll().catch(() => {})}
              className="flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-3 py-2 text-[11px] font-bold text-[#3C5A52]"
            >
              <RefreshCw size={13} className={dataLoading ? 'animate-spin' : ''} /> Refresh
            </button>
            <Link
              to={adminStore ? `/s/${adminStore.slug}` : '/'}
              className="flex items-center gap-1.5 rounded-full border border-[#E5E0D5] bg-white px-3 py-2 text-[11px] font-bold text-[#3C5A52]"
            >
              <StoreIcon size={13} /> Open store
            </Link>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-full bg-[#FDECE6] px-3 py-2 text-[11px] font-bold text-[#C2542C]"
            >
              <LogOut size={13} /> Logout
            </button>
          </div>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {TABS.map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-bold transition ${tab === key ? 'bg-[var(--brand-dark)] text-white' : 'text-[#5F7B72] hover:bg-[#F1EEE7]'}`}
            >
              <Icon size={15} /> {label}
              {key === 'orders' && activeCount > 0 && (
                <span className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${tab === key ? 'bg-white/20 text-white' : 'bg-[#FFC85A] text-[#5A3B06]'}`}>
                  {activeCount}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
        {loadError && (
          <div className="mb-4 flex items-center justify-between rounded-2xl bg-[#FDECE6] px-4 py-3 text-[12px] font-bold text-[#C2542C]">
            {loadError}
            <button onClick={() => loadAll().catch(() => {})} className="underline">Retry</button>
          </div>
        )}

        {tab === 'overview' && (
          <AdminOverview
            orders={orders}
            products={products}
            storeName={storeName}
            onOpenOrders={() => setTab('orders')}
            onOpenProducts={() => setTab('products')}
          />
        )}

        {tab === 'orders' && (
          <AdminOrders
            orders={orders}
            demo={demoMode}
            storeName={storeName}
            onOrderUpdated={(updated) => {
              setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
            }}
            onReload={() => loadAll(true).catch(() => {})}
          />
        )}

        {tab === 'products' && (
          <AdminProducts
            products={products}
            demo={demoMode}
            onChanged={() => loadAll(true).catch(() => {})}
          />
        )}

        {tab === 'qr' && <AdminQR settings={settings} storeSlug={adminStore?.slug || ''} />}

        {tab === 'settings' && (
          <AdminSettings
            key={settings ? 'loaded' : 'empty'}
            settings={settings ? { ...settings, store_name: storeName } : null}
            adminStore={adminStore}
            demo={demoMode}
            onSaved={setSettings}
            onReloadAll={() => loadAll().catch(() => {})}
          />
        )}
      </main>
    </div>
  );
}
