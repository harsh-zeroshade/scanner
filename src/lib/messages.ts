// Customer-facing WhatsApp messages. Keep the receipt format in sync with api/orders.js.

export type ReceiptLine = {
  name: string;
  unit: string;
  price: number;
  quantity: number;
};

export function round2(n: number): number {
  return Math.round(Number(n) * 100) / 100;
}

export function formatRupee(n: number): string {
  return '₹' + round2(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function buildGreetingMessage(customerName: string, storeName: string): string {
  const first = String(customerName || '').trim().split(/\s+/)[0] || 'there';
  return [
    `Hi ${first},`,
    '',
    `Thank you for shopping at ${storeName}. We hope to see you again soon.`,
    'Wishing you good health.',
  ].join('\n');
}

export function buildReceiptMessage(input: {
  storeName: string;
  orderCode: string;
  customerName: string;
  createdAt: string;
  items: ReceiptLine[];
  subtotal: number;
  discount: number;
  total: number;
  paymentMethod: string;
}): string {
  const date = new Date(input.createdAt).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const lines = input.items.map(
    (i) => `${i.quantity} x ${i.name} (${i.unit}) — ${formatRupee(i.price * i.quantity)}`,
  );
  return [
    `*${input.storeName} — Digital Receipt*`,
    `Order: ${input.orderCode}`,
    `Token: #${input.orderCode.slice(-3)}`,
    `Customer: ${input.customerName}`,
    `Date: ${date}`,
    '',
    '*Items*',
    ...lines,
    '',
    `Subtotal: ${formatRupee(input.subtotal)}`,
    ...(input.discount > 0 ? [`Discount: -${formatRupee(input.discount)}`] : []),
    `*Total: ${formatRupee(input.total)}*`,
    `Payment: ${input.paymentMethod} (pay at counter)`,
    'Pickup: In-store counter',
    '',
    'Thank you for shopping with us!',
  ].join('\n');
}

export function normalisePhone(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  return digits;
}

export function whatsappLink(phone: string, message: string): string {
  return `https://wa.me/${normalisePhone(phone)}?text=${encodeURIComponent(message)}`;
}

export function generateOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/** 1 loyalty point for every full ₹10 paid (100 points = ₹10 off). */
export function pointsFor(total: number): number {
  return Math.floor(Math.max(0, Number(total) || 0) / 10);
}

type PointsOrder = { status: string; points_earned?: number; points_used?: number };

/** Loyalty points available to spend (earned on collected orders minus used points). */
export function pointsBalance(orders: PointsOrder[]): number {
  const raw = orders
    .filter((o) => o.status === 'delivered')
    .reduce((sum, o) => sum + Math.max(0, Number(o.points_earned || 0)) - Math.max(0, Number(o.points_used || 0)), 0);
  return Math.max(0, raw);
}

export function buildPlacedMessage(input: {
  storeName: string;
  orderCode: string;
  customerName: string;
  total: number;
  pickupOtp?: string;
}): string {
  const first = String(input.customerName || '').trim().split(/\s+/)[0] || 'there';
  return [
    `Hi ${first},`,
    `We received your order ${input.orderCode} at ${input.storeName}.`,
    `Token: #${input.orderCode.slice(-3)} · Total to pay at counter: ${formatRupee(input.total)}`,
    input.pickupOtp ? `Pickup code: ${input.pickupOtp}` : '',
    '',
    'We are packing your order now. We will message you again when it is ready for pickup.',
  ].filter(Boolean).join('\n');
}

export function buildReadyMessage(input: {
  storeName: string;
  orderCode: string;
  customerName: string;
  total: number;
  pickupOtp?: string;
}): string {
  const first = String(input.customerName || '').trim().split(/\s+/)[0] || 'there';
  return [
    `Hi ${first},`,
    `Your order ${input.orderCode} is ready at the ${input.storeName} counter.`,
    input.pickupOtp ? `Please show pickup code ${input.pickupOtp} at the counter.` : 'Please show your token number at the counter.',
    `Amount to pay: ${formatRupee(input.total)}`,
    '',
    'Thank you for shopping with us.',
  ].join('\n');
}
