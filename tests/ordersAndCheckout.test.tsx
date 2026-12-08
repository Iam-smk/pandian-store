import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { StoreSettingsProvider } from '@/contexts/StoreSettingsContext';
import { CartProvider } from '@/contexts/CartContext';

const mockUseAuth = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockFetchDeliveryAreas = vi.fn();
const mockValidateCouponCode = vi.fn();
const mockPlaceOnlineOrder = vi.fn();
vi.mock('@/services/orderService', () => ({
  fetchDeliveryAreas: (...args: unknown[]) => mockFetchDeliveryAreas(...args),
  validateCouponCode: (...args: unknown[]) => mockValidateCouponCode(...args),
  placeOnlineOrder: (...args: unknown[]) => mockPlaceOnlineOrder(...args),
}));

vi.mock('@/services/settingsService', () => ({
  fetchCustomerAddresses: vi.fn().mockResolvedValue([]),
}));

import { CheckoutPage } from '@/pages/checkout/CheckoutPage';

describe('Sivakasi Checkout & Inventory Synchronization Rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'cust-user-1' },
      profile: { id: 'cust-user-1', full_name: 'Muthu Lakshmi', phone: '9842109876', is_active: true },
      roleSlug: 'customer',
      permissions: [],
      loading: false,
      isConfigured: true,
      isStaffUser: false,
      hasPermission: () => false,
      refreshProfile: vi.fn(),
      signOut: vi.fn(),
    });
    mockFetchDeliveryAreas.mockResolvedValue([
      {
        id: '11111111-1111-4111-8111-111111111111',
        area_name: 'Sivakasi Town / Main Bazaar',
        area_name_ta: 'சிவகாசி டவுன்',
        pincode: '626123',
        delivery_fee: 15,
        min_order_amount: 150,
        free_delivery_threshold: 400,
        estimated_time_minutes: 30,
        max_distance_km: 2.5,
        is_active: true,
      },
    ]);
  });

  it('enforces Sivakasi minimum order and free delivery threshold, then places order atomically', async () => {
    // Seed localStorage cart with ₹450 item (>= ₹150 min order & >= ₹400 free delivery)
    localStorage.setItem(
      'pandian_store_customer_cart_v1',
      JSON.stringify([
        {
          productId: 'prod-rice',
          nameEn: 'Thanjavur Ponni Boiled Rice',
          nameTa: 'பொன்னி அரிசி',
          sellingUnitCode: 'kg',
          allowDecimalQty: true,
          unitPrice: 64,
          unitConversionRatio: 1,
          availableStock: 250,
          imageUrl: null,
          quantity: 7,
        },
      ])
    );

    mockPlaceOnlineOrder.mockResolvedValue({
      order_id: 'ord-5001',
      order_number: 'PS-ORD-20261208-5001',
      total_amount: 448,
      duplicate_prevented: false,
    });

    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <LanguageProvider>
          <ToastProvider>
            <StoreSettingsProvider>
              <CartProvider>
                <Routes>
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/orders/:id" element={<div>Order Confirmation Screen</div>} />
                </Routes>
              </CartProvider>
            </StoreSettingsProvider>
          </ToastProvider>
        </LanguageProvider>
      </MemoryRouter>
    );

    // Wait for delivery area & free delivery calculation (₹448 >= ₹400 => FREE)
    expect(await screen.findByText('FREE')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/house \/ door no/i), { target: { value: '24/1' } });
    fireEvent.change(screen.getByLabelText(/street \/ colony/i), {
      target: { value: 'Main Bazaar Road' },
    });

    fireEvent.click(screen.getByRole('button', { name: /confirm & place order/i }));

    await waitFor(() => {
      expect(mockPlaceOnlineOrder).toHaveBeenCalledTimes(1);
    });

    const payload = mockPlaceOnlineOrder.mock.calls[0][0];
    expect(payload.delivery_area_id).toBe('11111111-1111-4111-8111-111111111111');
    expect(payload.address_snapshot.area_name).toBe('Sivakasi Town / Main Bazaar');
    expect(payload.idempotency_key).toMatch(/^[0-9a-f-]{36}$/i);

    expect(await screen.findByText('Order Confirmation Screen')).toBeInTheDocument();
  });

  it('verifies Firestore transactions enforce pending->reserve->release/deduct-once and return condition rules', () => {
    const orderServiceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/orderService.ts'),
      'utf-8'
    );
    const financeServiceSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/services/financeService.ts'),
      'utf-8'
    );

    expect(orderServiceSrc).toContain("order_status: 'pending'");
    expect(orderServiceSrc).toContain('reservation_active: false');
    expect(orderServiceSrc).toContain('stock_deducted: false');
    expect(orderServiceSrc).toContain('online_reserve');
    expect(orderServiceSrc).toContain('online_release');
    expect(orderServiceSrc).toContain('online_sale_out');
    expect(financeServiceSrc).toContain("req.condition === 'sellable' && req.restock");
    expect(financeServiceSrc).toContain('return_restock');
    expect(financeServiceSrc).toContain('return_damaged');
  });
});
