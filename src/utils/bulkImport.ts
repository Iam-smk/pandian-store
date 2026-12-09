import type { Category, ProductSearchItem, ProductUnit } from '@/types/database';

export type StockCsvTransactionType =
  | 'opening'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'damage'
  | 'wastage';

export interface ParsedProductCsvRow {
  rowNumber: number;
  name_en: string;
  name_ta: string;
  category_id: string;
  category_name: string;
  selling_unit_id: string;
  stock_unit_id: string;
  unit_code: string;
  purchase_price: number;
  selling_price: number;
  mrp: number | null;
  initial_stock: number;
  min_stock_level: number;
  sku?: string;
  barcode?: string;
  aliases: string[];
  allow_decimal_qty: boolean;
  is_visible_online: boolean;
  image_url?: string | null;
}

export interface ParsedStockCsvRow {
  rowNumber: number;
  product: ProductSearchItem;
  transactionType: StockCsvTransactionType;
  quantityChange: number;
  reason: string;
}

export interface CsvRowError {
  rowNumber: number;
  identifier?: string;
  message: string;
}

export const PRODUCT_CSV_SAMPLE = [
  'name_en,name_ta,category,unit,purchase_price,selling_price,mrp,opening_stock,min_stock_level,sku,barcode,aliases,allow_decimal_qty,is_visible_online',
  '"Country Tomato","நாட்டு தக்காளி","Vegetables","kg",30,42,48,25,5,"VEG-TOM-01","8901001001","Thakkali, Thakali, Nattu Thakkali, தக்காளி",true,true',
  '"Small Onion (Shallots)","சின்ன வெங்காயம்","Vegetables","kg",48,65,72,18,5,"VEG-ONI-02","8901001002","Sambar Vengayam, Chinna Vengayam, Vengayam",true,true',
  '"Ponni Boiled Rice","பொன்னி புழுங்கல் அரிசி","Rice & Grains","kg",54,64,70,100,20,"RIC-PON-01","8901002001","Ponni Arisi, Arisi, புழுங்கல் அரிசி",true,true',
  '"Toor Dal (Premium)","துவரம் பருப்பு","Dals & Pulses","kg",132,158,168,30,8,"DAL-TOO-01","8901003001","Thuvaram Paruppu, Paruppu, Toor Dhal",true,true',
  '"Hamam Bath Soap 100g","ஹமாம் சோப்பு 100கி","Personal Care","piece",28,35,36,48,10,"PER-SOP-01","8901005001","Soap, Kuliyal Soap, சோப்பு",false,true',
].join('\n');

export const STOCK_CSV_SAMPLE = [
  'identifier,transaction_type,quantity,reason',
  '"Country Tomato","adjustment_in",15,"Morning vegetable arrival"',
  '"Ponni Boiled Rice","adjustment_in",50,"Wholesale rice bag delivery"',
  '"Toor Dal (Premium)","opening",35,"Opening stock verification"',
  '"Hamam Bath Soap 100g","damage",2,"Damaged wrapper during unpacking"',
].join('\n');

/**
 * Parse RFC-4180 CSV text into trimmed rows, preserving quoted commas and escaped double quotes.
 */
export function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((value) => value.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function normalizeLookup(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (!value) return fallback;
  const v = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(v)) return true;
  if (['false', '0', 'no', 'n'].includes(v)) return false;
  return fallback;
}

function parseNumber(value: string | undefined): number | null {
  if (!value || !value.trim()) return null;
  const num = Number(value.trim());
  return Number.isFinite(num) ? num : Number.NaN;
}

function findCategory(rawCategory: string, categories: Category[]): Category | undefined {
  const target = normalizeLookup(rawCategory);
  return categories.find(
    (c) =>
      normalizeLookup(c.id) === target ||
      normalizeLookup(c.name_en) === target ||
      normalizeLookup(c.name_ta) === target
  );
}

const UNIT_SYNONYMS: Record<string, string> = {
  pcs: 'piece',
  pc: 'piece',
  nos: 'piece',
  no: 'piece',
  pkt: 'packet',
  pack: 'packet',
  ltr: 'l',
  litre: 'l',
  liter: 'l',
  kilogram: 'kg',
  kilograms: 'kg',
  gram: 'g',
  grams: 'g',
  millilitre: 'ml',
  milliliter: 'ml',
  doz: 'dozen',
};

