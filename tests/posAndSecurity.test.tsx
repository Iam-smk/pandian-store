import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { StoreSettingsProvider } from '@/contexts/StoreSettingsContext';
import { ProtectedRoute } from '@/components/common/ProtectedRoute';

const mockUseAuth = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockSearchProducts = vi.fn();
const mockFetchCategories = vi.fn();
vi.mock('@/services/catalogService', () => ({
  searchProducts: (...args: unknown[]) => mockSearchProducts(...args),
  fetchCategories: (...args: unknown[]) => mockFetchCategories(...args),
}));

const mockCreatePosSale = vi.fn();
const mockFetchSaleById = vi.fn();
const mockSearchCustomersForPos = vi.fn();
const mockFetchRecentSales = vi.fn();
vi.mock('@/services/posService', () => ({
  createPosSale: (...args: unknown[]) => mockCreatePosSale(...args),
  fetchSaleById: (...args: unknown[]) => mockFetchSaleById(...args),
  searchCustomersForPos: (...args: unknown[]) => mockSearchCustomersForPos(...args),
  fetchRecentSales: (...args: unknown[]) => mockFetchRecentSales(...args),
  quickCreateCustomer: vi.fn(),
}));

import { PosBillingPage } from '@/pages/pos/PosBillingPage';

const SAMPLE_PRODUCTS = [
  {
    id: 'p-tomato',
    category_id: 'c-veg',
    category_name_en: 'Vegetables',
    category_name_ta: 'காய்கறிகள்',
    sku: 'VEG-001',
    barcode: '8901001001',
    name_en: 'Nattu Tomato',
    name_ta: 'நாட்டு தக்காளி',
    slug: 'nattu-tomato',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'g',
    unit_conversion_ratio: 1000,
    purchase_price: 28,
    selling_price: 40,
    mrp: 48,
    min_stock_level: 5000,
    physical_stock: 45000,
    reserved_stock: 0,
    available_stock: 45000,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: true,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Tomato', 'Thakkali', 'தக்காளி'],
  },
];

