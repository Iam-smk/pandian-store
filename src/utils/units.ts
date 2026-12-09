import type { UnitCode } from '@/types/database';
import { roundQty } from './currency';

export interface QuickQuantityPreset {
  label: string;
  sellingQty: number;
}

/**
 * Converts a quantity in selling units (e.g. 0.5 kg) into stock units (e.g. 500 g).
 */
export function toStockQuantity(sellingQty: number, unitConversionRatio: number): number {
  return roundQty(sellingQty * (unitConversionRatio || 1));
}

/**
 * Converts stock units (e.g. 45000 g) back to selling units (e.g. 45 kg).
 */
export function toSellingQuantity(stockQty: number, unitConversionRatio: number): number {
  const ratio = unitConversionRatio || 1;
  return roundQty(stockQty / ratio);
}

/**
 * Computes stock monetary value cleanly using purchase price per selling unit.
 */
export function calculateInventoryValue(
  physicalStock: number,
  unitConversionRatio: number,
  purchasePricePerSellingUnit: number | null | undefined
): number {
  if (!purchasePricePerSellingUnit) return 0;
  const sellingUnits = toSellingQuantity(physicalStock, unitConversionRatio);
  return Math.round(sellingUnits * purchasePricePerSellingUnit * 100) / 100;
}

/**
 * Formats stock quantity cleanly in both selling units and raw stock units when they differ.
 */
export function formatStockDisplay(
  stockQty: number,
  stockUnit: UnitCode,
  sellingUnit: UnitCode,
  conversionRatio: number
): string {
  if (stockUnit === sellingUnit || conversionRatio === 1) {
    return `${roundQty(stockQty)} ${stockUnit}`;
  }
  const inSelling = toSellingQuantity(stockQty, conversionRatio);
  return `${inSelling} ${sellingUnit} (${roundQty(stockQty)} ${stockUnit})`;
}

/**
 * Quick-tap presets for POS & customer mobile cards when selling weighted products.
 */
export function getQuickQuantityPresets(
  sellingUnit: UnitCode,
  allowDecimal: boolean
): QuickQuantityPreset[] {
  if (sellingUnit === 'kg' && allowDecimal) {
    return [
      { label: '100g', sellingQty: 0.1 },
      { label: '150g', sellingQty: 0.15 },
      { label: '250g', sellingQty: 0.25 },
      { label: '500g', sellingQty: 0.5 },
      { label: '750g', sellingQty: 0.75 },
      { label: '1 kg', sellingQty: 1 },
      { label: '1.5 kg', sellingQty: 1.5 },
      { label: '2 kg', sellingQty: 2 },
    ];
  }
  if (sellingUnit === 'l' && allowDecimal) {
    return [
      { label: '100ml', sellingQty: 0.1 },
      { label: '150ml', sellingQty: 0.15 },
      { label: '250ml', sellingQty: 0.25 },
      { label: '500ml', sellingQty: 0.5 },
      { label: '1 L', sellingQty: 1 },
      { label: '2 L', sellingQty: 2 },
    ];
  }
  return [
    { label: '1', sellingQty: 1 },
    { label: '2', sellingQty: 2 },
    { label: '3', sellingQty: 3 },
    { label: '5', sellingQty: 5 },
  ];
}

/**
 * Parses weight/volume shorthand strings like "150g", "250 gm", "1.5kg", "500ml", or plain numbers
 * and converts them into the product's configured selling unit (e.g. kg or l).
 */
export function parseUnitQuantityInput(
  rawInput: string,
  sellingUnit: UnitCode,
  defaultInputUnit: UnitCode = sellingUnit
): number | null {
  const cleaned = rawInput.trim().toLowerCase().replace(/\s+/g, '');
  if (!cleaned) return null;

  const match = cleaned.match(/^(\d+(?:\.\d+)?)(kg|kgs|g|gm|gms|l|ltr|litre|ml)?$/);
  if (!match) return null;

  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 0) return null;

  const rawUnit = match[2];
  const explicitUnit: UnitCode | null = rawUnit
    ? rawUnit.startsWith('kg')
      ? 'kg'
      : rawUnit.startsWith('g')
        ? 'g'
        : rawUnit === 'ml'
          ? 'ml'
          : 'l'
    : null;

  const effectiveUnit = explicitUnit ?? defaultInputUnit;

  if (sellingUnit === 'kg') {
    if (effectiveUnit === 'g') return roundQty(value / 1000);
    if (effectiveUnit === 'kg') return roundQty(value);
  }
  if (sellingUnit === 'g') {
    if (effectiveUnit === 'kg') return roundQty(value * 1000);
    if (effectiveUnit === 'g') return roundQty(value);
  }
  if (sellingUnit === 'l') {
    if (effectiveUnit === 'ml') return roundQty(value / 1000);
    if (effectiveUnit === 'l') return roundQty(value);
  }
  if (sellingUnit === 'ml') {
    if (effectiveUnit === 'l') return roundQty(value * 1000);
    if (effectiveUnit === 'ml') return roundQty(value);
  }

  return roundQty(value);
}

/**
 * Returns the sub-unit option (e.g. 'g' for 'kg', 'ml' for 'l') when applicable.
 */
export function getSubUnitCode(sellingUnit: UnitCode): 'g' | 'ml' | null {
  if (sellingUnit === 'kg') return 'g';
  if (sellingUnit === 'l') return 'ml';
  return null;
}

/**
 * Formats a selling-unit quantity nicely for POS display (e.g. 0.15 kg -> "150 g (0.15 kg)").
 */
export function formatCartQtySummary(qty: number, sellingUnit: UnitCode): string {
  const clean = roundQty(qty);
  if (sellingUnit === 'kg' && clean > 0 && clean < 1) {
    return `${roundQty(clean * 1000)} g (${clean} kg)`;
  }
  if (sellingUnit === 'l' && clean > 0 && clean < 1) {
    return `${roundQty(clean * 1000)} ml (${clean} L)`;
  }
  return `${clean} ${sellingUnit}`;
}