function findUnit(rawUnit: string, units: ProductUnit[]): ProductUnit | undefined {
  const raw = normalizeLookup(rawUnit);
  const canonical = UNIT_SYNONYMS[raw] ?? raw;
  return units.find(
    (u) =>
      normalizeLookup(u.id) === canonical ||
      normalizeLookup(u.code) === canonical ||
      normalizeLookup(u.name_en) === canonical ||
      normalizeLookup(u.name_ta) === canonical
  );
}

/**
 * Validate and map Product + Opening Stock CSV rows into `saveProduct` payloads.
 */
export function parseProductCsv(
  csvText: string,
  categories: Category[],
  units: ProductUnit[]
): { validRows: ParsedProductCsvRow[]; errors: CsvRowError[] } {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, message: 'CSV must include a header row and at least one product row.' }],
    };
  }

  const headers = rows[0].map(normalizeHeader);
  const getCell = (cells: string[], ...names: string[]): string => {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx >= 0 && cells[idx] !== undefined) return cells[idx].trim();
    }
    return '';
  };

  const validRows: ParsedProductCsvRow[] = [];
  const errors: CsvRowError[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const cells = rows[i];
    const rowNumber = i + 1;
    const nameEn = getCell(cells, 'name_en', 'product_name', 'name', 'english_name');
    const nameTa = getCell(cells, 'name_ta', 'tamil_name', 'tamil') || nameEn;
    const rawCategory = getCell(cells, 'category', 'category_name', 'category_id');
    const rawUnit = getCell(cells, 'unit', 'selling_unit', 'unit_code') || 'kg';

    if (!nameEn) {
      errors.push({ rowNumber, message: 'Missing product name (name_en).' });
      continue;
    }

    const category = rawCategory
      ? findCategory(rawCategory, categories)
      : categories[0];

    if (!category) {
      errors.push({
        rowNumber,
        identifier: nameEn,
        message: `Unknown category "${rawCategory}". Create the category first or match an existing category name.`,
      });
      continue;
    }

    const unit = findUnit(rawUnit, units);
    if (!unit) {
      errors.push({
        rowNumber,
        identifier: nameEn,
        message: `Unknown unit "${rawUnit}". Use kg, g, L, ml, piece, packet, box, bundle, or dozen.`,
      });
      continue;
    }

    const purchaseRaw = parseNumber(getCell(cells, 'purchase_price', 'cost_price', 'cost'));
    const sellingRaw = parseNumber(getCell(cells, 'selling_price', 'price', 'rate'));
    const mrpRaw = parseNumber(getCell(cells, 'mrp'));
    const openingStockRaw = parseNumber(getCell(cells, 'opening_stock', 'stock', 'current_stock', 'qty', 'quantity'));
    const minStockRaw = parseNumber(getCell(cells, 'min_stock_level', 'min_stock', 'reorder_level'));

    const purchasePrice = purchaseRaw === null ? 0 : purchaseRaw;
    const sellingPrice = sellingRaw === null ? Number.NaN : sellingRaw;
    const initialStock = openingStockRaw === null ? 0 : openingStockRaw;
    const minStockLevel = minStockRaw === null ? 5 : minStockRaw;

    if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
      errors.push({ rowNumber, identifier: nameEn, message: 'Selling price must be greater than 0.' });
      continue;
    }
    if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
      errors.push({ rowNumber, identifier: nameEn, message: 'Purchase price cannot be negative.' });
      continue;
    }
    if (!Number.isFinite(initialStock) || initialStock < 0) {
      errors.push({ rowNumber, identifier: nameEn, message: 'Opening stock cannot be negative.' });
      continue;
    }
    if (!Number.isFinite(minStockLevel) || minStockLevel < 0) {
      errors.push({ rowNumber, identifier: nameEn, message: 'Minimum stock level cannot be negative.' });
      continue;
    }
    if (mrpRaw !== null && (!Number.isFinite(mrpRaw) || mrpRaw < 0)) {
      errors.push({ rowNumber, identifier: nameEn, message: 'MRP must be a positive number.' });
      continue;
    }

    const aliasesRaw = getCell(cells, 'aliases', 'tanglish_aliases', 'tags');
    const aliases = aliasesRaw
      ? aliasesRaw
          .split(/[,|;]+/)
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

    const sku = getCell(cells, 'sku') || undefined;
    const barcode = getCell(cells, 'barcode') || undefined;
    const imageUrl = getCell(cells, 'image_url', 'image') || undefined;

    validRows.push({
      rowNumber,
      name_en: nameEn,
      name_ta: nameTa,
      category_id: category.id,
      category_name: category.name_en,
      selling_unit_id: unit.id,
      stock_unit_id: unit.id,
      unit_code: unit.code,
      purchase_price: Number(purchasePrice.toFixed(2)),
      selling_price: Number(sellingPrice.toFixed(2)),
      mrp: mrpRaw !== null ? Number(mrpRaw.toFixed(2)) : null,
      initial_stock: Number(initialStock.toFixed(3)),
      min_stock_level: Number(minStockLevel.toFixed(3)),
      sku,
      barcode,
      aliases,
      allow_decimal_qty: parseBool(getCell(cells, 'allow_decimal_qty', 'decimal'), unit.allow_decimal),
      is_visible_online: parseBool(getCell(cells, 'is_visible_online', 'online_visible'), true),
      image_url: imageUrl ?? null,
    });
  }

  return { validRows, errors };
}

