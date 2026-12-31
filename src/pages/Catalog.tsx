import { useMemo, useState } from 'react';
import { Bell, BellOff, ChevronRight, MessageCircle, Search, SlidersHorizontal, Store, X } from 'lucide-react';
import AppShell from '../components/AppShell';
import AiAssistant from '../components/AiAssistant';
import ProductCard from '../components/ProductCard';
import { useShop } from '../contexts/ShopContext';
import { num } from '../lib/api';
import { storeTypeKey, STORE_TYPE_META } from '../lib/storeType';

export default function Catalog() {
  const { products, cart, settings, store, busy, addToCart, setQty, actionError, setActionError, notifPermission, requestNotifPermission } = useShop();
  const typeMeta = STORE_TYPE_META[storeTypeKey(store?.business_type)];
  const [category, setCategory]     = useState('All');
  const [search, setSearch]         = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort]             = useState<'popular' | 'low' | 'high'>('popular');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [showAll, setShowAll]       = useState(false);
  const [aiOpen, setAiOpen]         = useState(false);

  const categories = useMemo(() => {
    const seen: string[] = [];
    for (const p of products) {
      const c = (p.category || '').trim();
      if (c && !seen.includes(c)) seen.push(c);
    }
    return ['All', ...seen];
  }, [products]);

  const quickCategories = categories.filter((c) => c !== 'All').slice(0, 2);
  const qtyFor   = (id: number) => cart.find((c) => c.product_id === id)?.quantity ?? 0;
  const cartRow  = (id: number) => cart.find((c) => c.product_id === id);

  const visible = useMemo(() => {
    let list = products.filter((p) =>
      (category === 'All' || p.category === category) &&
      (!inStockOnly || p.in_stock) &&
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
       (p.brand || '').toLowerCase().includes(search.toLowerCase()) ||
       (p.category || '').toLowerCase().includes(search.toLowerCase()) ||
       (p.description || '').toLowerCase().includes(search.toLowerCase()))
    );
    if (sort === 'low')  list = [...list].sort((a, b) => num(a.price) - num(b.price));
    if (sort === 'high') list = [...list].sort((a, b) => num(b.price) - num(a.price));
    return showAll || search || category !== 'All' || sort !== 'popular' || inStockOnly
      ? list
      : list.slice(0, 8);
  }, [products, category, search, sort, inStockOnly, showAll]);

  const act = (fn: () => Promise<void>) => { fn().catch(() => {}); };

  return (
    <AppShell
      fab={
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          className="absolute right-4 bottom-[88px] z-30 flex items-center gap-1.5 rounded-full bg-[var(--brand-dark)] px-3.5 py-2.5 text-[11px] font-extrabold text-white shadow-[0_10px_25px_rgba(11,75,63,0.35)] active:scale-95"
        >
          <MessageCircle size={14} className="text-[#FFC85A]" /> {typeMeta.find}
        </button>
      }
      overlay={aiOpen ? <AiAssistant onClose={() => setAiOpen(false)} /> : null}
    >
      {/* ── Top header ───────────────────────────────────────────── */}
      <div className="bg-gradient-to-b from-[var(--brand-dark)] via-[var(--brand-dark)] to-[#FAF8F4] pb-4">
        <div className="px-4 pt-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 text-white">
                <Store size={19} strokeWidth={2.3} />
              </div>
              <div>
                <div className="text-[10.5px] font-semibold text-white/70">Pickup store</div>
                <div className="text-[13.5px] font-extrabold text-white">
                  {settings?.store_name || store?.name || 'Store'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={notifPermission === 'granted' ? undefined : requestNotifPermission}
              aria-label={notifPermission === 'granted' ? 'Notifications on' : 'Enable notifications'}
              className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 text-white"
            >
              {notifPermission === 'denied'
                ? <BellOff size={19} strokeWidth={2.2} />
                : <Bell size={19} strokeWidth={2.2} />}
              {notifPermission === 'granted'
                ? <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#4ade80] ring-2 ring-[var(--brand-dark)]" />
                : <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-[#FFC85A] ring-2 ring-[var(--brand-dark)]" />}
            </button>
          </div>

          {/* Counter pickup hint */}
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/10 px-3 py-2 text-[10.5px] font-semibold text-white/90">
            <Store size={12} className="shrink-0 text-[#FFC85A]" />
            Order on your phone. Pay and collect at the counter.
          </div>

          {/* Search + filter */}
          <div className="mt-3 flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-2xl bg-white px-3.5 py-3 shadow-[0_6px_20px_rgba(7,45,37,0.12)]">
              <Search size={17} className="text-[#8AA19A]" strokeWidth={2.4} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={typeMeta.search}
                className="w-full bg-transparent text-[12.5px] font-medium text-[#173B34] outline-none placeholder:text-[#A9BAB4]"
              />
              {search && (
                <button onClick={() => setSearch('')} aria-label="Clear search">
                  <X size={15} className="text-[#8AA19A]" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-label="Filters"
              className={`flex h-[46px] w-[46px] items-center justify-center rounded-2xl shadow-[0_6px_20px_rgba(7,45,37,0.12)] transition ${showFilters ? 'bg-[#FFC85A] text-[#5A3B06]' : 'bg-white text-[var(--brand)]'}`}
            >
              <SlidersHorizontal size={19} strokeWidth={2.3} />
            </button>
          </div>

          {showFilters && (
            <div className="mt-3 rounded-2xl bg-white p-3.5 shadow-[0_6px_20px_rgba(7,45,37,0.1)]">
              <div className="mb-2 text-[11px] font-extrabold tracking-wide text-[#8AA19A] uppercase">Sort by</div>
              <div className="flex gap-2">
                {([['popular', 'Popular'], ['low', 'Price: low'], ['high', 'Price: high']] as const).map(([key, label]) => (
                  <button key={key} onClick={() => setSort(key)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${sort === key ? 'bg-[var(--brand)] text-white' : 'bg-[var(--brand-light)] text-[#5F7B72]'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-[11.5px] font-semibold text-[#3C5A52]">
                <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
                In-stock items only
              </label>
            </div>
          )}
        </div>
      </div>

      {/* ── Category pills ───────────────────────────────────────── */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-1 pt-1 sm:px-6 lg:px-8">
        {categories.map((c) => (
          <button key={c} onClick={() => { setCategory(c); setShowAll(false); }}
            className={`shrink-0 rounded-full border px-3.5 py-2 text-[11.5px] font-bold transition ${category === c ? 'border-[var(--brand)] bg-[var(--brand)] text-white shadow-md shadow-[var(--brand)]/20' : 'border-[var(--brand-light)] bg-white text-[#5F7B72]'}`}>
            {c}
          </button>
        ))}
      </div>

      {/* Counter pickup note */}
      <div className="px-4 pt-4 sm:px-6 lg:px-8">
        <div className="rounded-[22px] bg-[var(--brand-dark)] p-4 text-white sm:p-5">
          <div className="text-[9.5px] font-extrabold tracking-[0.16em] text-[#FFC85A] uppercase">Counter pickup</div>
          <h2 className="mt-1 text-[16px] leading-[21px] font-extrabold">Order from your phone.<br />Pick up at the counter.</h2>
          <p className="mt-1.5 text-[10.5px] leading-[15px] text-white/75">
            {typeMeta.note}
          </p>
          {quickCategories.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              {quickCategories.map((c) => (
                <button key={c} onClick={() => { setCategory(c); setShowAll(true); }}
                  className="flex items-center gap-0.5 text-[11px] font-bold text-[#FFE6A8]">
                  {c} <ChevronRight size={13} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Section header ───────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3 sm:px-6 lg:px-8">
        <div>
          <h2 className="text-[15px] font-extrabold text-[#123A32]">
            {search ? 'Search results' : category === 'All' ? 'All products' : category}
          </h2>
          <p className="text-[10.5px] font-medium text-[#8AA19A]">
            {settings?.tagline || typeMeta.tagline}
          </p>
        </div>
        {!search && category === 'All' && sort === 'popular' && !inStockOnly && products.length > 8 && (
          <button onClick={() => setShowAll((v) => !v)} className="text-[11px] font-extrabold text-[var(--brand)]">
            {showAll ? 'Show less' : 'See all'}
          </button>
        )}
      </div>

      {actionError && (
        <div className="mx-4 mb-3 flex items-center justify-between rounded-2xl bg-[#FDECE6] px-3.5 py-2.5 text-[11.5px] font-semibold text-[#C2542C] sm:mx-6 lg:mx-8">
          {actionError}
          <button onClick={() => setActionError(null)} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}

      {/* ── Product grid ─────────────────────────────────────────── */}
      {visible.length === 0 ? (
        <div className="mx-4 mb-6 rounded-[24px] bg-white p-8 text-center sm:mx-6 lg:mx-8">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-light)]">
            <Search size={22} className="text-[var(--brand)]" />
          </div>
          <h3 className="text-sm font-extrabold text-[#123A32]">No products found</h3>
          <p className="mt-1 text-[11.5px] text-[#8AA19A]">Try a different search or category.</p>
          <button onClick={() => { setSearch(''); setCategory('All'); setInStockOnly(false); }}
            className="mt-4 rounded-full bg-[var(--brand)] px-5 py-2 text-[11.5px] font-bold text-white">
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 px-4 pb-8 sm:grid-cols-3 sm:gap-4 sm:px-6 lg:grid-cols-4 lg:px-8">
          {visible.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              quantity={qtyFor(p.id)}
              disabled={busy}
              onAdd={() => act(() => addToCart(p.id))}
              onQty={(v) => { const row = cartRow(p.id); if (row) act(() => setQty(row.id, v)); }}
            />
          ))}
        </div>
      )}
    </AppShell>
  );
}
