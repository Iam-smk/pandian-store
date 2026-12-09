export type RoleSlug =
  | 'owner'
  | 'manager'
  | 'billing_staff'
  | 'inventory_staff'
  | 'delivery_staff'
  | 'customer';

export type LanguageCode = 'en' | 'ta';

export type UnitCode =
  | 'kg'
  | 'g'
  | 'l'
  | 'ml'
  | 'piece'
  | 'packet'
  | 'box'
  | 'bundle'
  | 'dozen';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'accepted'
  | 'preparing'
  | 'ready_for_delivery'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type DeliveryStatus =
  | 'assigned'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'failed';

export type PaymentMethodPOS = 'cash' | 'upi' | 'card' | 'credit';
export type OnlinePaymentMethod = 'cod' | 'upi' | 'card';

export interface Role {
  id: string;
  slug: RoleSlug;
  name: string;
  description: string | null;
}

export interface UserProfile {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  role_id: string;
  preferred_language: LanguageCode;
  avatar_url: string | null;
  is_active: boolean;
  role?: Role;
  permissions?: string[];
}

export interface StoreSettings {
  id: number;
  store_name: string;
  store_name_ta: string;
  tagline: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  logo_url: string;
  upi_id: string;
  upi_qr_url: string;
  invoice_prefix: string;
  order_prefix: string;
  purchase_prefix: string;
  return_prefix: string;
  invoice_footer: string;
  currency_code: string;
  currency_symbol: string;
  tax_enabled: boolean;
  gstin: string;
  default_tax_rate: number;
  allow_negative_stock: boolean;
  default_delivery_fee: number;
  default_min_order: number;
  default_free_delivery_threshold: number;
  max_delivery_distance_km: number;
  delivery_time_slots: string[];
  business_hours: {
    open: string;
    close: string;
    days: string;
  };
  default_language: LanguageCode;
  enable_phone_otp: boolean;
  enable_card_online: boolean;
}

export interface Category {
  id: string;
  name_en: string;
  name_ta: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  show_on_storefront: boolean;
}

export interface ProductUnit {
  id: string;
  code: UnitCode;
  name_en: string;
  name_ta: string;
  base_unit_code: string;
  conversion_factor: number;
  allow_decimal: boolean;
}

export interface ProductAlias {
  id: string;
  product_id: string;
  alias_text: string;
  language: 'en' | 'ta' | 'tanglish';
  is_primary: boolean;
}

export interface ProductSearchItem {
  id: string;
  category_id: string;
  category_name_en: string;
  category_name_ta: string;
  sku: string | null;
  barcode: string | null;
  name_en: string;
  name_ta: string;
  slug: string;
  description_en: string;
  description_ta: string;
  selling_unit_code: UnitCode;
  selling_unit_name_en: string;
  selling_unit_name_ta: string;
  stock_unit_code: UnitCode;
  unit_conversion_ratio: number;
  purchase_price: number | null;
  selling_price: number;
  mrp: number | null;
  min_stock_level: number;
  physical_stock: number;
  reserved_stock: number;
  available_stock: number;
  image_url: string | null;
  is_active: boolean;
  is_visible_online: boolean;
  is_featured: boolean;
  allow_decimal_qty: boolean;
  track_inventory: boolean;
  tax_rate: number;
  aliases: string[];
  relevance_score?: number;
}

export interface InventoryTransaction {
  id: string;
  product_id: string;
  transaction_type:
    | 'opening'
    | 'purchase_in'
    | 'pos_sale_out'
    | 'online_reserve'
    | 'online_release'
    | 'online_sale_out'
    | 'adjustment_in'
    | 'adjustment_out'
    | 'damage'
    | 'wastage'
    | 'return_restock'
    | 'return_damaged';
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reserved_before: number;
  reserved_after: number;
  unit_cost: number | null;
  reference_type: string | null;
  reference_id: string | null;
  reason: string;
  created_by: string | null;
  created_at: string;
  product?: { name_en: string; name_ta: string; stock_unit?: { code: string } };
  creator?: { full_name: string };
}

