import { useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, ClipboardList, MessageCircle,
  Phone, Printer, Search, XCircle,
} from 'lucide-react';
import type { Order, OrderStatus } from '../../lib/types';
import { formatDate, rupee } from '../../lib/api';
import { buildGreetingMessage, whatsappLink } from '../../lib/messages';
import { printReceipt } from '../../lib/print';
import { markWhatsappSent, updateOrderStatus } from '../../lib/admin';
import type { AdminNotify } from '../../lib/admin';
import { STATUS_META } from '../../lib/status';

type Filter = 'all' | OrderStatus;

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'placed', label: 'New' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packed', label: 'Preparing' },
  { key: 'out_for_delivery', label: 'Ready at counter' },
  { key: 'delivered', label: 'Collected' },
  { key: 'cancelled', label: 'Cancelled' },
];

const NEXT_STEP: Partial<Record<string, { status: OrderStatus; label: string }>> = {
  placed: { status: 'confirmed', label: 'Confirm order' },
  confirmed: { status: 'packed', label: 'Start preparing' },
  packed: { status: 'out_for_delivery', label: 'Mark ready at counter' },
  out_for_delivery: { status: 'delivered', label: 'Mark collected' },
};

type Notice = { type: 'ok' | 'warn' | 'err'; text: string };

