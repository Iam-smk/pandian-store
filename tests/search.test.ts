import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  filterAndRankProducts,
  normalizeSearchText,
  normalizeTanglishPhonetic,
} from '@/utils/search';
import type { ProductSearchItem } from '@/types/database';

const SAMPLE_CATALOG: ProductSearchItem[] = [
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
    selling_price: 38,
    mrp: 45,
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
    aliases: ['Tomato', 'தக்காளி', 'Thakkali', 'Thakali', 'Thakkalli'],
  },
  {
    id: 'p-onion',
    category_id: 'c-veg',
    category_name_en: 'Vegetables',
    category_name_ta: 'காய்கறிகள்',
    sku: 'VEG-002',
    barcode: '8901001002',
    name_en: 'Big Onion (Bellary)',
    name_ta: 'பெரிய வெங்காயம்',
    slug: 'bellary-onion',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'g',
    unit_conversion_ratio: 1000,
    purchase_price: 32,
    selling_price: 44,
    mrp: 52,
    min_stock_level: 8000,
    physical_stock: 60000,
    reserved_stock: 0,
    available_stock: 60000,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: true,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Onion', 'Vengayam', 'Venkayam', 'வெங்காயம்'],
  },
  {
    id: 'p-potato',
    category_id: 'c-veg',
    category_name_en: 'Vegetables',
    category_name_ta: 'காய்கறிகள்',
    sku: 'VEG-004',
    barcode: '8901001004',
    name_en: 'Potato',
    name_ta: 'உருளைக்கிழங்கு',
    slug: 'potato',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'g',
    unit_conversion_ratio: 1000,
    purchase_price: 30,
    selling_price: 42,
    mrp: 48,
    min_stock_level: 5000,
    physical_stock: 40000,
    reserved_stock: 0,
    available_stock: 40000,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: true,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Urulai', 'Urulaikizhangu', 'உருளைக்கிழங்கு'],
  },
  {
    id: 'p-rice',
    category_id: 'c-rice',
    category_name_en: 'Rice & Grains',
    category_name_ta: 'அரிசி & தானியங்கள்',
    sku: 'RIC-001',
    barcode: '8901002001',
    name_en: 'Thanjavur Ponni Boiled Rice',
    name_ta: 'தஞ்சாவூர் பொன்னி புழுங்கல் அரிசி',
    slug: 'ponni-boiled-rice',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'kg',
    unit_conversion_ratio: 1,
    purchase_price: 52,
    selling_price: 64,
    mrp: 72,
    min_stock_level: 25,
    physical_stock: 250,
    reserved_stock: 0,
    available_stock: 250,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: true,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Rice', 'Arisi', 'Ponni Arisi', 'அரிசி'],
  },
  {
    id: 'p-toor',
    category_id: 'c-dal',
    category_name_en: 'Dals & Pulses',
    category_name_ta: 'பருப்பு வகைகள்',
    sku: 'DAL-001',
    barcode: '8901003001',
    name_en: 'Premium Toor Dal',
    name_ta: 'துவரம் பருப்பு',
    slug: 'toor-dal',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'g',
    unit_conversion_ratio: 1000,
    purchase_price: 132,
    selling_price: 162,
    mrp: 180,
    min_stock_level: 10000,
    physical_stock: 75000,
    reserved_stock: 0,
    available_stock: 75000,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: true,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Toor Dal', 'Thuvaram Paruppu', 'துவரம் பருப்பு'],
  },
  {
    id: 'p-jeera',
    category_id: 'c-spice',
    category_name_en: 'Spices & Masalas',
    category_name_ta: 'மசாலா & நறுமணப் பொருட்கள்',
    sku: 'SPC-004',
    barcode: '8901004004',
    name_en: 'Cumin Seeds (Jeera)',
    name_ta: 'சீரகம்',
    slug: 'jeera-cumin',
    description_en: '',
    description_ta: '',
    selling_unit_code: 'kg',
    selling_unit_name_en: 'Kilogram',
    selling_unit_name_ta: 'கிலோ',
    stock_unit_code: 'g',
    unit_conversion_ratio: 1000,
    purchase_price: 320,
    selling_price: 420,
    mrp: 460,
    min_stock_level: 2000,
    physical_stock: 12000,
    reserved_stock: 0,
    available_stock: 12000,
    image_url: null,
    is_active: true,
    is_visible_online: true,
    is_featured: false,
    allow_decimal_qty: true,
    track_inventory: true,
    tax_rate: 0,
    aliases: ['Jeera', 'Cumin', 'Seeragam', 'சீரகம்'],
  },
];

describe('English, Tamil & Tanglish Multilingual Search', () => {
  it('matches English, Tamil, and fuzzy Tanglish variations for Tomato', () => {
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Tomato')[0]?.id).toBe('p-tomato');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'தக்காளி')[0]?.id).toBe('p-tomato');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Thakkali')[0]?.id).toBe('p-tomato');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Thakali')[0]?.id).toBe('p-tomato');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Thakkalli')[0]?.id).toBe('p-tomato');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'thakaali')[0]?.id).toBe('p-tomato');
  });

  it('matches Onion, Potato, Rice, Toor Dal, and Jeera across EN / TA / Tanglish', () => {
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Vengayam')[0]?.id).toBe('p-onion');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'வெங்காயம்')[0]?.id).toBe('p-onion');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Urulai')[0]?.id).toBe('p-potato');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'உருளைக்கிழங்கு')[0]?.id).toBe('p-potato');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Arisi')[0]?.id).toBe('p-rice');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'அரிசி')[0]?.id).toBe('p-rice');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Thuvaram Paruppu')[0]?.id).toBe('p-toor');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'துவரம் பருப்பு')[0]?.id).toBe('p-toor');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'Seeragam')[0]?.id).toBe('p-jeera');
    expect(filterAndRankProducts(SAMPLE_CATALOG, 'சீரகம்')[0]?.id).toBe('p-jeera');
  });

  it('matches exact barcode immediately', () => {
    expect(filterAndRankProducts(SAMPLE_CATALOG, '8901003001')[0]?.id).toBe('p-toor');
  });

  it('normalizes Tanglish phonetic variants consistently', () => {
    expect(normalizeTanglishPhonetic('Thakkali')).toBe(normalizeTanglishPhonetic('Thakkalli'));
    expect(normalizeSearchText('  தக்காளி!  ')).toBe('தக்காளி');
  });

  it('ensures seedService.ts contains NO fruits category or fruit products', () => {
    const seedPath = path.resolve(process.cwd(), 'src/services/seedService.ts');
    const seedCode = fs
      .readFileSync(seedPath, 'utf-8')
      .replace(/\/\/.*$/gm, '')
      .toLowerCase();
    expect(seedCode).not.toMatch(/\bfruits?\b/);
    expect(seedCode).not.toMatch(/\bapple\b|\bbanana\b|\bmango\b|\borange\b|\bgrapes\b/);
  });
});
