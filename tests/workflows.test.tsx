import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { StoreSettingsProvider } from '@/contexts/StoreSettingsContext';
import { CartProvider } from '@/contexts/CartContext';
import { ProductCard } from '@/components/storefront/ProductCard';
import { CartPage } from '@/pages/checkout/CartPage';
import { LanguageSwitch } from '@/components/common/LanguageSwitch';
import { InvoiceReceiptModal } from '@/components/print/InvoiceReceiptModal';
import type { ProductSearchItem, Sale } from '@/types/database';

const TOMATO_PRODUCT: ProductSearchItem = {
  id: 'prod-1',
  category_id: 'cat-1',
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
  physical_stock: 20000,
  reserved_stock: 0,
  available_stock: 20000,
  image_url: null,
  is_active: true,
  is_visible_online: true,
  is_featured: true,
  allow_decimal_qty: true,
  track_inventory: true,
  tax_rate: 0,
  aliases: ['Tomato', 'Thakkali', 'தக்காளி'],
};

const OUT_OF_STOCK_SOAP: ProductSearchItem = {
  ...TOMATO_PRODUCT,
  id: 'prod-2',
  name_en: 'Herbal Bath Soap',
  name_ta: 'குளியல் சோப்பு',
  selling_unit_code: 'piece',
  stock_unit_code: 'piece',
  unit_conversion_ratio: 1,
  allow_decimal_qty: false,
  physical_stock: 0,
  available_stock: 0,
  selling_price: 38,
};

function renderWithProviders(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <LanguageProvider>
        <ToastProvider>
          <StoreSettingsProvider>
            <CartProvider>{ui}</CartProvider>
          </StoreSettingsProvider>
        </ToastProvider>
      </LanguageProvider>
    </MemoryRouter>
  );
}

describe('Storefront & Cart Interactive Workflows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('adds weighted 500g vegetable to cart and reflects accurate subtotal in CartPage', async () => {
    renderWithProviders(
      <>
        <ProductCard product={TOMATO_PRODUCT} />
        <CartPage />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: '500g' }));
    fireEvent.click(screen.getByRole('button', { name: /add to cart/i }));

    await waitFor(() => {
      expect(screen.getAllByText('₹20.00').length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText(/0.5 kg/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('allows typing manual decimal kg like 0.05 (50g) in both ProductCard and CartPage', async () => {
    localStorage.clear();
    renderWithProviders(
      <>
        <ProductCard product={TOMATO_PRODUCT} />
        <CartPage />
      </>
    );

    const cardInput = screen.getByLabelText('Quantity for Nattu Tomato');
    fireEvent.change(cardInput, { target: { value: '0.' } });
    expect(cardInput).toHaveValue('0.');
    fireEvent.change(cardInput, { target: { value: '0.05' } });
    expect(await screen.findByText(/50 g \(0.05 kg\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /add to cart/i }));
    const cartInput = await screen.findByLabelText('Cart quantity for Nattu Tomato');
    expect(cartInput).toHaveValue('0.05');
    expect(screen.getAllByText('₹2.00').length).toBeGreaterThanOrEqual(2);

    // Edit directly in CartPage to 0.15 kg (150g = ₹6.00)
    fireEvent.change(cartInput, { target: { value: '0.15' } });
    expect(await screen.findByText(/150 g \(0.15 kg\)/i)).toBeInTheDocument();
  });

  it('disables Add to Cart for out-of-stock products', () => {
    renderWithProviders(<ProductCard product={OUT_OF_STOCK_SOAP} />);
    const btn = screen.getByRole('button', { name: /out of stock/i });
    expect(btn).toBeDisabled();
  });

  it('switches UI seamlessly between English and Tamil', () => {
    renderWithProviders(
      <>
        <LanguageSwitch />
        <CartPage />
      </>
    );

    expect(screen.getByText('Your shopping basket is empty')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'தமிழ்' }));
    expect(screen.getByText('உங்கள் கூடை காலியாக உள்ளது')).toBeInTheDocument();
  });

  it('renders InvoiceReceiptModal with 80mm thermal and A4 views without invented GST', () => {
    const sampleSale: Sale = {
      id: 'sale-1',
      invoice_number: 'PS-INV-20261208-1001',
      idempotency_key: '11111111-1111-4111-8111-111111111111',
      customer_id: null,
      cashier_id: 'cashier-1',
      subtotal: 80,
      discount_amount: 5,
      discount_reason: 'Regular',
      tax_amount: 0,
      total_amount: 75,
      paid_amount: 75,
      credit_amount: 0,
      payment_status: 'paid',
      payment_summary: [{ method: 'upi', amount: 75 }],
      status: 'completed',
      notes: '',
      sale_date: '2026-12-08T10:30:00Z',
      sale_items: [
        {
          id: 'si-1',
          sale_id: 'sale-1',
          product_id: 'prod-1',
          product_name_snapshot: 'Nattu Tomato',
          unit_code_snapshot: 'kg',
          quantity: 2,
          stock_quantity_deducted: 2000,
          unit_price: 40,
          unit_cost_snapshot: 28,
          discount_amount: 0,
          tax_amount: 0,
          line_total: 80,
        },
      ],
    };

    renderWithProviders(
      <InvoiceReceiptModal open={true} onClose={() => {}} sale={sampleSale} />
    );

    expect(screen.getByText('Invoice PS-INV-20261208-1001')).toBeInTheDocument();
    expect(screen.getByText('Nattu Tomato')).toBeInTheDocument();
    expect(screen.getAllByText('₹75.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/GSTIN/i)).not.toBeInTheDocument();
  });
});
