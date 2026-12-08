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
