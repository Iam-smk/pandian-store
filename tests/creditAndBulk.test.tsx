import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@/contexts/ToastContext';
import {
  PRODUCT_CSV_SAMPLE,
  STOCK_CSV_SAMPLE,
  parseCsvRows,
  parseProductCsv,
  parseStockCsv,
} from '@/utils/bulkImport';
import type { Category, ProductSearchItem, ProductUnit } from '@/types/database';

const mockUseAuth = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockFetchCustomers = vi.fn();
const mockFetchCustomerCreditBalances = vi.fn();
const mockFetchDebtSales = vi.fn();
const mockFetchCustomerCreditHistory = vi.fn();
const mockRecordCreditPayment = vi.fn();

vi.mock('@/services/financeService', () => ({
  fetchCustomers: (...args: unknown[]) => mockFetchCustomers(...args),
  fetchCustomerCreditBalances: (...args: unknown[]) => mockFetchCustomerCreditBalances(...args),
  fetchDebtSales: (...args: unknown[]) => mockFetchDebtSales(...args),
  fetchCustomerCreditHistory: (...args: unknown[]) => mockFetchCustomerCreditHistory(...args),
  recordCreditPayment: (...args: unknown[]) => mockRecordCreditPayment(...args),
}));

import { CreditUdharPage } from '@/pages/customers/CreditUdharPage';

const SAMPLE_CATEGORIES: Category[] = [
  {
    id: 'cat-veg',
    name_en: 'Vegetables',
    name_ta: 'காய்கறிகள்',
    slug: 'vegetables',
    description: '',
    image_url: null,
    sort_order: 1,
    is_active: true,
    show_on_storefront: true,
  },
  {
    id: 'cat-rice',
    name_en: 'Rice & Grains',
    name_ta: 'அரிசி & தானியங்கள்',
    slug: 'rice-grains',
    description: '',
    image_url: null,
    sort_order: 2,
    is_active: true,
    show_on_storefront: true,
  },
  {
    id: 'cat-dal',
    name_en: 'Dals & Pulses',
    name_ta: 'பருப்பு வகைகள்',
    slug: 'dals-pulses',
    description: '',
    image_url: null,
    sort_order: 3,
    is_active: true,
    show_on_storefront: true,
  },
  {
    id: 'cat-per',
    name_en: 'Personal Care',
    name_ta: 'தனிநபர் பராமரிப்பு',
    slug: 'personal-care',
    description: '',
    image_url: null,
    sort_order: 6,
    is_active: true,
    show_on_storefront: true,
  },
];

const SAMPLE_UNITS: ProductUnit[] = [
  {
    id: 'u-kg',
    code: 'kg',
    name_en: 'Kilogram',
    name_ta: 'கிலோ',
    base_unit_code: 'g',
    conversion_factor: 1000,
    allow_decimal: true,
  },
  {
    id: 'u-pc',
    code: 'piece',
    name_en: 'Piece',
    name_ta: 'எண்ணிக்கை',
    base_unit_code: 'piece',
    conversion_factor: 1,
    allow_decimal: false,
  },
];

