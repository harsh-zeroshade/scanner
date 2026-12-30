import { useState } from 'react';
import {
  AlertTriangle, Check, CheckCircle2, ChevronRight, ClipboardList, Copy, IndianRupee,
  Package, PackageX, Sparkles, Timer, TrendingUp,
} from 'lucide-react';
import type { Order, Product } from '../../lib/types';
import { formatDate, rupee } from '../../lib/api';
import { STATUS_META } from '../../lib/status';
import { last7Days, localSummary, lowStockProducts, topProducts } from '../../lib/insights';
import { aiDailySummary } from '../../lib/ai';

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}

export default function AdminOverview({
  orders,
  products,
  storeName,
  onOpenOrders,
  onOpenProducts,
}: {
  orders: Order[];
  products: Product[];
  storeName: string;
  onOpenOrders: () => void;
  onOpenProducts: () => void;
}) {
  const todayOrders = orders.filter((o) => isToday(o.created_at) && o.status !== 'cancelled');
  const salesToday = todayOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
  const inProgress = orders.filter((o) => ['placed', 'confirmed', 'packed'].includes(o.status));
  const ready = orders.filter((o) => o.status === 'out_for_delivery');
  const collectedToday = orders.filter((o) => o.status === 'delivered' && isToday(o.created_at));
  const cancelledToday = orders.filter((o) => o.status === 'cancelled' && isToday(o.created_at));
  const outOfStock = products.filter((p) => !p.in_stock);

  const days = last7Days(orders);
  const maxRevenue = Math.max(1, ...days.map((d) => d.revenue));
  const tops = topProducts(orders, 5);
  const maxTopQty = Math.max(1, ...tops.map((t) => t.qty));
  const lowStock = lowStockProducts(products, 10);

  const [summary, setSummary] = useState('');
  const [summarySource, setSummarySource] = useState<'ai' | 'local' | null>(null);
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const generateSummary = async () => {
    setSummaryBusy(true);
    setCopied(false);
    const stats = {
      date: new Date().toLocaleDateString('en-IN'),
      storeName,
      todayOrders: todayOrders.length,
      salesToday,
      inProgress: inProgress.length,
      readyAtCounter: ready.length,
      collectedToday: collectedToday.length,
      cancelledToday: cancelledToday.length,
      topProducts: tops.map((t) => ({ name: t.name, qty: t.qty, revenue: t.revenue })),
      lowStock: lowStock.map((p) => ({ name: p.name, stock: p.stock_qty })),
      outOfStock: outOfStock.map((p) => p.name),
    };
    try {
      const text = await aiDailySummary(stats);
      if (!text) throw new Error('empty summary');
      setSummary(text);
      setSummarySource('ai');
    } catch {
      setSummary(localSummary({ orders, products, storeName }));
      setSummarySource('local');
    } finally {
      setSummaryBusy(false);
    }
  };

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked */
    }
  };

  const cards = [
    { label: "Today's orders", value: String(todayOrders.length), sub: 'New + completed today', Icon: ClipboardList, tone: 'bg-[var(--brand-light)] text-[var(--brand)]' },
    { label: "Today's sales", value: rupee(salesToday), sub: 'Excludes cancelled orders', Icon: IndianRupee, tone: 'bg-[#EAF3FF] text-[#2B62A8]' },
    { label: 'In progress', value: String(inProgress.length), sub: 'Waiting or being prepared', Icon: Timer, tone: 'bg-[#FFF3D6] text-[#8A5A0B]' },
    { label: 'Ready at counter', value: String(ready.length), sub: 'Waiting for customer pickup', Icon: CheckCircle2, tone: 'bg-[var(--brand-light)] text-[var(--brand)]' },
    { label: 'Collected today', value: String(collectedToday.length), sub: 'Receipt + greeting sent', Icon: CheckCircle2, tone: 'bg-[#F3EEFF] text-[#6B3FC0]' },
    { label: 'Products', value: String(products.length), sub: outOfStock.length > 0 ? `${outOfStock.length} out of stock` : 'All in stock', Icon: outOfStock.length > 0 ? PackageX : Package, tone: outOfStock.length > 0 ? 'bg-[#FDECE6] text-[#C2542C]' : 'bg-[var(--brand-light)] text-[var(--brand)]' },
  ];

  const recent = orders.slice(0, 6);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {cards.map(({ label, value, sub, Icon, tone }) => (
          <div key={label} className="rounded-[22px] border border-[var(--brand-light)] bg-white p-4 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
            <div className="flex items-center justify-between">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>
                <Icon size={17} />
              </span>
            </div>
            <div className="mt-3 text-[22px] leading-none font-extrabold text-[#123A32]">{value}</div>
            <div className="mt-1.5 text-[11.5px] font-bold text-[#3C5A52]">{label}</div>
            <div className="text-[10px] font-medium text-[#8AA19A]">{sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Sales chart — last 7 days */}
        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-4 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
          <div className="flex items-center gap-2">
            <TrendingUp size={15} className="text-[var(--brand)]" />
            <h2 className="text-[14px] font-extrabold text-[#123A32]">Sales — last 7 days</h2>
          </div>
          <p className="mt-0.5 text-[10px] font-medium text-[#8AA19A]">Bar height shows sales per day. Number below shows orders.</p>
          <div className="mt-3 flex h-32 items-end gap-2">
            {days.map((d) => (
              <div key={d.dateKey} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <div className="flex min-h-0 w-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-lg bg-[var(--brand)]"
                    style={{ height: `${Math.max(d.revenue > 0 ? 8 : 2, Math.round((d.revenue / maxRevenue) * 100))}%` }}
                    title={`${d.label}: ${rupee(d.revenue)} · ${d.orders} orders`}
                  />
                </div>
                <div className="text-[9px] font-bold text-[#8AA19A]">{d.label}</div>
                <div className="text-[8.5px] font-semibold text-[var(--brand)]">{d.orders}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Top products */}
        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-4 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
          <h2 className="text-[14px] font-extrabold text-[#123A32]">Top products</h2>
          <p className="mt-0.5 text-[10px] font-medium text-[#8AA19A]">By quantity sold across all orders.</p>
          {tops.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-[var(--brand-light)] px-4 py-6 text-center text-[11px] font-semibold text-[#8AA19A]">
              Top sellers appear after the first order.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {tops.map((t, i) => (
                <div key={t.name}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="min-w-0 flex-1 truncate font-bold text-[#173B34]">{i + 1}. {t.name}</span>
                    <span className="shrink-0 font-extrabold text-[var(--brand)]">{t.qty} sold · {rupee(t.revenue)}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--brand-light)]">
                    <div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${Math.max(6, Math.round((t.qty / maxTopQty) * 100))}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI daily summary */}
      <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-4 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-dark)] text-[#FFC85A]">
            <Sparkles size={17} />
          </span>
          <div className="flex-1">
            <h2 className="text-[14px] font-extrabold text-[#123A32]">Daily summary</h2>
            <p className="text-[10px] font-medium text-[#8AA19A]">A short report for the owner. AI writes it when configured, otherwise a built-in summary is used.</p>
          </div>
          <button
            onClick={generateSummary}
            disabled={summaryBusy}
            className="rounded-full bg-[var(--brand)] px-4 py-2 text-[11px] font-extrabold text-white shadow-md shadow-[var(--brand)]/20 disabled:opacity-60"
          >
            {summaryBusy ? 'Writing…' : summary ? 'Refresh summary' : 'Generate summary'}
          </button>
        </div>
        {summary && (
          <div className="mt-3 rounded-2xl bg-[var(--brand-light)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-[var(--brand)]/10 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-[var(--brand)] uppercase">
                {summarySource === 'ai' ? 'AI summary' : 'Built-in summary'}
              </span>
              <button onClick={copySummary} className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[var(--brand)] shadow-sm">
                {copied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
              </button>
            </div>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-[11px] leading-[18px] font-medium text-[#3C5A52]">{summary}</pre>
          </div>
        )}
      </div>

      {/* Low stock */}
      {(lowStock.length > 0 || outOfStock.length > 0) && (
        <div className="rounded-[22px] border border-[#F0D18A] bg-[#FFFDF5] p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="text-[#A66A0B]" />
            <h2 className="text-[14px] font-extrabold text-[#123A32]">Stock alerts</h2>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {lowStock.map((p) => (
              <span key={p.id} className={`rounded-full px-3 py-1.5 text-[10.5px] font-bold ${p.stock_qty === 0 ? 'bg-[#FDECE6] text-[#C2542C]' : 'bg-[#FFF3D6] text-[#8A5A0B]'}`}>
                {p.name} · {p.stock_qty} left
              </span>
            ))}
            {outOfStock.filter((p) => typeof p.stock_qty !== 'number').map((p) => (
              <span key={p.id} className="rounded-full bg-[#FDECE6] px-3 py-1.5 text-[10.5px] font-bold text-[#C2542C]">
                {p.name} · out of stock
              </span>
            ))}
          </div>
          <button onClick={onOpenProducts} className="mt-3 text-[10.5px] font-extrabold text-[var(--brand)]">
            Manage stock →
          </button>
        </div>
      )}

      <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-4 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-extrabold text-[#123A32]">Recent orders</h2>
          <div className="flex gap-2">
            <button onClick={onOpenProducts} className="rounded-full border border-[var(--brand-light)] px-3 py-1.5 text-[10.5px] font-bold text-[#3C5A52]">
              Products
            </button>
            <button onClick={onOpenOrders} className="flex items-center gap-1 rounded-full bg-[var(--brand)] px-3 py-1.5 text-[10.5px] font-bold text-white">
              Manage orders <ChevronRight size={12} />
            </button>
          </div>
        </div>

        {recent.length === 0 ? (
          <div className="rounded-2xl bg-[var(--brand-light)] px-4 py-8 text-center">
            <p className="text-[12px] font-bold text-[#3C5A52]">No orders yet</p>
            <p className="mt-1 text-[10.5px] text-[#8AA19A]">Orders placed from the QR storefront will show here.</p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--brand-light)]">
            {recent.map((order) => {
              const meta = STATUS_META[order.status] ?? STATUS_META.placed;
              return (
                <button
                  key={order.id}
                  onClick={onOpenOrders}
                  className="flex w-full items-center gap-3 py-2.5 text-left"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-light)] text-[11px] font-extrabold text-[var(--brand)]">
                    #{order.order_code.slice(-3)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-extrabold text-[#123A32]">
                      {order.customer_name} <span className="font-semibold text-[#8AA19A]">· {order.order_code}</span>
                    </div>
                    <div className="text-[10px] font-medium text-[#8AA19A]">
                      {formatDate(order.created_at)} · {order.order_items?.length ?? 0} items · {order.payment_method}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[12.5px] font-extrabold text-[var(--brand)]">{rupee(order.total)}</div>
                    <span className="rounded-full px-2 py-0.5 text-[9px] font-extrabold" style={{ background: meta.bg, color: meta.color }}>
                      {meta.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
