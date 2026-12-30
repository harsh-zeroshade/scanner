import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Check, ChevronRight, CreditCard, FileImage, IndianRupee, Loader2,
  MessageCircle, Plus, ShieldCheck, Sparkles, Star, Tag, Trash2, Wallet, X,
} from 'lucide-react';
import AppShell from '../components/AppShell';
import QtyStepper from '../components/QtyStepper';
import { useShop } from '../contexts/ShopContext';
import { storeTypeKey, STORE_TYPE_META } from '../lib/storeType';
import { num, rupee } from '../lib/api';
import { aiReadPrescription } from '../lib/ai';
import { fileToCompressedImage } from '../lib/image';
import * as localDb from '../lib/localDb';
import { pointsBalance, pointsFor, round2 } from '../lib/messages';
import type { CheckoutDetails } from '../lib/types';
import { COUPONS, useCoupon } from '../lib/useCoupon';

const PAYMENTS = [
  { id: 'Cash', label: 'Cash',  sub: 'Pay at the counter',   icon: Wallet      },
  { id: 'UPI',  label: 'UPI',   sub: 'GPay, PhonePe, Paytm', icon: IndianRupee },
  { id: 'Card', label: 'Card',  sub: 'Credit or debit card',  icon: CreditCard  },
];

export default function Bucket() {
  const { cart, orders, products, settings, store, busy, setQty, removeFromCart, clearCart, placeOrder, addToCart, path, actionError, setActionError } = useShop();
  const typeMeta = STORE_TYPE_META[storeTypeKey(store?.business_type)];
  const navigate = useNavigate();
  const coupon = useCoupon();

  const [details, setDetails] = useState<CheckoutDetails>(() => {
    const profile = localDb.loadProfile();
    return {
      customer_name: profile?.name || '',
      phone: profile?.phone || '',
      payment_method: 'Cash',
      note: '',
    };
  });
  const [errors, setErrors]   = useState<Record<string, string>>({});
  const [placing, setPlacing] = useState(false);
  const [usePoints, setUsePoints] = useState(false);
  const [prescription, setPrescription] = useState('');
  const [rxReading, setRxReading] = useState(false);
  const [rxReply, setRxReply] = useState('');
  const [rxSuggested, setRxSuggested] = useState<number[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const subtotal       = round2(cart.reduce((s, i) => s + num(i.products.price) * i.quantity, 0));
  const settingDiscount = round2(subtotal * num(settings?.discount_percent) / 100);
  const couponSaving   = coupon.applied ? round2(coupon.saving(subtotal)) : 0;
  const pointsAvailable = pointsBalance(orders);
  const pointBlocks    = Math.floor(pointsAvailable / 100);
  const pointsSaving   = usePoints && pointBlocks > 0 ? Math.min(subtotal, pointBlocks * 10) : 0;
  const pointsUsed     = Math.round(pointsSaving * 10);
  const totalDiscount  = Math.min(subtotal, round2(settingDiscount + couponSaving + pointsSaving));
  const total          = Math.max(0, round2(subtotal - totalDiscount));
  const count          = cart.reduce((s, i) => s + i.quantity, 0);

  const couponOptions = Object.values(COUPONS).map((c) => {
    const saving = c.discountType === 'percent' ? round2((subtotal * c.value) / 100) : Math.min(c.value, subtotal);
    return {
      code: c.code,
      label: c.label,
      eligible: subtotal >= c.minOrder,
      saving,
      shortfall: Math.max(0, c.minOrder - subtotal),
    };
  });
  const bestCouponCode = [...couponOptions].filter((c) => c.eligible).sort((a, b) => b.saving - a.saving)[0]?.code;

  const act    = (fn: () => Promise<void>) => { fn().catch(() => {}); };
  const update = (key: keyof CheckoutDetails, value: string) => {
    setDetails((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: '' }));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!details.customer_name.trim())
      e.customer_name = 'Name is required for your token';
    if (!details.phone.trim())
      e.phone = 'WhatsApp number is required to receive your receipt';
    else if (!/^\d{10,13}$/.test(details.phone.replace(/\D/g, '')))
      e.phone = 'Enter a valid 10-digit WhatsApp number';
    if (!details.payment_method)
      e.payment_method = 'Choose a payment method';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handlePlaceOrder = async () => {
    if (!validate()) return;
    setPlacing(true);
    try {
      const order = await placeOrder({
        ...details,
        customer_name: details.customer_name.trim(),
        phone: details.phone.trim(),
        coupon_code: coupon.applied?.code,
        prescription_image: prescription || undefined,
        points_to_use: pointsUsed,
      });
      navigate(path(`/order/${order.id}`));
    } catch { /* actionError shown by context */ }
    finally { setPlacing(false); }
  };

  const handlePrescriptionFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setActionError(null);
    try {
      const dataUrl = await fileToCompressedImage(file);
      setPrescription(dataUrl);
      setRxReply('');
      setRxSuggested([]);
    } catch (err) {
      setActionError((err as Error).message || 'Could not read the image');
    }
  };

  const readPrescription = async () => {
    if (!prescription) return;
    setRxReading(true);
    setRxReply('');
    setRxSuggested([]);
    try {
      const res = await aiReadPrescription(prescription, products);
      setRxReply(res.reply || `Could not read the prescription clearly. The ${typeMeta.staff} will check it at the counter.`);
      setRxSuggested((res.productIds || []).filter((id) => products.some((p) => p.id === id)));
    } catch {
      setRxReply(`Reading is not available right now. The ${typeMeta.staff} will check your prescription photo at the counter.`);
    } finally {
      setRxReading(false);
    }
  };

  const addSuggested = async (id: number) => {
    try { await addToCart(id); } catch { /* error shown by context */ }
  };

  return (
    <AppShell>
      {/* ── Header ───────────────────────────────────────────────── */}
      <div className="bg-[var(--brand-dark)] px-5 pt-3 pb-6 text-white">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(path('/'))} aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
            <ArrowLeft size={18} />
          </button>
          <div className="flex-1">
            <h1 className="text-[17px] font-extrabold">Your Order</h1>
            <p className="text-[10.5px] text-white/70">
              {count} {count === 1 ? 'item' : 'items'} · collect at counter
            </p>
          </div>
          {cart.length > 0 && (
            <button onClick={() => act(clearCart)} disabled={busy}
              className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-2 text-[10.5px] font-bold disabled:opacity-50">
              <Trash2 size={13} /> Clear
            </button>
          )}
        </div>
      </div>

      {/* ── Empty state ──────────────────────────────────────────── */}
      {cart.length === 0 ? (
        <div className="flex flex-col items-center px-8 pt-16 text-center">
          <div className="mb-5 flex h-24 w-24 items-center justify-center rounded-[32px] bg-[var(--brand-light)]">
            <Plus size={40} className="text-[var(--brand)]" strokeWidth={1.8} />
          </div>
          <h2 className="text-lg font-extrabold text-[#123A32]">Your order is empty</h2>
          <p className="mt-2 text-[12px] leading-relaxed text-[#8AA19A]">
            Browse the catalog and add items to place a counter order.
          </p>
          <button onClick={() => navigate(path('/'))}
            className="mt-6 rounded-full bg-[var(--brand)] px-7 py-3 text-[12.5px] font-bold text-white shadow-lg shadow-[var(--brand)]/20">
            Browse catalog
          </button>
        </div>
      ) : (
        <>
          {/* ── Items ──────────────────────────────────────────────── */}
          <div className="px-5 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[13.5px] font-extrabold text-[#123A32]">Items ({count})</h2>
              <span className="flex items-center gap-1 text-[10.5px] font-bold text-[var(--brand)]">
                <ShieldCheck size={13} /> 100% genuine
              </span>
            </div>
            <div className="space-y-2.5">
              {cart.map((item) => (
                <div key={item.id}
                  className="flex gap-3 rounded-[20px] border border-[var(--brand-light)] bg-white p-2.5 shadow-[0_4px_18px_rgba(16,64,53,0.04)]">
                  <img src={item.products.image_url} alt={item.products.name}
                    className="h-[74px] w-[74px] shrink-0 rounded-[14px] bg-[var(--brand-light)] object-cover" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-2 text-[12px] leading-[16px] font-bold text-[#173B34]">
                        {item.products.name}
                      </h3>
                      <button onClick={() => act(() => removeFromCart(item.id))} disabled={busy}
                        aria-label="Remove item" className="text-[#B9C9C3] hover:text-[#E2683C]">
                        <X size={16} />
                      </button>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#8AA19A]">{item.products.unit}</p>
                    <div className="mt-auto flex items-end justify-between pt-1.5">
                      <span className="text-[14px] font-extrabold text-[#123A32]">
                        {rupee(num(item.products.price) * item.quantity)}
                      </span>
                      <QtyStepper compact value={item.quantity}
                        onChange={(v) => act(() => setQty(item.id, v))} disabled={busy} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Coupon / discount section ───────────────────────────── */}
          <div className="px-5 pt-6">
            <div className="flex items-center gap-2 mb-3">
              <Tag size={15} className="text-[var(--brand)]" />
              <h2 className="text-[13.5px] font-extrabold text-[#123A32]">Coupons &amp; offers</h2>
            </div>

            {coupon.error && (
              <p className="mb-2 rounded-xl bg-[#FDECE6] px-3 py-2 text-[10.5px] font-bold text-[#C2542C]">{coupon.error}</p>
            )}

            <div className="space-y-2">
              {couponOptions.map((c) => {
                const isApplied = coupon.applied?.code === c.code;
                const isBest = c.eligible && bestCouponCode === c.code && !isApplied;
                return (
                  <div
                    key={c.code}
                    className={`rounded-[18px] border bg-white p-3 transition ${isApplied ? 'border-[var(--brand)] shadow-[0_4px_16px_color-mix(in_srgb,var(--brand)_10%,transparent)]' : 'border-[var(--brand-light)]'}`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${isApplied ? 'bg-[var(--brand)] text-white' : 'bg-[var(--brand-light)] text-[var(--brand)]'}`}>
                        <Tag size={15} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[12px] font-extrabold tracking-wide text-[#173B34]">{c.code}</span>
                          {isBest && (
                            <span className="rounded bg-[#FFF1CC] px-1.5 py-0.5 text-[8.5px] font-extrabold tracking-wide text-[#8A5A0B] uppercase">
                              Best for this order
                            </span>
                          )}
                          {isApplied && (
                            <span className="flex items-center gap-0.5 rounded bg-[var(--brand-light)] px-1.5 py-0.5 text-[8.5px] font-extrabold tracking-wide text-[var(--brand)] uppercase">
                              <Check size={9} strokeWidth={3.5} /> Applied
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-[#3C5A52]">{c.label}</div>
                        <div className="mt-0.5 text-[10px] font-medium text-[#8AA19A]">
                          {c.eligible
                            ? <>You save {rupee(c.saving)} on this order</>
                            : <>Add {rupee(c.shortfall)} more to use this coupon</>}
                        </div>
                      </div>
                      {isApplied ? (
                        <button
                          type="button"
                          onClick={coupon.remove}
                          className="shrink-0 rounded-full border border-[#F1C9BC] px-3 py-1.5 text-[10.5px] font-extrabold text-[#C2542C]"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!c.eligible || busy}
                          onClick={() => coupon.apply(subtotal, c.code)}
                          className="shrink-0 rounded-full bg-[var(--brand)] px-3.5 py-1.5 text-[10.5px] font-extrabold text-white disabled:bg-[#EDE9E0] disabled:text-[#A79F90]"
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Customer details ────────────────────────────────────── */}
          <div className="px-5 pt-6">
            <h2 className="mb-1 text-[13.5px] font-extrabold text-[#123A32]">Your details</h2>
            <p className="mb-3 text-[10.5px] text-[#8AA19A]">
              We use these for your token and WhatsApp receipt.
            </p>
            <div className="space-y-3 rounded-[22px] border border-[var(--brand-light)] bg-white p-4">
              <Field
                label="Full name *"
                value={details.customer_name}
                onChange={(v) => update('customer_name', v)}
                error={errors.customer_name}
                placeholder="e.g. Aarav Mehta"
              />
              <div>
                <span className="mb-1.5 block text-[10.5px] font-bold text-[#7C948D]">WhatsApp number *</span>
                <div className={`flex items-center gap-2 rounded-xl border bg-[#FAFCFB] px-3 py-2.5 transition focus-within:border-[var(--brand)] ${errors.phone ? 'border-[#E2683C]' : 'border-[var(--brand-light)]'}`}>
                  <MessageCircle size={15} className="shrink-0 text-[#25A85A]" />
                  <input
                    value={details.phone}
                    onChange={(e) => update('phone', e.target.value)}
                    placeholder="10-digit WhatsApp number"
                    type="tel"
                    inputMode="numeric"
                    className="w-full bg-transparent text-[12px] font-semibold text-[#173B34] outline-none placeholder:font-medium placeholder:text-[#B9C9C3]"
                  />
                </div>
                {errors.phone && (
                  <span className="mt-1 block text-[10.5px] font-bold text-[#E2683C]">{errors.phone}</span>
                )}
                <p className="mt-1 text-[10px] text-[#8AA19A]">We send your receipt here after pickup.</p>
              </div>
            </div>
          </div>

          {/* ── Payment method ──────────────────────────────────────── */}
          <div className="px-5 pt-6">
            <h2 className="mb-3 text-[13.5px] font-extrabold text-[#123A32]">Payment method</h2>
            <div className="space-y-2">
              {PAYMENTS.map(({ id, label, sub, icon: Icon }) => (
                <button key={id} onClick={() => update('payment_method', id)}
                  className={`flex w-full items-center gap-3 rounded-[18px] border bg-white px-3.5 py-3 text-left transition ${details.payment_method === id ? 'border-[var(--brand)] shadow-[0_4px_16px_color-mix(in_srgb,var(--brand)_10%,transparent)]' : 'border-[var(--brand-light)]'}`}>
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${details.payment_method === id ? 'bg-[var(--brand)] text-white' : 'bg-[var(--brand-light)] text-[#5F7B72]'}`}>
                    <Icon size={17} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-[12px] font-bold text-[#173B34]">{label}</span>
                    <span className="block text-[10px] text-[#8AA19A]">{sub}</span>
                  </span>
                  <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 ${details.payment_method === id ? 'border-[var(--brand)] bg-[var(--brand)] text-white' : 'border-[var(--brand-light)]'}`}>
                    {details.payment_method === id && <Check size={11} strokeWidth={3.5} />}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* ── Note ────────────────────────────────────────────────── */}
          <div className="px-5 pt-6">
            <Field
              label={`Note for the ${typeMeta.staff} (optional)`}
              value={details.note}
              onChange={(v) => update('note', v)}
              placeholder="e.g. Need the generic equivalent"
            />
          </div>

          {/* ── Prescription upload (pharmacy only) ─────────────────── */}
          {store?.business_type === 'pharmacy' && (
          <div className="px-5 pt-6">
            <div className="mb-1 flex items-center gap-2">
              <FileImage size={15} className="text-[var(--brand)]" />
              <h2 className="text-[13.5px] font-extrabold text-[#123A32]">Prescription (optional)</h2>
            </div>
            <p className="mb-3 text-[10.5px] text-[#8AA19A]">
              Upload a photo of your doctor's prescription. The pharmacist checks it before pickup.
            </p>
            <input ref={fileRef} type="file" accept="image/*" onChange={handlePrescriptionFile} className="hidden" />
            {prescription ? (
              <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-3.5">
                <div className="flex items-start gap-3">
                  <img src={prescription} alt="Prescription preview" className="h-24 w-24 shrink-0 rounded-xl border border-[var(--brand-light)] object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-bold text-[#173B34]">Prescription added</div>
                    <div className="mt-0.5 text-[10px] text-[#8AA19A]">It goes to the pharmacist with this order.</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={readPrescription} disabled={rxReading}
                        className="flex items-center gap-1.5 rounded-full bg-[var(--brand-dark)] px-3 py-1.5 text-[10.5px] font-extrabold text-white disabled:opacity-60">
                        {rxReading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} className="text-[#FFC85A]" />}
                        {rxReading ? 'Reading…' : 'Read with AI'}
                      </button>
                      <button type="button" onClick={() => fileRef.current?.click()}
                        className="rounded-full border border-[var(--brand-light)] px-3 py-1.5 text-[10.5px] font-bold text-[#3C5A52]">
                        Change
                      </button>
                      <button type="button" onClick={() => { setPrescription(''); setRxReply(''); setRxSuggested([]); }}
                        className="rounded-full border border-[#F1C9BC] px-3 py-1.5 text-[10.5px] font-bold text-[#C2542C]">
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
                {rxReply && (
                  <div className="mt-3 rounded-xl bg-[var(--brand-light)] px-3 py-2 text-[10.5px] leading-relaxed font-medium text-[#3C5A52]">
                    <span className="mr-1 rounded-full bg-[var(--brand)]/10 px-1.5 py-0.5 text-[9px] font-extrabold text-[var(--brand)]">AI</span>
                    {rxReply}
                  </div>
                )}
                {rxSuggested.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {rxSuggested.map((id) => {
                      const p = products.find((item) => item.id === id);
                      if (!p) return null;
                      const inCart = cart.some((c) => c.product_id === p.id);
                      return (
                        <div key={id} className="flex items-center gap-2 rounded-xl border border-[var(--brand-light)] px-2.5 py-2">
                          <img src={p.image_url} alt={p.name} className="h-9 w-9 shrink-0 rounded-lg bg-[var(--brand-light)] object-cover" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[11px] font-bold text-[#173B34]">{p.name}</div>
                            <div className="text-[10px] font-semibold text-[var(--brand)]">{rupee(p.price)}</div>
                          </div>
                          <button type="button" disabled={!p.in_stock || busy} onClick={() => addSuggested(p.id)}
                            className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand)] px-2.5 py-1.5 text-[10px] font-extrabold text-white disabled:bg-[#B9C9C3]">
                            {inCart ? <><Check size={11} /> Added</> : <><Plus size={11} /> Add</>}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-[18px] border border-dashed border-[var(--brand-light)] bg-white py-3.5 text-[11.5px] font-extrabold text-[var(--brand)]">
                <FileImage size={15} /> Upload prescription photo
              </button>
            )}
          </div>
          )}

          {/* ── Bill summary ─────────────────────────────────────────── */}
          <div className="px-5 pt-6 pb-2">
            <h2 className="mb-3 text-[13.5px] font-extrabold text-[#123A32]">Bill summary</h2>
            <div className="rounded-[22px] border border-[var(--brand-light)] bg-white p-4">
              <Row label="Item total" value={rupee(subtotal)} />

              {settingDiscount > 0 && (
                <Row label="Store discount" value={'− ' + rupee(settingDiscount)} green />
              )}

              {coupon.applied && couponSaving > 0 && (
                <div className="flex items-center justify-between py-1.5">
                  <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#7B3FCC]">
                    <Tag size={11} /> {coupon.applied.code}
                  </span>
                  <span className="text-[12px] font-bold text-[#7B3FCC]">
                    − {rupee(couponSaving)}
                  </span>
                </div>
              )}

              {pointsSaving > 0 && (
                <div className="flex items-center justify-between py-1.5">
                  <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#A66A0B]">
                    <Star size={11} /> Loyalty points ({pointsUsed} pts)
                  </span>
                  <span className="text-[12px] font-bold text-[#A66A0B]">− {rupee(pointsSaving)}</span>
                </div>
              )}

              {totalDiscount > 0 && (
                <>
                  <div className="my-2 border-t border-dashed border-[var(--brand-light)]" />
                  <div className="flex items-center justify-between py-1">
                    <span className="text-[11px] font-semibold text-[var(--brand)]">Total savings</span>
                    <span className="text-[12px] font-extrabold text-[var(--brand)]">− {rupee(totalDiscount)}</span>
                  </div>
                </>
              )}

              <div className="my-3 border-t border-dashed border-[var(--brand-light)]" />
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-extrabold text-[#123A32]">To pay at counter</span>
                <span className="text-[19px] font-extrabold text-[var(--brand)]">{rupee(total)}</span>
              </div>

              {totalDiscount > 0 && (
                <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-[var(--brand-light)] px-3 py-2">
                  <span className="text-[10.5px] font-bold text-[var(--brand)]">
                    You save {rupee(totalDiscount)} on this order.
                  </span>
                </div>
              )}

              {pointBlocks > 0 && (
                <label className="mt-3 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-[#F0D18A] bg-[#FFF8E6] px-3 py-2.5">
                  <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#7A5200]">
                    <Star size={12} className="text-[#D99A1B]" /> Use {pointBlocks * 100} points for {rupee(pointBlocks * 10)} off
                  </span>
                  <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} className="h-4 w-4 accent-[var(--brand)]" />
                </label>
              )}

              <div className="mt-2 text-right text-[10px] font-semibold text-[#8AA19A]">
                Earn {pointsFor(total)} loyalty point{pointsFor(total) === 1 ? '' : 's'} · 1 point per ₹10 · 100 points = ₹10 off
              </div>
            </div>
          </div>

          {/* ── Error ───────────────────────────────────────────────── */}
          {actionError && (
            <div className="mx-5 mt-4 flex items-center justify-between rounded-2xl bg-[#FDECE6] px-3.5 py-2.5 text-[11.5px] font-semibold text-[#C2542C]">
              {actionError}
              <button onClick={() => setActionError(null)} aria-label="Dismiss"><X size={14} /></button>
            </div>
          )}

          {/* ── CTA ─────────────────────────────────────────────────── */}
          <div className="sticky bottom-0 z-10 mt-4 border-t border-[var(--brand-light)] bg-white/95 px-5 py-3 backdrop-blur">
            <button
              onClick={handlePlaceOrder}
              disabled={placing || busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--brand)] py-3.5 text-[13px] font-extrabold text-white shadow-lg shadow-[var(--brand)]/25 transition active:scale-[0.98] disabled:opacity-60"
            >
              {placing
                ? 'Placing order…'
                : <>{couponSaving > 0 && <Tag size={14} />} Place order · {rupee(total)} <ChevronRight size={16} /></>}
            </button>
            {couponSaving > 0 && (
              <p className="mt-1.5 text-center text-[10px] font-bold text-[var(--brand)]">
                Saving {rupee(totalDiscount)} with coupon {coupon.applied?.code}
              </p>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}

function Field({ label, value, onChange, error, placeholder }: {
  label: string; value: string; onChange: (v: string) => void;
  error?: string; placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10.5px] font-bold text-[#7C948D]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full rounded-xl border bg-[#FAFCFB] px-3 py-2.5 text-[12px] font-semibold text-[#173B34] outline-none transition placeholder:font-medium placeholder:text-[#B9C9C3] focus:border-[var(--brand)] ${error ? 'border-[#E2683C]' : 'border-[var(--brand-light)]'}`}
      />
      {error && <span className="mt-1 block text-[10.5px] font-bold text-[#E2683C]">{error}</span>}
    </label>
  );
}

function Row({ label, value, green = false }: { label: string; value: string; green?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-[11.5px] font-medium text-[#7C948D]">{label}</span>
      <span className={`text-[12px] font-bold ${green ? 'text-[var(--brand)]' : 'text-[#173B34]'}`}>{value}</span>
    </div>
  );
}
