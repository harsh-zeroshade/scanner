// Opens a clean printable receipt window (A4 or thermal counter printer).

import { formatRupee } from './messages';

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type PrintableOrder = {
  storeName: string;
  orderCode: string;
  customerName: string;
  phone: string;
  createdAt: string;
  items: { name: string; unit: string; price: number; quantity: number }[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: string;
  couponCode?: string;
  pickupOtp?: string;
  greeting?: string;
};

export function printReceipt(input: PrintableOrder) {
  const win = window.open('', '_blank', 'width=420,height=680');
  if (!win) {
    window.alert('Please allow pop-ups to print the receipt.');
    return;
  }
  const date = new Date(input.createdAt).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
  const rows = input.items
    .map(
      (i) => `<tr><td>${esc(i.name)}<div class="muted">${esc(i.unit)} · ${i.quantity} × ${esc(formatRupee(i.price))}</div></td><td class="right">${esc(formatRupee(i.price * i.quantity))}</td></tr>`,
    )
    .join('');

  win.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Receipt ${esc(input.orderCode)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #173B34; margin: 0; padding: 20px; font-size: 13px; }
  .wrap { max-width: 360px; margin: 0 auto; }
  h1 { font-size: 18px; margin: 0 0 2px; text-align: center; }
  .sub { text-align: center; color: #6B837B; font-size: 11px; margin-bottom: 14px; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; font-size: 12px; margin-bottom: 12px; }
  .meta b { color: #173B34; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 6px 0; border-bottom: 1px dashed var(--brand-light); vertical-align: top; }
  td.right { text-align: right; white-space: nowrap; font-weight: 700; }
  .muted { color: #7C948D; font-size: 11px; font-weight: 400; }
  .totals { margin-top: 10px; }
  .totals div { display: flex; justify-content: space-between; padding: 3px 0; }
  .totals .grand { font-size: 16px; font-weight: 800; border-top: 2px solid #173B34; margin-top: 6px; padding-top: 8px; }
  .otp { margin-top: 14px; padding: 10px; border: 2px dashed var(--brand); border-radius: 10px; text-align: center; }
  .otp b { font-size: 22px; letter-spacing: 6px; color: var(--brand); }
  .note { margin-top: 14px; font-size: 11px; color: #5F7B72; text-align: center; line-height: 1.5; white-space: pre-wrap; }
  @media print { body { padding: 4mm; } }
</style></head><body><div class="wrap">
  <h1>${esc(input.storeName)}</h1>
  <div class="sub">In-store self pickup · Digital receipt</div>
  <div class="meta">
    <span><b>Order:</b> ${esc(input.orderCode)}</span>
    <span><b>Token:</b> #${esc(String(input.orderCode).slice(-3))}</span>
    <span><b>Customer:</b> ${esc(input.customerName)}</span>
    <span><b>Phone:</b> ${esc(input.phone)}</span>
    <span><b>Date:</b> ${esc(date)}</span>
    <span><b>Payment:</b> ${esc(input.paymentMethod)} (at counter)</span>
  </div>
  <table>${rows}</table>
  <div class="totals">
    <div><span>Subtotal</span><span>${esc(formatRupee(input.subtotal))}</span></div>
    ${input.discount > 0 ? `<div><span>Discount${input.couponCode ? ` (${esc(input.couponCode)})` : ''}</span><span>-${esc(formatRupee(input.discount))}</span></div>` : ''}
    <div class="grand"><span>Total paid</span><span>${esc(formatRupee(input.total))}</span></div>
  </div>
  ${input.pickupOtp ? `<div class="otp">Pickup code<br><b>${esc(input.pickupOtp)}</b></div>` : ''}
  <div class="note">${esc(input.greeting || 'Thank you for shopping with us!')}</div>
</div>
<script>window.onload = function () { window.focus(); window.print(); };</script>
</body></html>`);
  win.document.close();
}
