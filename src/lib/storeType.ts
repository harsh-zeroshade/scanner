export type StoreTypeKey = 'pharmacy' | 'cafe' | 'restaurant';

export const STORE_TYPE_META: Record<StoreTypeKey, {
  label: string;
  item: string;
  items: string;
  staff: string;
  search: string;
  find: string;
  tagline: string;
  hero: string;
  note: string;
}> = {
  pharmacy: {
    label: 'Pharmacy',
    item: 'medicine',
    items: 'medicines',
    staff: 'pharmacist',
    search: 'Search medicines, brands...',
    find: 'Find medicine',
    tagline: 'Genuine medicines from licensed pharmacists',
    hero: 'Order from your phone. Pick up at the counter.',
    note: 'No delivery. Show your pickup code at the counter, pay there and take your medicines home.',
  },
  cafe: {
    label: 'Cafe',
    item: 'drink',
    items: 'drinks and snacks',
    staff: 'barista',
    search: 'Search drinks, snacks...',
    find: 'Find item',
    tagline: 'Fresh drinks and snacks, ready at the counter',
    hero: 'Order from your phone. Pick up at the counter.',
    note: 'No delivery. Show your pickup code at the counter, pay there and take your order home.',
  },
  restaurant: {
    label: 'Restaurant',
    item: 'dish',
    items: 'dishes',
    staff: 'chef',
    search: 'Search dishes...',
    find: 'Find dish',
    tagline: 'Fresh food, ready at the counter',
    hero: 'Order from your phone. Pick up at the counter.',
    note: 'No delivery. Show your pickup code at the counter, pay there and take your food home.',
  },
};

export function storeTypeKey(value: string | undefined | null): StoreTypeKey {
  const v = String(value || '').toLowerCase();
  return v === 'cafe' || v === 'restaurant' ? v : 'pharmacy';
}

export function defaultBrandColor(value: string | undefined | null): string {
  const key = storeTypeKey(value);
  return key === 'cafe' ? '#8B5A2B' : key === 'restaurant' ? '#C2542C' : '#0B7A5C';
}