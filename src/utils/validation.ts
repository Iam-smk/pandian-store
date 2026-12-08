import { z } from 'zod';

export const phoneIndiaSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');

export const productFormSchema = z.object({
  category_id: z.string().uuid('Select a valid category'),
  sku: z.string().trim().max(40).optional().or(z.literal('')),
  barcode: z.string().trim().max(64).optional().or(z.literal('')),
  name_en: z.string().trim().min(2, 'Product English name is required'),
  name_ta: z.string().trim().optional().or(z.literal('')),
  description_en: z.string().trim().optional().or(z.literal('')),
  description_ta: z.string().trim().optional().or(z.literal('')),
  selling_unit_id: z.string().uuid('Select selling unit'),
  stock_unit_id: z.string().uuid('Select stock unit'),
  unit_conversion_ratio: z.coerce.number().positive('Conversion ratio must be > 0'),
  purchase_price: z.coerce.number().min(0, 'Purchase price cannot be negative'),
  selling_price: z.coerce.number().min(0, 'Selling price cannot be negative'),
  mrp: z.coerce.number().min(0).optional().nullable(),
  min_stock_level: z.coerce.number().min(0, 'Minimum stock cannot be negative'),
  initial_stock: z.coerce.number().min(0).optional(),
  is_active: z.boolean().default(true),
  is_visible_online: z.boolean().default(true),
  is_featured: z.boolean().default(false),
  allow_decimal_qty: z.boolean().default(false),
  track_inventory: z.boolean().default(true),
  tax_rate: z.coerce.number().min(0).max(28).default(0),
  aliases_raw: z.string().optional().default(''),
});

export const supplierFormSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required'),
  contact_person: z.string().trim().optional().default(''),
  phone: z.string().trim().min(7, 'Phone number is required'),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().optional().default(''),
  gst_number: z.string().trim().optional().default(''),
  notes: z.string().trim().optional().default(''),
});

export const expenseFormSchema = z.object({
  category: z.enum([
    'electricity',
    'rent',
    'transportation',
    'salary',
    'packaging',
    'maintenance',
    'other',
  ]),
  amount: z.coerce.number().positive('Expense amount must be greater than zero'),
  expense_date: z.string().min(10, 'Date is required'),
  payment_method: z.enum(['cash', 'upi', 'bank_transfer', 'card']),
  description: z.string().trim().min(2, 'Description is required'),
  reference_number: z.string().trim().optional().default(''),
});

export const customerFormSchema = z.object({
  full_name: z.string().trim().min(2, 'Customer name is required'),
  phone: z.string().trim().min(8, 'Phone number is required'),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  default_address: z.string().trim().optional().default(''),
  area: z.string().trim().optional().default(''),
  credit_limit: z.coerce.number().min(0).default(5000),
  notes: z.string().trim().optional().default(''),
});

export const addressFormSchema = z.object({
  label: z.string().trim().min(1, 'Label is required'),
  recipient_name: z.string().trim().min(2, 'Recipient name is required'),
  phone: phoneIndiaSchema,
  house_number: z.string().trim().min(1, 'House / door number is required'),
  street: z.string().trim().min(2, 'Street name is required'),
  area_id: z.string().uuid('Select a serviceable Sivakasi delivery area'),
  landmark: z.string().trim().optional().default(''),
  delivery_instructions: z.string().trim().optional().default(''),
});

export const stockAdjustmentSchema = z.object({
  product_id: z.string().uuid('Select a product'),
  transaction_type: z.enum(['opening', 'adjustment_in', 'adjustment_out', 'damage', 'wastage']),
  quantity_change: z.coerce.number().positive('Quantity must be greater than zero'),
  reason: z.string().trim().min(3, 'Mandatory reason is required (min 3 characters)'),
});

export const deliveryAreaSchema = z.object({
  area_name: z.string().trim().min(2, 'Area name is required'),
  area_name_ta: z.string().trim().optional().default(''),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter valid 6-digit pincode'),
  delivery_fee: z.coerce.number().min(0),
  min_order_amount: z.coerce.number().min(0),
  free_delivery_threshold: z.coerce.number().min(0),
  estimated_time_minutes: z.coerce.number().int().positive(),
  max_distance_km: z.coerce.number().min(0),
  is_active: z.boolean().default(true),
});
