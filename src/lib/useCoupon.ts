import { useState } from 'react';

export type CouponResult = {
  code: string;
  discountType: 'percent' | 'flat';
  value: number;      // percent or flat rupee amount
  label: string;      // human-readable description
  minOrder: number;   // minimum subtotal required
};

// All valid coupon codes — keep in sync with COUPONS in api/orders.js
export const COUPONS: Record<string, CouponResult> = {
  LUCKY7:    { code: 'LUCKY7',    discountType: 'percent', value: 15, label: '15% off your bill',              minOrder: 0   },
  WELCOME10: { code: 'WELCOME10', discountType: 'percent', value: 10, label: '10% off your first order',        minOrder: 0   },
  FLAT50:    { code: 'FLAT50',    discountType: 'flat',    value: 50, label: '₹50 off on orders of ₹300 or more', minOrder: 300 },
  HEALTH20:  { code: 'HEALTH20',  discountType: 'percent', value: 20, label: '20% off on orders of ₹500 or more', minOrder: 500 },
  SAVE100:   { code: 'SAVE100',   discountType: 'flat',    value: 100,label: '₹100 off on orders of ₹700 or more', minOrder: 700 },
};

/** Compute the rupee saving for a coupon code on a given subtotal. */
export function couponDiscountFor(code: string | undefined, subtotal: number): { code: string; saving: number } {
  if (!code) return { code: '', saving: 0 };
  const key = code.trim().toUpperCase();
  const coupon = COUPONS[key];
  if (!coupon || subtotal < coupon.minOrder) return { code: '', saving: 0 };
  const saving = coupon.discountType === 'percent'
    ? Math.round(subtotal * coupon.value) / 100
    : Math.min(coupon.value, subtotal);
  return { code: coupon.code, saving };
}

export type CouponState = {
  input: string;
  setInput: (v: string) => void;
  applied: CouponResult | null;
  error: string;
  apply: (subtotal: number, code?: string) => void;
  remove: () => void;
  /** Compute the actual rupee saving given a subtotal */
  saving: (subtotal: number) => number;
};

export function useCoupon(): CouponState {
  const [input, setInput]   = useState('');
  const [applied, setApplied] = useState<CouponResult | null>(null);
  const [error, setError]   = useState('');

  const apply = (subtotal: number, codeOverride?: string) => {
    const code = (codeOverride ?? input).trim().toUpperCase();
    if (!code) { setError('Enter a coupon code'); return; }
    const coupon = COUPONS[code];
    if (!coupon) { setError('Invalid coupon code'); return; }
    if (subtotal < coupon.minOrder) {
      setError(`Minimum order ₹${coupon.minOrder} required for this coupon`);
      return;
    }
    setApplied(coupon);
    setError('');
  };

  const remove = () => {
    setApplied(null);
    setInput('');
    setError('');
  };

  const saving = (subtotal: number): number => {
    if (!applied) return 0;
    if (applied.discountType === 'percent') return Math.round(subtotal * applied.value) / 100;
    return Math.min(applied.value, subtotal);
  };

  return { input, setInput, applied, error, apply, remove, saving };
}