describe('POS Billing Workflow & Security Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'owner-1' },
      profile: { id: 'owner-1', full_name: 'Pandian Owner', is_active: true },
      roleSlug: 'owner',
      permissions: ['pos.create_bill', 'pos.apply_discount'],
      loading: false,
      isConfigured: true,
      isStaffUser: true,
      hasPermission: () => true,
      refreshProfile: vi.fn(),
      signOut: vi.fn(),
    });
    mockSearchProducts.mockResolvedValue(SAMPLE_PRODUCTS);
    mockFetchCategories.mockResolvedValue([
      {
        id: 'c-veg',
        name_en: 'Vegetables',
        name_ta: 'காய்கறிகள்',
        slug: 'vegetables',
        description: '',
        image_url: null,
        sort_order: 1,
        is_active: true,
        show_on_storefront: true,
      },
    ]);
    mockSearchCustomersForPos.mockResolvedValue([]);
    mockFetchRecentSales.mockResolvedValue([]);
  });

  it('completes a weighted Tanglish POS sale, applies discount, and prevents missing-customer Udhar', async () => {
    mockCreatePosSale.mockResolvedValue({
      sale_id: 'sale-99',
      invoice_number: 'PS-INV-20261208-1009',
      total_amount: 15,
      paid_amount: 15,
      credit_amount: 0,
      duplicate_prevented: false,
    });
    mockFetchSaleById.mockResolvedValue({
      id: 'sale-99',
      invoice_number: 'PS-INV-20261208-1009',
      idempotency_key: '11111111-1111-4111-8111-111111111111',
      customer_id: null,
      cashier_id: 'owner-1',
      subtotal: 20,
      discount_amount: 5,
      discount_reason: '',
      tax_amount: 0,
      total_amount: 15,
      paid_amount: 15,
      credit_amount: 0,
      payment_status: 'paid',
      payment_summary: [{ method: 'cash', amount: 15 }],
      status: 'completed',
      notes: '',
      sale_date: '2026-12-08T12:00:00Z',
      sale_items: [
        {
          id: 'si-1',
          sale_id: 'sale-99',
          product_id: 'p-tomato',
          product_name_snapshot: 'Nattu Tomato',
          unit_code_snapshot: 'kg',
          quantity: 0.5,
          stock_quantity_deducted: 500,
          unit_price: 40,
          unit_cost_snapshot: 28,
          discount_amount: 0,
          tax_amount: 0,
          line_total: 20,
        },
      ],
    });

    render(
      <MemoryRouter>
        <LanguageProvider>
          <ToastProvider>
            <StoreSettingsProvider>
              <PosBillingPage />
            </StoreSettingsProvider>
          </ToastProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    // Search using Tanglish
    const searchInput = await screen.findByLabelText('POS Product Search');
    fireEvent.change(searchInput, { target: { value: 'Thakkali' } });

    const tomatoTile = await screen.findByText('Nattu Tomato');
    fireEvent.click(tomatoTile);

    // Default decimal step adds 0.5 kg = ₹20.00
    expect(await screen.findByLabelText('Quantity for Nattu Tomato')).toHaveValue(0.5);

    // Apply ₹5 discount
    fireEvent.change(screen.getByLabelText('Discount amount'), { target: { value: '5' } });

    // Try Credit/Udhar without customer -> blocked cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Udhar' }));
    fireEvent.click(screen.getByRole('button', { name: /complete sale/i }));
    expect(
      await screen.findByText(/please select or create a customer for credit/i)
    ).toBeInTheDocument();
    expect(mockCreatePosSale).not.toHaveBeenCalled();

    // Switch back to Cash and complete sale
    fireEvent.click(screen.getByRole('button', { name: 'Cash' }));
    fireEvent.click(screen.getByRole('button', { name: /complete sale/i }));

    await waitFor(() => {
      expect(mockCreatePosSale).toHaveBeenCalledTimes(1);
    });
    const callArg = mockCreatePosSale.mock.calls[0][0];
    expect(callArg.idempotency_key).toMatch(/^[0-9a-f-]{36}$/i);
    expect(callArg.items).toEqual([{ product_id: 'p-tomato', quantity: 0.5 }]);
    expect(callArg.discount_amount).toBe(5);
    expect(callArg.payments).toEqual([{ method: 'cash', amount: 15 }]);

    // Invoice modal opens automatically for printing
    expect(await screen.findByText('Invoice PS-INV-20261208-1009')).toBeInTheDocument();
  });

  it('blocks delivery_staff from accessing owner/manager routes via ProtectedRoute', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'del-1' },
      profile: { id: 'del-1', full_name: 'Delivery Rider', is_active: true },
      roleSlug: 'delivery_staff',
      permissions: [],
      loading: false,
      isConfigured: true,
      isStaffUser: true,
      hasPermission: () => false,
      refreshProfile: vi.fn(),
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/admin/reports']}>
        <Routes>
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute allowedRoles={['owner', 'manager']}>
                <div>Secret Financial Reports</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText('Secret Financial Reports')).not.toBeInTheDocument();
    expect(screen.getByText('Access Restricted')).toBeInTheDocument();
  });

  it('never exposes Supabase or Firebase admin service keys in frontend source files', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry: fs.Dirent) =>
        entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]
      );

    for (const file of walk(srcDir)) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(content).not.toMatch(/SERVICE_ROLE|PRIVATE_KEY|FIREBASE_ADMIN/i);
      expect(content).not.toMatch(/@supabase\/supabase-js/i);
    }
  });

  it('verifies Firestore Security Rules enforce role isolation and protect product_costs & orders', () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf-8'
    );
    expect(rules).toContain("match /product_costs/{productId}");
    expect(rules).toContain("request.resource.data.role == 'customer'");
    expect(rules).toContain("resource.data.delivery_assignment.delivery_staff_id == request.auth.uid");
    expect(rules).toContain("match /inventory_transactions/{txId}");
    expect(rules).toContain("allow update, delete: if false;");
  });
});
