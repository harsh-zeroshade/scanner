import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Check, CheckCircle2, ChevronRight, Circle,
  Copy, MessageCircle, Package, Printer, RotateCcw, ShieldCheck, Star, Store, XCircle,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import { useShop } from '../contexts/ShopContext';
import { formatDate, num, rupee } from '../lib/api';
import { buildGreetingMessage, whatsappLink } from '../lib/messages';
import { printReceipt } from '../lib/print';
import { STATUS_META, STATUS_STEPS } from '../lib/status';

export default function OrderStatus() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { orders, settings, store, demoMode, addToCart, path, actionError, setActionError } = useShop();
  const [copied, setCopied] = useState(false);
  const [reordering, setReordering] = useState(false);

  const order = orders.find((o) => String(o.id) === String(id));

  if (!order) {
    return (
      <AppShell>
        <div className="flex flex-col items-center px-8 pt-20 text-center">
          <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-[28px] bg-[var(--brand-light)]">
            <Package size={34} className="text-[var(--brand)]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#123A32]">Order not found</h2>
          <p className="mt-2 text-[12px] text-[#8AA19A]">This order isn't in your history.</p>
          <button onClick={() => navigate(path('/orders'))}
            className="mt-6 rounded-full bg-[var(--brand)] px-6 py-3 text-[12px] font-bold text-white">
            View my orders
          </button>
        </div>
      </AppShell>
    );
  }

  const storeName = settings?.store_name || store?.name || 'Store';
  const stepIndex   = Math.max(0, STATUS_STEPS.findIndex((s) => s.key === order.status));
  const meta        = STATUS_META[order.status] ?? STATUS_META.placed;
  const isReady     = order.status === 'out_for_delivery';
  const isCollected = order.status === 'delivered';
  const isCancelled = order.status === 'cancelled';
  const greeting    = buildGreetingMessage(order.customer_name, storeName);
  const receiptLink = whatsappLink(order.phone, `${order.whatsapp_receipt || ''}\n\n${greeting}`);
  const sentOnWhatsApp = Boolean(order.whatsapp_sent_at) || (!demoMode && isCollected);

  const copyReceipt = async () => {
    try {
      await navigator.clipboard.writeText(`${order.whatsapp_receipt || ''}\n\n${greeting}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError('Could not copy. Try again.');
    }
  };

  const reorder = async () => {
    setReordering(true);
    try {
      for (const item of order.order_items ?? []) {
        await addToCart(item.product_id, item.quantity);
      }
      navigate(path('/bucket'));
    } catch { /* handled in context */ }
    finally { setReordering(false); }
  };

  const printOrderReceipt = () => {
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
      greeting,
    });
  };

  return (
    <AppShell>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="bg-[var(--brand-dark)] px-5 pt-3 pb-8 text-white">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(path('/orders'))} aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
            <ArrowLeft size={18} />
          </button>
          <div className="flex-1">
            <h1 className="text-[17px] font-extrabold">Order Status</h1>
            <p className="text-[10.5px] text-white/70">{order.order_code} · {formatDate(order.created_at)}</p>
          </div>
          <span className="rounded-full bg-white/15 px-2.5 py-1.5 text-[10px] font-extrabold">
            {meta.label}
          </span>
        </div>
      </div>

      {/* ── Hero status card ────────────────────────────────────────────── */}
      <div className="px-5 pt-5">
        <div className={`relative overflow-hidden rounded-[24px] p-5 text-white ${isCancelled ? 'bg-gradient-to-br from-[#9B4A38] to-[#C96B52]' : 'bg-gradient-to-br from-[var(--brand-dark)] to-[var(--brand)]'}`}>
          <div className="absolute -top-10 -right-10 h-36 w-36 rounded-full bg-white/10" />
          <div className="absolute -bottom-14 right-10 h-28 w-28 rounded-full bg-white/10" />
          <div className="relative flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20">
              {isCancelled ? <XCircle size={28} /> : isCollected ? <CheckCircle2 size={28} /> : <Store size={28} />}
            </div>
            <div>
              <h2 className="text-[17px] font-extrabold">{meta.hero}</h2>
              <p className="mt-0.5 text-[11.5px] text-white/80">{meta.eta}</p>
              <p className="mt-1.5 text-[10.5px] text-white/65">
                {isCancelled
                  ? 'Please ask at the counter or place a new order'
                  : isCollected
                  ? 'Collected. Receipt sent on WhatsApp.'
                  : isReady
                  ? 'Please go to the counter now.'
                  : storeName}
              </p>
            </div>
          </div>
          {!isCancelled && (
            <div className="relative mt-4 flex gap-1">
              {STATUS_STEPS.map((s, i) => (
                <div key={s.key}
                  className={`h-1.5 flex-1 rounded-full ${i <= stepIndex ? 'bg-[#FFC85A]' : 'bg-white/25'}`} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Token card — shown for all active (non-collected) orders ───── */}
      {!isCollected && !isCancelled && (
        <div className={`mx-5 mt-4 flex items-center gap-3 rounded-[20px] border p-4 ${isReady ? 'border-[#FFC85A] bg-[#FFF8E6]' : 'border-[var(--brand-light)] bg-white shadow-[0_4px_18px_rgba(16,64,53,0.04)]'}`}>
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[20px] font-extrabold ${isReady ? 'bg-[#FFC85A] text-[#5A3B06]' : 'bg-[var(--brand-light)] text-[var(--brand)]'}`}>
            #{order.order_code.slice(-3)}
          </div>
          <div className="min-w-0 flex-1">
            <div className={`text-[13px] font-extrabold ${isReady ? 'text-[#5A3B06]' : 'text-[#123A32]'}`}>
              {isReady ? 'Ready. Show this token at the counter.' : 'Your token number'}
            </div>
            <div className="mt-0.5 text-[11px] font-bold text-[#5F7B72]">{order.order_code}</div>
            <div className={`mt-0.5 text-[10px] ${isReady ? 'text-[#7A5200]' : 'text-[#8AA19A]'}`}>
              {isReady
                ? 'Pay and show this screen at the counter to collect'
                : `Hi ${order.customer_name} — we're preparing your order`}
            </div>
          </div>
        </div>
      )}

      {/* ── Pickup code — customer shows this at the counter ───────────── */}
      {!isCollected && !isCancelled && order.pickup_otp && (
        <div className="mx-5 mt-3 flex items-center gap-3 rounded-[20px] border border-dashed border-[var(--brand)]/35 bg-[var(--brand-light)] px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-extrabold tracking-wide text-[var(--brand)] uppercase">Pickup code</div>
            <div className="text-[10px] font-medium text-[#5F7B72]">Show this 4-digit code at the counter when you collect</div>
          </div>
          <div className="shrink-0 text-[20px] font-extrabold tracking-[0.28em] text-[var(--brand)]">
            {order.pickup_otp}
          </div>
        </div>
      )}

      {/* ── Progress timeline ───────────────────────────────────────────── */}
      {!isCancelled && (
        <div className="px-5 pt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[13.5px] font-extrabold text-[#123A32]">Progress</h2>
            <span className="text-[10px] font-semibold text-[#8AA19A]">This page updates by itself</span>
          </div>
          <div className="mt-3 rounded-[22px] border border-[var(--brand-light)] bg-white px-4 py-4">
            {STATUS_STEPS.map((step, i) => {
              const done   = i < stepIndex;
              const active = i === stepIndex;
              return (
                <div key={step.key} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full
                      ${done   ? 'bg-[var(--brand)] text-white'
                      : active ? 'bg-[#FFC85A] text-[#5A3B06] ring-4 ring-[#FFF3D6]'
                      :          'bg-[var(--brand-light)] text-[#B9C9C3]'}`}>
                      {done   ? <Check size={13} strokeWidth={3.5} />
                      : active ? <span className="h-2 w-2 rounded-full bg-[#5A3B06]" />
                      :          <Circle size={10} />}
                    </div>
                    {i < STATUS_STEPS.length - 1 && (
                      <div className={`my-0.5 w-[2px] flex-1 ${done ? 'bg-[var(--brand)]' : 'bg-[var(--brand-light)]'}`}
                        style={{ minHeight: 22 }} />
                    )}
                  </div>
                  <div className={`pb-4 ${i === STATUS_STEPS.length - 1 ? 'pb-0' : ''}`}>
                    <div className={`text-[12px] font-bold ${active || done ? 'text-[#123A32]' : 'text-[#A9BAB4]'}`}>
                      {step.label}
                    </div>
                    <div className="text-[10px] text-[#8AA19A]">{step.detail}</div>
                    {active && (
                      <div className="mt-1 text-[10px] font-extrabold text-[var(--brand)]">Current status</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Order summary ───────────────────────────────────────────────── */}
      <div className="px-5 pt-6">
        <h2 className="mb-3 text-[13.5px] font-extrabold text-[#123A32]">Order summary</h2>
        <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-4">
          {(order.order_items ?? []).map((item) => (
            <div key={item.id}
              className="flex items-center gap-3 border-b border-dashed border-[var(--brand-light)] py-2.5 last:border-0">
              <img src={item.image_url} alt={item.name}
                className="h-10 w-10 rounded-xl bg-[var(--brand-light)] object-cover" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-bold text-[#173B34]">{item.name}</div>
                <div className="text-[10px] text-[#8AA19A]">{item.quantity} × {rupee(item.price)}</div>
              </div>
              <span className="text-[12px] font-extrabold text-[#123A32]">
                {rupee(num(item.price) * item.quantity)}
              </span>
            </div>
          ))}
          <div className="mt-2 space-y-1 border-t border-[var(--brand-light)] pt-3">
            <div className="flex justify-between text-[11px] text-[#7C948D]">
              <span>Subtotal</span><span>{rupee(order.subtotal)}</span>
            </div>
            {num(order.discount) > 0 && (
              <div className="flex justify-between text-[11px] text-[var(--brand)]">
                <span>Discount{order.coupon_code ? ` (${order.coupon_code})` : ''}</span><span>− {rupee(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-[13px] font-extrabold text-[#123A32]">
              <span>{isCollected ? 'Total paid' : 'Total (pay at counter)'}</span><span>{rupee(order.total)}</span>
            </div>
          </div>
          {order.prescription_image && (
            <div className="mt-3">
              <div className="text-[10px] font-bold text-[#7C948D]">Prescription attached</div>
              <img src={order.prescription_image} alt="Attached prescription" className="mt-1 h-24 rounded-xl border border-[var(--brand-light)] object-cover" />
            </div>
          )}
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-[var(--brand-light)] px-3 py-2.5 text-[10.5px] leading-relaxed font-medium text-[#3C5A52]">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[var(--brand)]" />
            {order.payment_method} · {storeName} counter · self pickup
          </div>
          {(Number(order.points_earned) > 0 || Number(order.points_used) > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-bold text-[#7A5200]">
              <span className="flex items-center gap-1"><Star size={12} className="text-[#D99A1B]" />
                {Number(order.points_earned) > 0 ? `Earned ${order.points_earned} loyalty points` : 'Loyalty order'}
              </span>
              {Number(order.points_used) > 0 && (
                <span>Redeemed {order.points_used} points</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Receipt + greeting — only shown after order is collected ────── */}
      {isCollected && (
        <div className="px-5 pt-6">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-[13.5px] font-extrabold text-[#123A32]">Digital receipt</h2>
            <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${sentOnWhatsApp ? 'bg-[var(--brand-light)] text-[var(--brand)]' : 'bg-[#FFF3D6] text-[#8A5A0B]'}`}>
              {sentOnWhatsApp ? 'ON WHATSAPP' : 'READY'}
            </span>
          </div>
          <div className="overflow-hidden rounded-[22px] border border-[var(--brand-light)] bg-white">
            <div className="flex items-center gap-2 border-b border-[var(--brand-light)] bg-[var(--brand-light)] px-4 py-2.5">
              <MessageCircle size={15} className="text-[#25A85A]" />
              <span className="text-[11px] font-extrabold text-[#173B34]">Receipt preview</span>
              <div className="ml-auto flex items-center gap-1.5">
                <button onClick={printOrderReceipt}
                  className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[var(--brand)] shadow-sm">
                  <Printer size={11} /> Print
                </button>
                <button onClick={copyReceipt}
                  className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[var(--brand)] shadow-sm">
                  {copied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                </button>
              </div>
            </div>
            <pre className="no-scrollbar max-h-[170px] overflow-auto whitespace-pre-wrap px-4 py-3 font-sans text-[10.5px] leading-[17px] text-[#4A6A60]">
              {order.whatsapp_receipt}
            </pre>
            <div className="border-t border-dashed border-[var(--brand-light)] bg-[#FFFBEF] px-4 py-3">
              <div className="text-[10.5px] font-extrabold text-[#8A5A0B]">Greeting message</div>
              <pre className="mt-1 whitespace-pre-wrap font-sans text-[10.5px] leading-[17px] text-[#6B5A33]">
                {greeting}
              </pre>
            </div>
            <div className="px-4 pb-4 pt-3">
              <a
                href={receiptLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25A85A] py-3 text-[12.5px] font-extrabold text-white shadow-lg shadow-[#25A85A]/20 transition active:scale-[0.98]"
              >
                <MessageCircle size={16} /> Open receipt &amp; greeting in WhatsApp <ChevronRight size={15} />
              </a>
              <p className="mt-2 text-center text-[10px] text-[#8AA19A]">
                {demoMode
                  ? 'Demo mode: opens WhatsApp on this phone with the receipt and greeting ready to send.'
                  : `Sent to ${order.phone} when the counter marks your order collected.`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Waiting hint — receipt not ready yet */}
      {!isCollected && !isCancelled && (
        <div className="mx-5 mt-5 flex items-center gap-2 rounded-[18px] border border-[var(--brand-light)] bg-white px-4 py-3">
          <MessageCircle size={15} className="shrink-0 text-[#25A85A]" />
          <div>
            <div className="text-[11.5px] font-bold text-[#173B34]">Receipt &amp; greeting via WhatsApp</div>
            <div className="text-[10px] text-[#8AA19A]">
              Sent to {order.phone || 'your number'} when your order is collected at the counter
            </div>
          </div>
        </div>
      )}

      {actionError && (
        <div className="mx-5 mt-4 rounded-2xl bg-[#FDECE6] px-3.5 py-2.5 text-[11.5px] font-semibold text-[#C2542C]">
          {actionError}
        </div>
      )}

      {/* ── Bottom actions ──────────────────────────────────────────────── */}
      <div className="flex gap-2.5 px-5 pt-5 pb-8">
        {!isCancelled && (
          <button onClick={reorder} disabled={reordering}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[var(--brand)] py-3 text-[12px] font-extrabold text-[var(--brand)] disabled:opacity-50">
            <RotateCcw size={14} /> {reordering ? 'Adding…' : 'Order again'}
          </button>
        )}
        <button onClick={() => navigate(path('/'))}
          className="flex flex-1 items-center justify-center gap-1 rounded-2xl bg-[var(--brand)] py-3 text-[12px] font-extrabold text-white shadow-lg shadow-[var(--brand)]/20">
          Back to catalog <ChevronRight size={14} />
        </button>
      </div>
    </AppShell>
  );
}