const SAMPLE_CATALOG: ProductSearchItem[] = [
  {
    id: 'p-1',
    category_id: 'cat-veg',
    category_name_en: 'Vegetables',
    category_name_ta: 'காய்கறிகள்',
    sku: 'VEG-TOM-01',
    barcode: '8901001001',
    name_en: 'Country Tomato',
    name_ta: 'நாட்டு தக்காளி',
    slug: 'country-tomato',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'kg',
    unit_conversion_ratio: 1,
    purchase_price: 30,
    selling_price: 42,
    mrp: 48,
    min_stock_level: 5,
    physical_stock: 25,
    reserved_stock: 0,
    available_stock: 25,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: true,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Thakkali'],
  },
  {
    id: 'p-2',
    category_id: 'cat-rice',
    category_name_en: 'Rice & Grains',
    category_name_ta: 'அரிசி & தானியங்கள்',
    sku: 'RIC-PON-01',
    barcode: '8901002001',
    name_en: 'Ponni Boiled Rice',
    name_ta: 'பொன்னி புழுங்கல் அரிசி',
    slug: 'ponni-boiled-rice',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'kg',
    unit_conversion_ratio: 1,
    purchase_price: 54,
    selling_price: 64,
    mrp: 70,
    min_stock_level: 20,
    physical_stock: 100,
    reserved_stock: 0,
    available_stock: 100,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: true,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Ponni Arisi'],
  },
  {
    id: 'p-3',
    category_id: 'cat-dal',
    category_name_en: 'Dals & Pulses',
    category_name_ta: 'பருப்பு வகைகள்',
    sku: 'DAL-TOO-01',
    barcode: '8901003001',
    name_en: 'Toor Dal (Premium)',
    name_ta: 'துவரம் பருப்பு',
    slug: 'toor-dal',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'kg',
    unit_conversion_ratio: 1,
    purchase_price: 132,
    selling_price: 158,
    mrp: 168,
    min_stock_level: 8,
    physical_stock: 30,
    reserved_stock: 0,
    available_stock: 30,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: false,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Thuvaram Paruppu'],
  },
  {
    id: 'p-4',
    category_id: 'cat-per',
    category_name_en: 'Personal Care',
    category_name_ta: 'தனிநபர் பராமரிப்பு',
    sku: 'PER-SOP-01',
    barcode: '8901005001',
    name_en: 'Hamam Bath Soap 100g',
    name_ta: 'ஹமாம் சோப்பு 100கி',
    slug: 'hamam-soap',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'piece',
    selling_unit_name_en: 'Piece',
    selling_unit_name_ta: 'எண்ணிக்கை',
    stock_unit_code: 'piece',
    unit_conversion_ratio: 1,
    purchase_price: 28,
    selling_price: 35,
    mrp: 36,
    min_stock_level: 10,
    physical_stock: 48,
    reserved_stock: 0,
    available_stock: 48,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: false,
    allow_decimal_qty: false,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Soap'],
  },
];

describe('CSV Bulk Product & Stock Upload Helpers', () => {
  it('parses quoted Tamil/Tanglish aliases in sample CSV without fruits', () => {
    expect(PRODUCT_CSV_SAMPLE).not.toMatch(/apple|banana|mango|orange|fruit/i);
    const rows = parseCsvRows(PRODUCT_CSV_SAMPLE);
    expect(rows.length).toBe(6);

    const parsed = parseProductCsv(PRODUCT_CSV_SAMPLE, SAMPLE_CATEGORIES, SAMPLE_UNITS);
    expect(parsed.errors).toEqual([]);
    expect(parsed.validRows).toHaveLength(5);
    expect(parsed.validRows[0].name_en).toBe('Country Tomato');
    expect(parsed.validRows[0].aliases).toEqual([
      'Thakkali',
      'Thakali',
      'Nattu Thakkali',
      'தக்காளி',
    ]);
    expect(parsed.validRows[0].initial_stock).toBe(25);
  });

  it('rejects invalid categories and non-positive prices cleanly', () => {
    const badCsv = [
      'name_en,category,unit,purchase_price,selling_price,opening_stock',
      '"Bad Fruit","Fruits","kg",20,30,5',
      '"No Price Onion","Vegetables","kg",10,0,5',
    ].join('\n');

    const result = parseProductCsv(badCsv, SAMPLE_CATEGORIES, SAMPLE_UNITS);
    expect(result.validRows).toHaveLength(0);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].message).toMatch(/unknown category "Fruits"/i);
    expect(result.errors[1].message).toMatch(/selling price must be greater than 0/i);
  });

  it('parses bulk stock updates by name/SKU and sets signed quantity changes', () => {
    const parsed = parseStockCsv(STOCK_CSV_SAMPLE, SAMPLE_CATALOG);
    expect(parsed.errors).toEqual([]);
    expect(parsed.validRows).toHaveLength(4);
    expect(parsed.validRows[0].quantityChange).toBe(15);
    expect(parsed.validRows[3].transactionType).toBe('damage');
    expect(parsed.validRows[3].quantityChange).toBe(-2);
  });
});

