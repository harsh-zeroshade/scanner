export const STATUS_STEPS = [
  { key: 'placed',    label: 'Order received',          detail: 'Your order is in the queue' },
  { key: 'confirmed', label: 'Confirmed by pharmacist', detail: 'Stock and prescription checked' },
  { key: 'packed',    label: 'Being packed',            detail: 'We are picking your items' },
  { key: 'out_for_delivery', label: 'Ready at counter', detail: 'Come to the counter to collect' },
  { key: 'delivered', label: 'Collected',               detail: 'Receipt and greeting sent on WhatsApp' },
];

export const STATUS_META: Record<string, { label: string; color: string; bg: string; hero: string; eta: string }> = {
  placed:            { label: 'Order received',  color: 'var(--brand)', bg: 'var(--brand-light)', hero: 'Order received',        eta: 'We start packing in a few minutes.' },
  confirmed:         { label: 'Confirmed',       color: 'var(--brand)', bg: 'var(--brand-light)', hero: 'Pharmacist is checking', eta: 'Usually takes 8 to 12 minutes.' },
  packed:            { label: 'Being packed',    color: '#A66A0B', bg: '#FFF3D6', hero: 'Being packed',          eta: 'Almost ready, about 5 minutes.' },
  out_for_delivery:  { label: 'Ready to collect', color: '#A66A0B', bg: '#FFF3D6', hero: 'Ready for pickup',     eta: 'Please collect it at the counter.' },
  delivered:         { label: 'Collected',       color: 'var(--brand)', bg: 'var(--brand-light)', hero: 'Collected',             eta: 'Order complete.' },
  cancelled:         { label: 'Cancelled',       color: '#B23C24', bg: '#FDECE6', hero: 'Order cancelled',       eta: 'Please talk to the counter staff.' },
};