export default function AdminOrders({
  orders,
  demo,
  storeName,
  onOrderUpdated,
  onReload,
}: {
  orders: Order[];
  demo: boolean;
  storeName: string;
  onOrderUpdated: (order: Order) => void;
  onReload: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<number, string>>({});
  const [otpErrors, setOtpErrors] = useState<Record<number, string>>({});
  const [rxOpen, setRxOpen] = useState<Order | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const o of orders) map[o.status] = (map[o.status] || 0) + 1;
    return map;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== 'all' && o.status !== filter) return false;
      if (!q) return true;
      return (
        o.order_code.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.phone.includes(q)
      );
    });
  }, [orders, filter, search]);

  const changeStatus = async (order: Order, status: OrderStatus, otp?: string) => {
    setUpdatingId(order.id);
    setNotice(null);
    try {
      const res = await updateOrderStatus(demo, order, status, otp);
      onOrderUpdated(res.order);
      setOpenId(order.id);
      if (status === 'delivered') {
        setOtpInputs((prev) => ({ ...prev, [order.id]: '' }));
        setOtpErrors((prev) => ({ ...prev, [order.id]: '' }));
      }
      if (status === 'delivered') {
        const n: AdminNotify | undefined = res.notify;
        if (!demo && n?.sent) {
          setNotice({ type: 'ok', text: `Order ${order.order_code} collected. Receipt and greeting sent on WhatsApp to ${order.phone}.` });
        } else if (!demo && n?.attempted && !n?.sent) {
          setNotice({ type: 'warn', text: `Order collected, but automatic WhatsApp failed${n.error ? ` (${n.error})` : ''}. Use the Send on WhatsApp buttons below.` });
        } else {
          setNotice({ type: 'ok', text: `Order ${order.order_code} collected. Send the receipt and greeting on WhatsApp below.` });
        }
      } else if (status === 'cancelled') {
        setNotice({ type: 'ok', text: `Order ${order.order_code} cancelled.` });
      } else {
        setNotice({ type: 'ok', text: `Order ${order.order_code} updated.` });
      }
    } catch (err) {
      setNotice({ type: 'err', text: (err as Error).message || 'Could not update order' });
    } finally {
      setUpdatingId(null);
    }
  };

  const collectWithOtp = (order: Order) => {
    const entered = (otpInputs[order.id] || '').trim();
    if (!/^\d{4}$/.test(entered)) {
      setOtpErrors((prev) => ({ ...prev, [order.id]: 'Enter the 4-digit pickup code from the customer.' }));
      return;
    }
    if (order.pickup_otp && entered !== order.pickup_otp) {
      setOtpErrors((prev) => ({ ...prev, [order.id]: 'Wrong code. Ask the customer for the pickup code on their order page.' }));
      return;
    }
    setOtpErrors((prev) => ({ ...prev, [order.id]: '' }));
    changeStatus(order, 'delivered', entered).catch(() => {});
  };

  const handlePrint = (order: Order) => {
    printReceipt({
      storeName,
      orderCode: order.order_code,
      customerName: order.customer_name,
      phone: order.phone,
      createdAt: order.created_at,
      items: (order.order_items ?? []).map((i) => ({ name: i.name, unit: i.unit, price: Number(i.price), quantity: i.quantity })),
      subtotal: Number(order.subtotal),
      discount: Number(order.discount),
      total: Number(order.total),
      paymentMethod: order.payment_method,
      couponCode: order.coupon_code,
      pickupOtp: order.pickup_otp,
      greeting: buildGreetingMessage(order.customer_name, storeName),
    });
  };

  const handleManualSend = async (order: Order) => {
    if (!demo) return;
    try {
      await markWhatsappSent(true, order.id);
      onReload();
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className={`flex items-start justify-between gap-3 rounded-2xl px-4 py-3 text-[11.5px] font-bold ${notice.type === 'ok' ? 'bg-[var(--brand-light)] text-[var(--brand)]' : notice.type === 'warn' ? 'bg-[#FFF3D6] text-[#8A5A0B]' : 'bg-[#FDECE6] text-[#C2542C]'}`}>
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} className="shrink-0 underline">Dismiss</button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${filter === key ? 'bg-[var(--brand)] text-white' : 'border border-[var(--brand-light)] bg-white text-[#5F7B72]'}`}
            >
              {label}{counts[key] ? ` (${counts[key]})` : ''}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--brand-light)] bg-white px-3 py-2 sm:w-64">
          <Search size={15} className="text-[#8AA19A]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, name, phone"
            className="w-full bg-transparent text-[12px] font-semibold text-[#173B34] outline-none placeholder:font-medium placeholder:text-[#A9BAB4]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-light)] text-[var(--brand)]">
            <ClipboardList size={22} />
          </div>
          <p className="text-[13px] font-extrabold text-[#123A32]">No orders here</p>
          <p className="mt-1 text-[11px] text-[#8AA19A]">Orders placed from the QR storefront appear here automatically.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const meta = STATUS_META[order.status] ?? STATUS_META.placed;
            const expanded = openId === order.id;
            const next = NEXT_STEP[order.status];
            const active = !['delivered', 'cancelled'].includes(order.status);
            const greeting = buildGreetingMessage(order.customer_name, storeName);
            const receiptLink = whatsappLink(order.phone, order.whatsapp_receipt || '');
            const greetingLink = whatsappLink(order.phone, greeting);
            const busy = updatingId === order.id;

            return (
              <div key={order.id} className="rounded-[22px] border border-[var(--brand-light)] bg-white shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
                <button
                  onClick={() => setOpenId(expanded ? null : order.id)}
                  className="flex w-full items-center gap-3 p-4 text-left"
                >
                  <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-[var(--brand-light)] text-[var(--brand)]">
                    <span className="text-[9px] font-bold uppercase">Token</span>
                    <span className="text-[14px] leading-none font-extrabold">#{order.order_code.slice(-3)}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-extrabold text-[#123A32]">{order.customer_name}</span>
                      <span className="rounded-full px-2 py-0.5 text-[9.5px] font-extrabold" style={{ background: meta.bg, color: meta.color }}>
                        {meta.label}
                      </span>
                      {order.whatsapp_sent_at && (
                        <span className="rounded-full bg-[var(--brand-light)] px-2 py-0.5 text-[9.5px] font-extrabold text-[var(--brand)]">WHATSAPP SENT</span>
                      )}
                      {order.risk_flag && (
                        <span className="rounded-full bg-[#FDECE6] px-2 py-0.5 text-[9.5px] font-extrabold text-[#C2542C]">CHECK ORDER</span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10.5px] font-semibold text-[#7C948D]">
                      {order.order_code} · {formatDate(order.created_at)} · {order.order_items?.length ?? 0} items
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold text-[#8AA19A]">
                      <Phone size={10} /> {order.phone} · {order.payment_method}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[15px] font-extrabold text-[var(--brand)]">{rupee(order.total)}</span>
                    {expanded ? <ChevronUp size={16} className="text-[#8AA19A]" /> : <ChevronDown size={16} className="text-[#8AA19A]" />}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-dashed border-[var(--brand-light)] px-4 pb-4 pt-3">
                    {order.risk_flag && (
                      <div className="mb-2 flex items-start gap-2 rounded-xl bg-[#FFF3D6] px-3 py-2 text-[10.5px] font-bold text-[#8A5A0B]">
                        <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Smart check: {order.risk_flag}. Please verify before handover.
                      </div>
                    )}
                    {order.pickup_otp && order.status !== 'delivered' && (
                      <div className="mb-2 text-[10.5px] font-semibold text-[#7C948D]">
                        Pickup code to verify: <b className="tracking-[0.25em] text-[var(--brand)]">{order.pickup_otp}</b>
                      </div>
                    )}
                    {order.prescription_image && (
                      <div className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--brand-light)] bg-[#FAFCFB] p-2">
                        <img src={order.prescription_image} alt="Prescription" className="h-16 w-16 shrink-0 rounded-lg border border-[var(--brand-light)] object-cover" />
                        <div className="flex-1 text-[10.5px] font-semibold text-[#5F7B72]">Prescription photo attached by the customer</div>
                        <button type="button" onClick={() => setRxOpen(order)} className="shrink-0 rounded-full border border-[var(--brand-light)] bg-white px-3 py-1.5 text-[10px] font-bold text-[var(--brand)]">
                          View
                        </button>
                      </div>
                    )}
                    <div className="space-y-1.5">
                      {(order.order_items ?? []).map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                          <span className="min-w-0 flex-1 truncate font-semibold text-[#173B34]">
                            {item.quantity} × {item.name}
                            <span className="font-medium text-[#8AA19A]"> ({item.unit})</span>
                          </span>
                          <span className="font-bold text-[#123A32]">{rupee(Number(item.price) * item.quantity)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 space-y-1 border-t border-dashed border-[var(--brand-light)] pt-2.5 text-[11px]">
                      <div className="flex justify-between text-[#7C948D]"><span>Subtotal</span><span>{rupee(order.subtotal)}</span></div>
                      {Number(order.discount) > 0 && (
                        <div className="flex justify-between text-[var(--brand)]">
                          <span>Discount{order.coupon_code ? ` (${order.coupon_code})` : ''}</span><span>− {rupee(order.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[12.5px] font-extrabold text-[#123A32]"><span>Total</span><span>{rupee(order.total)}</span></div>
                    </div>

                    {order.note && (
                      <div className="mt-3 rounded-xl bg-[#FFF8E6] px-3 py-2 text-[10.5px] font-semibold text-[#7A5200]">
                        Note: {order.note}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {next && next.status !== 'delivered' && (
                        <button
                          onClick={() => changeStatus(order, next.status)}
                          disabled={busy}
                          className="flex items-center gap-1.5 rounded-full bg-[#3C5A52] px-4 py-2.5 text-[11.5px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60"
                        >
                          {busy ? 'Updating…' : next.label}
                        </button>
                      )}
                      {next && next.status === 'delivered' && order.pickup_otp && (
                        <div className="flex w-full flex-wrap items-center gap-2">
                          <input
                            value={otpInputs[order.id] || ''}
                            onChange={(e) => {
                              const value = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setOtpInputs((prev) => ({ ...prev, [order.id]: value }));
                              setOtpErrors((prev) => ({ ...prev, [order.id]: '' }));
                            }}
                            inputMode="numeric"
                            placeholder="Pickup code"
                            aria-label="Customer pickup code"
                            className="w-36 rounded-full border border-[var(--brand-light)] bg-[#FAFCFB] px-3 py-2.5 text-center text-[12px] font-extrabold tracking-[0.3em] text-[#173B34] outline-none focus:border-[var(--brand)]"
                          />
                          <button
                            onClick={() => collectWithOtp(order)}
                            disabled={busy}
                            className="flex items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2.5 text-[11.5px] font-extrabold text-white shadow-lg shadow-[var(--brand)]/20 transition active:scale-[0.98] disabled:opacity-60"
                          >
                            <CheckCircle2 size={14} /> {busy ? 'Updating…' : 'Verify & mark collected'}
                          </button>
                          {otpErrors[order.id] && (
                            <p className="w-full text-[10.5px] font-bold text-[#C2542C]">{otpErrors[order.id]}</p>
                          )}
                        </div>
                      )}
                      {next && next.status === 'delivered' && !order.pickup_otp && (
                        <button
                          onClick={() => changeStatus(order, 'delivered')}
                          disabled={busy}
                          className="flex items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2.5 text-[11.5px] font-extrabold text-white shadow-lg shadow-[var(--brand)]/20 transition active:scale-[0.98] disabled:opacity-60"
                        >
                          <CheckCircle2 size={14} /> {busy ? 'Updating…' : next.label}
                        </button>
                      )}
                      {active && (
                        <button
                          onClick={() => changeStatus(order, 'cancelled')}
                          disabled={busy}
                          className="flex items-center gap-1.5 rounded-full border border-[#F1C9BC] px-4 py-2.5 text-[11.5px] font-extrabold text-[#C2542C] disabled:opacity-60"
                        >
                          <XCircle size={14} /> Cancel order
                        </button>
                      )}
                      {order.status === 'cancelled' && (
                        <button
                          onClick={() => changeStatus(order, 'placed')}
                          disabled={busy}
                          className="rounded-full border border-[var(--brand-light)] px-4 py-2.5 text-[11.5px] font-extrabold text-[#3C5A52] disabled:opacity-60"
                        >
                          Reopen order
                        </button>
                      )}
                    </div>

                    {order.status === 'delivered' && (
                      <div className="mt-3 rounded-2xl border border-[var(--brand-light)] bg-[var(--brand-light)] p-3">
                        <div className="flex items-center gap-2 text-[12px] font-extrabold text-[var(--brand)]">
                          <MessageCircle size={14} /> WhatsApp receipt &amp; greeting
                        </div>
                        <p className="mt-1 text-[10.5px] font-medium text-[#5F7B72]">
                          {demo
                            ? 'Demo mode: open WhatsApp with the message ready to send to the customer.'
                            : 'Use these buttons if the automatic message did not arrive.'}
                        </p>
                        <pre className="no-scrollbar mt-2 max-h-[120px] overflow-auto whitespace-pre-wrap rounded-xl bg-white px-3 py-2 font-sans text-[10px] leading-[16px] text-[#4A6A60]">
                          {order.whatsapp_receipt}
                        </pre>
                        <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-[#FFFBEF] px-3 py-2 font-sans text-[10px] leading-[16px] text-[#6B5A33]">
                          {greeting}
                        </pre>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <a
                            href={receiptLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleManualSend(order)}
                            className="flex items-center gap-1.5 rounded-full bg-[#25A85A] px-4 py-2.5 text-[11.5px] font-extrabold text-white shadow-md shadow-[#25A85A]/20"
                          >
                            <MessageCircle size={14} /> Send receipt on WhatsApp
                          </a>
                          <a
                            href={greetingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleManualSend(order)}
                            className="flex items-center gap-1.5 rounded-full border border-[#25A85A] bg-white px-4 py-2.5 text-[11.5px] font-extrabold text-[#1C8B49]"
                          >
                            <MessageCircle size={14} /> Send greeting on WhatsApp
                          </a>
                          <button
                            type="button"
                            onClick={() => handlePrint(order)}
                            className="flex items-center gap-1.5 rounded-full border border-[var(--brand-light)] bg-white px-4 py-2.5 text-[11.5px] font-extrabold text-[#3C5A52]"
                          >
                            <Printer size={14} /> Print receipt
                          </button>
                        </div>
                      </div>
                    )}

                    {order.status === 'delivered' && !demo && (
                      <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-[#8AA19A]">
                        <AlertTriangle size={11} /> Automatic WhatsApp needs SENT_API_KEY in Vercel. Without it, use the buttons above.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {rxOpen && rxOpen.prescription_image && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--brand-dark)]/70 p-4" onClick={() => setRxOpen(null)}>
          <div className="max-h-full w-full max-w-lg overflow-auto rounded-[22px] bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-[12px] font-extrabold text-[#123A32]">Prescription · {rxOpen.customer_name} ({rxOpen.order_code})</div>
              <button type="button" onClick={() => setRxOpen(null)} className="rounded-full bg-[var(--brand-light)] px-3 py-1.5 text-[10.5px] font-bold text-[#5F7B72]">
                Close
              </button>
            </div>
            <img src={rxOpen.prescription_image} alt="Prescription" className="w-full rounded-xl border border-[var(--brand-light)]" />
          </div>
        </div>
      )}
    </div>
  );
}
