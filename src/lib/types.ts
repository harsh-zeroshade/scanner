export type Product = {
  id: number;
  name: string;
  brand: string;
  category: string;
  description: string;
  price: number;
  mrp: number;
  unit: string;
  image_url: string;
  badge: string | null;
  in_stock: boolean;
  rating: number;
  stock_qty?: number | null;
  created_at?: string;
};

export type ProductInput = {
  name: string;
  brand: string;
  category: string;
  description: string;
  price: number;
  mrp: number;
  unit: string;
  image_url: string;
  badge: string | null;
  in_stock: boolean;
  rating: number;
  stock_qty?: number | null;
};

export type CartItem = {
  id: number;
  session_key: string;
  product_id: number;
  quantity: number;
  products: Product;
};

export type OrderItem = {
  id: number;
  order_id: number;
  product_id: number;
  name: string;
  unit: string;
  price: number;
  quantity: number;
  image_url: string;
};

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type Order = {
  id: number;
  order_code: string;
  session_key: string;
  customer_name: string;
  phone: string;
  address: string;        // legacy column — holds the store name for in-store orders
  payment_method: string;
  delivery_slot: string;  // legacy column — holds 'At counter' for in-store orders
  note: string;
  subtotal: number;
  delivery_fee: number;
  discount: number;
  total: number;
  status: OrderStatus | string;
  whatsapp_receipt: string;
  created_at: string;
  order_items: OrderItem[];
  coupon_code?: string;
  whatsapp_sent_at?: string; // manual or automatic WhatsApp send marker
  pickup_otp?: string;       // 4-digit code the customer shows at the counter
  prescription_image?: string; // compressed photo uploaded by the customer
  risk_flag?: string | null; // smart order check note for the admin
  points_earned?: number;    // loyalty points earned on this order
  points_used?: number;      // loyalty points redeemed on this order
  store_id?: number;         // which store this order belongs to
};

export type StoreStatus = 'active' | 'suspended';
export type StorePlanKey = 'starter' | 'growth' | 'pro';
export type BusinessType = 'pharmacy' | 'cafe' | 'restaurant';

export type Store = {
  id: number;
  slug: string;
  name: string;
  business_type: BusinessType | string;
  passcode: string;      // passcode the store staff use to open /admin
  owner_name: string;
  phone: string;
  plan: StorePlanKey | string;
  plan_label: string;
  price: number;         // price of the current plan
  paid_total: number;    // total amount paid to the owner so far
  status: StoreStatus | string;
  started_at: string;
  expires_at: string;
  notes: string;
  created_at: string;
};

export type StoreInput = {
  name: string;
  business_type: string;
  owner_name: string;
  phone: string;
  passcode: string;
  plan: string;
  notes: string;
};

export type CustomerProfile = {
  name: string;
  phone: string;
};

export type Settings = {
  id: number;
  store_name: string;
  whatsapp_number: string;
  delivery_fee: number;
  free_delivery_over: number;
  discount_percent: number;
  tagline: string;
  theme_color?: string;
};

export type CheckoutDetails = {
  customer_name: string;
  phone: string;
  payment_method: string;
  note: string;
  coupon_code?: string;
  prescription_image?: string;
  points_to_use?: number;
};
