import { useEffect } from 'react';
import { RefreshCw, Store, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import BottomNav from './BottomNav';
import { useShop } from '../contexts/ShopContext';

function Skeleton() {
  return (
    <div className="space-y-5 p-5">
      <div className="h-24 animate-pulse rounded-3xl bg-[var(--brand-light)]" />
      <div className="h-11 animate-pulse rounded-2xl bg-[var(--brand-light)]" />
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-8 w-20 animate-pulse rounded-full bg-[var(--brand-light)]" />)}
      </div>
      <div className="h-32 animate-pulse rounded-3xl bg-[var(--brand-light)]" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-56 animate-pulse rounded-3xl bg-[var(--brand-light)]" />)}
      </div>
    </div>
  );
}

export default function AppShell({
  children,
  fab,
  overlay,
}: {
  children: ReactNode;
  fab?: ReactNode;
  overlay?: ReactNode;
}) {
  const { loading, error, refresh, closedMessage, store, settings, demoMode } = useShop();
  const brand = settings?.theme_color || (store?.business_type === 'cafe' ? '#8B5A2B' : store?.business_type === 'restaurant' ? '#C2542C' : '#0B7A5C');
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--brand', brand);
    root.style.setProperty('--brand-dark', `color-mix(in srgb, ${brand} 72%, black)`);
    root.style.setProperty('--brand-light', `color-mix(in srgb, ${brand} 16%, white)`);
  }, [brand]);

  return (
    <div className="app-frame">
      {/* Demo mode banner — shown above content, never blocks it */}
      {!loading && demoMode && !closedMessage && (
        <div className="flex shrink-0 items-center gap-2 bg-[#FFF8E6] px-4 py-2 text-[10.5px] font-semibold text-[#7A5200]">
          <WifiOff size={12} className="shrink-0" />
          <span className="flex-1">Demo mode. Cart and orders are saved in this browser.</span>
          <button
            onClick={() => refresh()}
            className="shrink-0 rounded-full bg-[#FFC85A]/40 px-2 py-0.5 text-[10px] font-bold text-[#7A5200]"
          >
            Retry
          </button>
        </div>
      )}

      <main className="no-scrollbar relative flex-1 overflow-y-auto overflow-x-hidden bg-[#FAF8F4]">
        {loading ? (
          <Skeleton />
        ) : closedMessage ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#F1EEE7] text-[var(--brand)]">
              <Store size={28} />
            </div>
            <h2 className="text-lg font-extrabold text-[#123A32]">
              {store ? store.name : 'Store unavailable'}
            </h2>
            <p className="text-sm leading-relaxed text-[#7C948D]">{closedMessage}</p>
            <button
              onClick={() => refresh()}
              className="mt-2 rounded-full bg-[var(--brand)] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[var(--brand)]/20"
            >
              Try again
            </button>
          </div>
        ) : error && !demoMode ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#FDECE6] text-[#E2683C]">
              <RefreshCw size={28} />
            </div>
            <h2 className="text-lg font-extrabold text-[#123A32]">Could not load the store</h2>
            <p className="text-sm leading-relaxed text-[#7C948D]">{error}</p>
            <button
              onClick={() => refresh()}
              className="rounded-full bg-[var(--brand)] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[var(--brand)]/20"
            >
              Try again
            </button>
          </div>
        ) : (
          children
        )}
      </main>
      {fab}
      <BottomNav />
      {overlay}
    </div>
  );
}
