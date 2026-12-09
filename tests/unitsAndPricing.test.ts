import { describe, it, expect } from 'vitest';
import {
  calculateInventoryValue,
  formatCartQtySummary,
  formatStockDisplay,
  getQuickQuantityPresets,
  parseUnitQuantityInput,
  toSellingQuantity,
  toStockQuantity,
} from '@/utils/units';
import { formatINR, formatINRExact, roundMoney, roundQty } from '@/utils/currency';
import {
  addressFormSchema,
  deliveryAreaSchema,
  stockAdjustmentSchema,
} from '@/utils/validation';
import {
  isValidIndianMobile,
  normalizeIndianPhone,
  resolveAuthEmail,
} from '@/utils/authIdentifier';

describe('Unit Conversions, Inventory Valuation & Currency Precision', () => {
  it('converts fractional kg sales into exact gram stock deductions', () => {
    expect(toStockQuantity(0.5, 1000)).toBe(500);
    expect(toStockQuantity(1.25, 1000)).toBe(1250);
    expect(toSellingQuantity(45000, 1000)).toBe(45);
    expect(formatStockDisplay(45000, 'g', 'kg', 1000)).toBe('45 kg (45000 g)');
  });

  it('avoids floating point drift in money and quantity rounding', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundQty(0.15 + 0.35)).toBe(0.5);
    expect(formatINR(1250)).toBe('₹1,250');
    expect(formatINRExact(1250.5)).toBe('₹1,250.50');
  });

  it('computes inventory valuation accurately across unit conversions', () => {
    // 45000 g stored, conversion = 1000 g/kg, purchase price = ₹28/kg => 45 * 28 = ₹1,260
    expect(calculateInventoryValue(45000, 1000, 28)).toBe(1260);
    expect(calculateInventoryValue(45000, 1000, null)).toBe(0);
  });

  it('returns quick-tap presets for decimal weight units', () => {
    const kgPresets = getQuickQuantityPresets('kg', true);
    expect(kgPresets.map((p) => p.label)).toContain('150g');
    expect(kgPresets.map((p) => p.label)).toContain('500g');
    expect(kgPresets.find((p) => p.label === '150g')?.sellingQty).toBe(0.15);
    expect(kgPresets.find((p) => p.label === '500g')?.sellingQty).toBe(0.5);
  });

  it('parses shorthand gram and ml inputs like 150g into default kg/l units', () => {
    expect(parseUnitQuantityInput('150g', 'kg')).toBe(0.15);
    expect(parseUnitQuantityInput('150 gm', 'kg')).toBe(0.15);
    expect(parseUnitQuantityInput('1.25kg', 'kg')).toBe(1.25);
    expect(parseUnitQuantityInput('250ml', 'l')).toBe(0.25);
    expect(parseUnitQuantityInput('150', 'kg', 'g')).toBe(0.15);
    expect(formatCartQtySummary(0.15, 'kg')).toBe('150 g (0.15 kg)');
  });
});

describe('Zod Business Validations', () => {
  it('requires mandatory reason for manual stock adjustment', () => {
    const fail = stockAdjustmentSchema.safeParse({
      product_id: '11111111-1111-4111-8111-111111111111',
      transaction_type: 'wastage',
      quantity_change: 500,
      reason: 'ok',
    });
    expect(fail.success).toBe(false);

    const pass = stockAdjustmentSchema.safeParse({
      product_id: '11111111-1111-4111-8111-111111111111',
      transaction_type: 'wastage',
      quantity_change: 500,
      reason: 'Spoiled tomatoes removed during morning sorting',
    });
    expect(pass.success).toBe(true);
  });

  it('validates Indian mobile numbers and Sivakasi delivery areas cleanly', () => {
    const addr = addressFormSchema.safeParse({
      label: 'Home',
      recipient_name: 'Karthik',
      phone: '9842112345',
      house_number: '12A',
      street: 'Bazaar Street',
      area_id: '11111111-1111-4111-8111-111111111111',
      landmark: 'Near Clock Tower',
    });
    expect(addr.success).toBe(true);

    const badPin = deliveryAreaSchema.safeParse({
      area_name: 'Thiruthangal',
      pincode: '6261',
      delivery_fee: 25,
      min_order_amount: 150,
      free_delivery_threshold: 500,
      estimated_time_minutes: 40,
      max_distance_km: 5,
    });
    expect(badPin.success).toBe(false);
  });

  it('normalizes 10-digit Indian phone numbers for phone-only auth without requiring email', () => {
    expect(normalizeIndianPhone('+91 98421 12345')).toBe('9842112345');
    expect(isValidIndianMobile('9842112345')).toBe(true);
    expect(isValidIndianMobile('1234567890')).toBe(false);

    const phoneRes = resolveAuthEmail('9842112345');
    expect(phoneRes.isPhoneLogin).toBe(true);
    expect(phoneRes.normalizedPhone).toBe('9842112345');
    expect(phoneRes.authEmail).toBe('919842112345@phone.pandianstore.app');

    const emailRes = resolveAuthEmail('Owner@PandianStore.in');
    expect(emailRes.isPhoneLogin).toBe(false);
    expect(emailRes.authEmail).toBe('owner@pandianstore.in');
  });
});