describe('Bill-wise & Customer-wise Debt & Credit Manager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'owner-1' },
      profile: { id: 'owner-1', full_name: 'Pandian Owner', is_active: true },
      roleSlug: 'owner',
      permissions: ['credit.manage', 'credit.view'],
      loading: false,
      isConfigured: true,
      isStaffUser: true,
      hasPermission: () => true,
      refreshProfile: vi.fn(),
      signOut: vi.fn(),
    });
    mockFetchCustomers.mockResolvedValue([
      {
        id: 'cust-1',
        full_name: 'Ramesh Sivakasi',
        phone: '9876500001',
        pending_credit: 350,
        loyalty_points: 0,
        total_spent: 1500,
        credit_limit: 5000,
        is_active: true,
      },
    ]);
    mockFetchCustomerCreditBalances.mockResolvedValue({ 'cust-1': 350 });
    mockFetchDebtSales.mockResolvedValue([
      {
        id: 'sale-1',
        invoice_number: 'PS-INV-001',
        idempotency_key: 'k1',
        customer_id: 'cust-1',
        cashier_id: 'owner-1',
        subtotal: 500,
        discount_amount: 0,
        discount_reason: '',
        tax_amount: 0,
        total_amount: 500,
        paid_amount: 300,
        credit_amount: 200,
        credit_settled_amount: 0,
        remaining_credit: 200,
        payment_status: 'partial',
        payment_summary: [{ method: 'cash', amount: 300 }],
        status: 'completed',
        notes: '',
        sale_date: '2026-12-08T10:00:00Z',
        customer: { id: 'cust-1', full_name: 'Ramesh Sivakasi', phone: '9876500001' },
      },
      {
        id: 'sale-2',
        invoice_number: 'PS-INV-002',
        idempotency_key: 'k2',
        customer_id: 'cust-1',
        cashier_id: 'owner-1',
        subtotal: 250,
        discount_amount: 0,
        discount_reason: '',
        tax_amount: 0,
        total_amount: 250,
        paid_amount: 0,
        credit_amount: 250,
        credit_settled_amount: 100,
        remaining_credit: 150,
        payment_status: 'partial',
        payment_summary: [],
        status: 'completed',
        notes: '',
        sale_date: '2026-12-09T09:00:00Z',
        customer: { id: 'cust-1', full_name: 'Ramesh Sivakasi', phone: '9876500001' },
      },
    ]);
    mockFetchCustomerCreditHistory.mockResolvedValue([]);
    mockRecordCreditPayment.mockResolvedValue({
      balance_after: 150,
      settled_bills: [{ sale_id: 'sale-1', invoice_number: 'PS-INV-001', amount: 200 }],
    });
  });

  it('displays customer-wise debt vs credited totals and settles a specific bill', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <CreditUdharPage />
        </ToastProvider>
      </MemoryRouter>
    );

    // Store KPIs & customer summary appear
    expect(await screen.findByText('₹450')).toBeInTheDocument();
    expect(screen.getByText('₹100')).toBeInTheDocument();
    expect(screen.getAllByText(/₹350/).length).toBeGreaterThanOrEqual(1);

    // Switch to Bill-wise Debt Manager view
    fireEvent.click(screen.getByRole('button', { name: /bill-wise debt manager \(2 open\)/i }));

    expect(await screen.findByText('PS-INV-001')).toBeInTheDocument();
    expect(screen.getByText('PS-INV-002')).toBeInTheDocument();

    // Settle first bill directly
    const settleButtons = screen.getAllByRole('button', { name: /pay \/ credit/i });
    fireEvent.click(settleButtons[0]);

    expect(await screen.findByText(/credit payment — ramesh sivakasi/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Credit Payment' }));

    await waitFor(() => {
      expect(mockRecordCreditPayment).toHaveBeenCalledTimes(1);
    });
    expect(mockRecordCreditPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        customerId: 'cust-1',
        saleId: 'sale-1',
        amount: 200,
        paymentMethod: 'cash',
      })
    );
  });
});