export interface Supplier {
  id: string;
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  gst_number: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface Purchase {
  id: string;
  purchase_number: string;
  supplier_id: string;
  purchase_date: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  paid_amount: number;
  payment_status: 'unpaid' | 'partial' | 'paid';
  notes: string;
  created_at: string;
  supplier?: Supplier;
  purchase_items?: Array<{
    id: string;
    product_id: string;
    quantity: number;
    stock_quantity: number;
    unit_cost: number;
    line_total: number;
    product?: { name_en: string; name_ta: string };
  }>;
}

export interface Expense {
  id: string;
  category:
    | 'electricity'
    | 'rent'
    | 'transportation'
    | 'salary'
    | 'packaging'
    | 'maintenance'
    | 'other';
  amount: number;
  expense_date: string;
  payment_method: 'cash' | 'upi' | 'bank_transfer' | 'card';
  description: string;
  reference_number: string;
  created_at: string;
}

export interface Customer {
  id: string;
  profile_id: string | null;
  full_name: string;
  phone: string;
  email: string;
  default_address: string;
  area: string;
  notes: string;
  credit_limit: number;
  is_active: boolean;
  created_at: string;
}

export interface CustomerAddress {
  id: string;
  customer_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  house_number: string;
  street: string;
  area_id: string | null;
  area_name: string;
  landmark: string;
  delivery_instructions: string;
  is_default: boolean;
}

export interface DeliveryArea {
  id: string;
  area_name: string;
  area_name_ta: string;
  pincode: string;
  delivery_fee: number;
  min_order_amount: number;
  free_delivery_threshold: number;
  estimated_time_minutes: number;
  max_distance_km: number;
  is_active: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  valid_from: string | null;
  valid_until: string | null;
  usage_limit: number | null;
  used_count: number;
  is_active: boolean;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  product_name_snapshot: string;
  unit_code_snapshot: string;
  quantity: number;
  stock_quantity_deducted: number;
  unit_price: number;
  unit_cost_snapshot: number;
  discount_amount: number;
  tax_amount: number;
  line_total: number;
}

export interface Sale {
  id: string;
  invoice_number: string;
  idempotency_key: string;
  customer_id: string | null;
  cashier_id: string;
  subtotal: number;
  discount_amount: number;
  discount_reason: string;
  tax_amount: number;
  total_amount: number;
  paid_amount: number;
  credit_amount: number;
  credit_settled_amount?: number;
  remaining_credit?: number;
  payment_status: 'paid' | 'partial' | 'credit' | 'refunded' | 'void';
  payment_summary: Array<{ method: string; amount: number; reference?: string }>;
  status: 'completed' | 'partial_return' | 'returned' | 'cancelled';
  notes: string;
  sale_date: string;
  customer?: Customer | null;
  sale_items?: SaleItem[];
  cashier?: { full_name: string };
}

export interface CreditTransaction {
  id: string;
  customer_id: string;
  sale_id: string | null;
  invoice_number?: string | null;
  settled_bills?: Array<{ sale_id: string; invoice_number: string; amount: number }>;
  payment_id: string | null;
  transaction_type: 'credit_sale' | 'payment' | 'adjustment';
  amount: number;
  balance_after: number;
  notes: string;
  created_by: string | null;
  created_at: string;
  creator?: { full_name: string };
}

export interface OnlineOrder {
  id: string;
  order_number: string;
  idempotency_key: string;
  customer_id: string;
  address_snapshot: {
    recipient_name: string;
    phone: string;
    house_number: string;
    street: string;
    area_name: string;
    landmark?: string;
    pincode?: string;
  };
  delivery_area_id: string;
  delivery_slot: string;
  delivery_instructions: string;
  subtotal: number;
  discount_amount: number;
  coupon_code: string | null;
  delivery_fee: number;
  tax_amount: number;
  total_amount: number;
  payment_method: OnlinePaymentMethod;
  payment_status: 'unpaid' | 'pending_verification' | 'paid' | 'refunded';
  payment_reference: string;
  order_status: OrderStatus;
  reservation_active: boolean;
  stock_deducted: boolean;
  cancelled_reason: string;
  created_at: string;
  updated_at: string;
  customer?: Customer;
  delivery_area?: DeliveryArea;
  order_items?: Array<{
    id: string;
    product_id: string;
    product_name_snapshot: string;
    unit_code_snapshot: string;
    quantity: number;
    stock_quantity_required: number;
    unit_price: number;
    line_total: number;
  }>;
  order_status_history?: Array<{
    id: string;
    from_status: string | null;
    to_status: OrderStatus;
    notes: string;
    created_at: string;
  }>;
  delivery_assignment?: {
    id: string;
    delivery_staff_id: string;
    status: DeliveryStatus;
    failure_reason: string;
    delivery_notes: string;
    collected_cod_amount: number;
    assigned_at: string;
    picked_up_at?: string | null;
    delivered_at: string | null;
    staff?: { full_name: string; phone: string | null };
  } | null;
}

export interface ReportsSummary {
  start_date: string;
  end_date: string;
  pos_sales_total: number;
  pos_bills_count: number;
  pos_cash_collected: number;
  credit_issued: number;
  credit_collected: number;
  online_orders_count: number;
  online_delivered_total: number;
  pending_orders_count: number;
  total_products: number;
  low_stock_count: number;
  out_of_stock_count: number;
  financials_visible: boolean;
  expenses_total: number | null;
  purchases_total: number | null;
  estimated_gross_profit: number | null;
  estimated_net_profit: number | null;
  total_pending_credit: number | null;
  daily_series: Array<{
    day: string;
    pos_sales: number;
    online_sales: number;
  }>;
  payment_breakdown: Array<{
    payment_method: string;
    total_amount: number;
    tx_count: number;
  }>;
  best_sellers: Array<{
    product_id: string;
    name_en: string;
    name_ta: string;
    total_qty: number;
    total_revenue: number;
  }>;
  category_sales: Array<{
    category_id: string;
    name_en: string;
    name_ta: string;
    total_revenue: number;
  }>;
}

export interface ReturnRecord {
  id: string;
  return_number: string;
  source_type: 'pos_sale' | 'online_order';
  sale_id: string | null;
  order_id: string | null;
  return_type: 'full' | 'partial';
  total_refund_amount: number;
  refund_method: string;
  reason: string;
  created_at: string;
  return_items?: Array<{
    id: string;
    product_id: string;
    quantity: number;
    refund_amount: number;
    condition: 'sellable' | 'damaged' | 'expired';
    restocked: boolean;
    product?: { name_en: string; name_ta: string };
  }>;
}