const VALID_TX_TYPES = new Set<StockCsvTransactionType>([
  'opening',
  'adjustment_in',
  'adjustment_out',
  'damage',
  'wastage',
]);

/**
 * Validate and map Bulk Stock-In / Adjustment CSV rows against existing catalog products.
 */
export function parseStockCsv(
  csvText: string,
  products: ProductSearchItem[]
): { validRows: ParsedStockCsvRow[]; errors: CsvRowError[] } {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      validRows: [],
      errors: [{ rowNumber: 1, message: 'CSV must include a header row and at least one stock update row.' }],
    };
  }

  const headers = rows[0].map(normalizeHeader);
  const getCell = (cells: string[], ...names: string[]): string => {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx >= 0 && cells[idx] !== undefined) return cells[idx].trim();
    }
    return '';
  };

  const validRows: ParsedStockCsvRow[] = [];
  const errors: CsvRowError[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const cells = rows[i];
    const rowNumber = i + 1;
    const identifier = getCell(cells, 'identifier', 'sku', 'barcode', 'product_name', 'name_en', 'product_id');
    if (!identifier) {
      errors.push({ rowNumber, message: 'Missing product identifier (name, SKU, or barcode).' });
      continue;
    }

    const key = normalizeLookup(identifier);
    const product = products.find(
      (p) =>
        normalizeLookup(p.id) === key ||
        (p.sku && normalizeLookup(p.sku) === key) ||
        (p.barcode && normalizeLookup(p.barcode) === key) ||
        normalizeLookup(p.name_en) === key ||
        normalizeLookup(p.name_ta) === key
    );

    if (!product) {
      errors.push({
        rowNumber,
        identifier,
        message: `Product "${identifier}" not found. Add the product first or check spelling/SKU.`,
      });
      continue;
    }

    const rawType = (getCell(cells, 'transaction_type', 'type', 'action') || 'adjustment_in').toLowerCase();
    const mappedType: StockCsvTransactionType | undefined =
      rawType === 'stock_in' || rawType === 'in'
        ? 'adjustment_in'
        : rawType === 'stock_out' || rawType === 'out'
        ? 'adjustment_out'
        : VALID_TX_TYPES.has(rawType as StockCsvTransactionType)
        ? (rawType as StockCsvTransactionType)
        : undefined;

    if (!mappedType) {
      errors.push({
        rowNumber,
        identifier,
        message: `Invalid transaction_type "${rawType}". Use opening, adjustment_in, adjustment_out, damage, or wastage.`,
      });
      continue;
    }

    const qtyNum = parseNumber(getCell(cells, 'quantity', 'quantity_change', 'qty'));
    if (qtyNum === null || !Number.isFinite(qtyNum) || qtyNum === 0) {
      errors.push({ rowNumber, identifier, message: 'Quantity must be a non-zero number.' });
      continue;
    }

    const absQty = Math.abs(qtyNum);
    const quantityChange =
      mappedType === 'adjustment_out' || mappedType === 'damage' || mappedType === 'wastage'
        ? -absQty
        : absQty;

    const reason = getCell(cells, 'reason', 'notes', 'note') || 'Bulk CSV stock upload';

    validRows.push({
      rowNumber,
      product,
      transactionType: mappedType,
      quantityChange: Number(quantityChange.toFixed(3)),
      reason,
    });
  }

  return { validRows, errors };
}

export function downloadCsvFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
