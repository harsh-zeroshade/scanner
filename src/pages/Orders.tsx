import { useNavigate } from 'react-router-dom';
import { ChevronRight, ClipboardList, PackageCheck, Star } from 'lucide-react';
import AppShell from '../components/AppShell';
import { useShop } from '../contexts/ShopContext';
import { formatDate, rupee } from '../lib/api';
import { pointsBalance } from '../lib/messages';
import { STATUS_META } from '../lib/status';

export default function Orders() {
  const { orders, path } = useShop();
  const navigate = useNavigate();
  const balance = pointsBalance(orders);

  return (
    <AppShell>
      <div className="bg-[var(--brand-dark)] px-5 pt-3 pb-7 text-white">
        <h1 className="text-[19px] font-extrabold">My Orders</h1>
        <p className="mt-1 text-[11px] text-white/70">Your counter pickup orders and receipts.</p>
      </div>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center px-8 pt-16 text-center">
          <div className="mb-5 flex h-24 w-24 items-center justify-center rounded-[32px] bg-[var(--brand-light)]"><ClipboardList size={38} className="text-[var(--brand)]" strokeWidth={1.7} /></div>
          <h2 className="text-lg font-extrabold text-[#123A32]">No orders yet</h2>
          <p className="mt-2 text-[12px] leading-relaxed text-[#8AA19A]">Your in-store orders and receipts will appear here.</p>
          <button onClick={() => navigate(path('/'))} className="mt-6 rounded-full bg-[var(--brand)] px-7 py-3 text-[12.5px] font-bold text-white shadow-lg shadow-[var(--brand)]/20">Start shopping</button>
        </div>
      ) : (
        <>
        <div className="mx-5 mt-5 rounded-[22px] border border-[#F0D18A] bg-gradient-to-r from-[#FFF8E6] to-[#FFFDF5] p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFC85A] text-[#5A3B06]">
              <Star size={18} fill="#5A3B06" strokeWidth={0} />
            </span>
            <div className="flex-1">
              <div className="text-[10px] font-extrabold tracking-wide text-[#8A5A0B] uppercase">Loyalty points</div>
              <div className="text-[20px] leading-tight font-extrabold text-[#5A3B06]">{balance} pts</div>
            </div>
            <div className="max-w-[150px] text-right text-[9.5px] leading-[13px] font-semibold text-[#8A5A0B]">
              Earn 1 point per ₹10. Use 100 points for ₹10 off in the bucket.
            </div>
          </div>
        </div>
        <div className="space-y-3 px-5 pt-4 pb-8">
          {orders.map((order) => {
            const meta = STATUS_META[order.status] ?? STATUS_META.placed;
            const items = order.order_items?.length ?? 0;
            return (
              <button key={order.id} onClick={() => navigate(path(`/order/${order.id}`))} className="w-full rounded-[22px] border border-[var(--brand-light)] bg-white p-4 text-left shadow-[0_4px_18px_rgba(16,64,53,0.04)] transition active:scale-[0.99]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-light)] text-[var(--brand)]"><PackageCheck size={19} /></span>
                    <div>
                      <div className="text-[13px] font-extrabold text-[#123A32]">{order.order_code}</div>
                      <div className="text-[10px] font-medium text-[#8AA19A]">{formatDate(order.created_at)} · {items} {items === 1 ? 'item' : 'items'}</div>
                    </div>
                  </div>
                  <ChevronRight size={17} className="text-[#B9C9C3]" />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-dashed border-[var(--brand-light)] pt-3">
                  <span className="rounded-full px-2.5 py-1 text-[10px] font-extrabold" style={{ background: meta.bg, color: meta.color }}>{meta.label}</span>
                  <span className="text-[14px] font-extrabold text-[var(--brand)]">{rupee(order.total)}</span>
                </div>
              </button>
            );
          })}
        </div>
        </>
      )}
    </AppShell>
  );
}
