import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { requireAuth, requireDb } from '@/lib/firebase';
import { compressImageToDataUrl } from '@/utils/imageStorage';
import { filterAndRankProducts } from '@/utils/search';
import { DEFAULT_UNITS } from '@/services/seedService';
import type { Category, ProductSearchItem, ProductUnit, UnitCode } from '@/types/database';

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function searchProducts(params: {
  query?: string;
  categoryId?: string | null;
  onlineOnly?: boolean;
  limit?: number;
  includeCosts?: boolean;
}): Promise<ProductSearchItem[]> {
  const db = requireDb();
  const snap = await getDocs(
    params.onlineOnly
      ? query(
          collection(db, 'products'),
          where('is_active', '==', true),
          where('is_visible_online', '==', true)
        )
      : collection(db, 'products')
  );

  let costsMap: Record<string, number> = {};
  if (params.includeCosts) {
    try {
      const costsSnap = await getDocs(collection(db, 'product_costs'));
      costsSnap.forEach((d) => {
        costsMap[d.id] = Number((d.data() as { purchase_price?: number }).purchase_price ?? 0);
      });
    } catch {
      // Non-authorized roles (e.g. customers, billing_staff) cannot read product_costs
    }
  }

  const all: ProductSearchItem[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, unknown>;
    if (d.soft_deleted_at) return;
    if (params.onlineOnly && (!d.is_active || !d.is_visible_online)) return;

    all.push({
      id: docSnap.id,
      category_id: String(d.category_id ?? ''),
      category_name_en: String(d.category_name_en ?? ''),
      category_name_ta: String(d.category_name_ta ?? ''),
      sku: (d.sku as string | null) ?? null,
      barcode: (d.barcode as string | null) ?? null,
      name_en: String(d.name_en ?? ''),
      name_ta: String(d.name_ta ?? ''),
      slug: String(d.slug ?? ''),
      description_en: String(d.description_en ?? ''),
      description_ta: String(d.description_ta ?? ''),
      selling_unit_code: (d.selling_unit_code as UnitCode) ?? 'piece',
      selling_unit_name_en: String(d.selling_unit_name_en ?? d.selling_unit_code ?? 'Piece'),
      selling_unit_name_ta: String(d.selling_unit_name_ta ?? ''),
      stock_unit_code: (d.stock_unit_code as UnitCode) ?? 'piece',
      unit_conversion_ratio: Number(d.unit_conversion_ratio ?? 1),
      purchase_price:
        costsMap[docSnap.id] !== undefined ? costsMap[docSnap.id] : null,
      selling_price: Number(d.selling_price ?? 0),
      mrp: d.mrp !== undefined && d.mrp !== null ? Number(d.mrp) : null,
      min_stock_level: Number(d.min_stock_level ?? 0),
      physical_stock: Number(d.physical_stock ?? 0),
      reserved_stock: Number(d.reserved_stock ?? 0),
      available_stock: Math.max(
        0,
        Number(d.physical_stock ?? 0) - Number(d.reserved_stock ?? 0)
      ),
      image_url: (d.image_url as string | null) ?? null,
      is_active: Boolean(d.is_active ?? true),
      is_visible_online: Boolean(d.is_visible_online ?? true),
      is_featured: Boolean(d.is_featured ?? false),
      allow_decimal_qty: Boolean(d.allow_decimal_qty ?? false),
      track_inventory: Boolean(d.track_inventory ?? true),
      tax_rate: Number(d.tax_rate ?? 0),
      aliases: Array.isArray(d.aliases) ? (d.aliases as string[]) : [],
    });
  });

  const ranked = filterAndRankProducts(all, params.query ?? '', params.categoryId ?? null);
  return ranked.slice(0, params.limit ?? 150);
}

export async function fetchCategories(onlineOnly = false): Promise<Category[]> {
  const db = requireDb();
  const snap = await getDocs(
    onlineOnly
      ? query(
          collection(db, 'categories'),
          where('is_active', '==', true),
          where('show_on_storefront', '==', true)
        )
      : query(collection(db, 'categories'), orderBy('sort_order', 'asc'))
  );
  const list: Category[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Omit<Category, 'id'>;
    if (onlineOnly && (!d.is_active || !d.show_on_storefront)) return;
    list.push({ id: docSnap.id, ...d });
  });
  return list.sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
}

export async function fetchProductUnits(): Promise<ProductUnit[]> {
  const db = requireDb();
  const snap = await getDocs(collection(db, 'product_units'));
  if (snap.empty) {
    return DEFAULT_UNITS.map((u) => ({ ...u })) as unknown as ProductUnit[];
  }
  const units: ProductUnit[] = [];
  snap.forEach((docSnap) => {
    units.push({ id: docSnap.id, ...(docSnap.data() as Omit<ProductUnit, 'id'>) });
  });
  return units.sort((a, b) => a.code.localeCompare(b.code));
}

export async function uploadProductImage(file: File, _productSlug: string): Promise<string> {
  return compressImageToDataUrl(file);
}

export interface SaveProductInput {
  id?: string;
  category_id: string;
  sku?: string;
  barcode?: string;
  name_en: string;
  name_ta: string;
  description_en?: string;
  description_ta?: string;
  selling_unit_id: string;
  stock_unit_id: string;
  unit_conversion_ratio: number;
  purchase_price: number;
  selling_price: number;
  mrp?: number | null;
  min_stock_level: number;
  initial_stock?: number;
  image_url?: string | null;
  is_active: boolean;
  is_visible_online: boolean;
  is_featured: boolean;
  allow_decimal_qty: boolean;
  track_inventory: boolean;
  tax_rate: number;
  aliases: string[];
}

export async function saveProduct(input: SaveProductInput): Promise<string> {
  const db = requireDb();
  const auth = requireAuth();
  const now = new Date().toISOString();

  const [catSnap, units] = await Promise.all([
    getDoc(doc(db, 'categories', input.category_id)),
    fetchProductUnits(),
  ]);
  const catData = catSnap.exists() ? (catSnap.data() as Category) : null;
  const sellUnit = units.find((u) => u.id === input.selling_unit_id || u.code === input.selling_unit_id);
  const stockUnit = units.find((u) => u.id === input.stock_unit_id || u.code === input.stock_unit_id);

  const uniqueAliases = Array.from(
    new Set(input.aliases.map((a) => a.trim()).filter((a) => a.length > 0))
  );

  const productId = input.id ?? doc(collection(db, 'products')).id;
  const slugBase = toSlug(input.name_en) || `product-${Date.now()}`;

  if (input.id) {
    await updateDoc(doc(db, 'products', productId), {
      category_id: input.category_id,
      category_name_en: catData?.name_en ?? '',
      category_name_ta: catData?.name_ta ?? '',
      sku: input.sku?.trim() || null,
      barcode: input.barcode?.trim() || null,
      name_en: input.name_en.trim(),
      name_ta: input.name_ta.trim(),
      description_en: input.description_en ?? '',
      description_ta: input.description_ta ?? '',
      selling_unit_id: sellUnit?.id ?? input.selling_unit_id,
      selling_unit_code: sellUnit?.code ?? 'piece',
      selling_unit_name_en: sellUnit?.name_en ?? 'Piece',
      selling_unit_name_ta: sellUnit?.name_ta ?? '',
      stock_unit_id: stockUnit?.id ?? input.stock_unit_id,
      stock_unit_code: stockUnit?.code ?? 'piece',
      unit_conversion_ratio: input.unit_conversion_ratio,
      mrp: input.mrp ?? null,
      selling_price: input.selling_price,
      min_stock_level: input.min_stock_level,
      image_url: input.image_url ?? null,
      is_active: input.is_active,
      is_visible_online: input.is_visible_online,
      is_featured: input.is_featured,
      allow_decimal_qty: input.allow_decimal_qty,
      track_inventory: input.track_inventory,
      tax_rate: input.tax_rate,
      aliases: uniqueAliases,
      updated_by: auth.currentUser?.uid ?? null,
      updated_at: now,
    });
    await setDoc(
      doc(db, 'product_costs', productId),
      {
        purchase_price: input.purchase_price,
        updated_by: auth.currentUser?.uid ?? null,
        updated_at: now,
      },
      { merge: true }
    );
  } else {
    const initStock = Number(input.initial_stock ?? 0);
    const batch = writeBatch(db);
    batch.set(doc(db, 'products', productId), {
      category_id: input.category_id,
      category_name_en: catData?.name_en ?? '',
      category_name_ta: catData?.name_ta ?? '',
      sku: input.sku?.trim() || null,
      barcode: input.barcode?.trim() || null,
      name_en: input.name_en.trim(),
      name_ta: input.name_ta.trim(),
      slug: `${slugBase}-${Math.random().toString(36).slice(2, 6)}`,
      description_en: input.description_en ?? '',
      description_ta: input.description_ta ?? '',
      selling_unit_id: sellUnit?.id ?? input.selling_unit_id,
      selling_unit_code: sellUnit?.code ?? 'piece',
      selling_unit_name_en: sellUnit?.name_en ?? 'Piece',
      selling_unit_name_ta: sellUnit?.name_ta ?? '',
      stock_unit_id: stockUnit?.id ?? input.stock_unit_id,
      stock_unit_code: stockUnit?.code ?? 'piece',
      unit_conversion_ratio: input.unit_conversion_ratio,
      mrp: input.mrp ?? null,
      selling_price: input.selling_price,
      min_stock_level: input.min_stock_level,
      physical_stock: initStock,
      reserved_stock: 0,
      available_stock: initStock,
      image_url: input.image_url ?? null,
      is_active: input.is_active,
      is_visible_online: input.is_visible_online,
      is_featured: input.is_featured,
      allow_decimal_qty: input.allow_decimal_qty,
      track_inventory: input.track_inventory,
      tax_rate: input.tax_rate,
      aliases: uniqueAliases,
      soft_deleted_at: null,
      created_by: auth.currentUser?.uid ?? null,
      created_at: now,
      updated_at: now,
    });
    batch.set(doc(db, 'product_costs', productId), {
      purchase_price: input.purchase_price,
      updated_by: auth.currentUser?.uid ?? null,
      updated_at: now,
    });
    if (initStock > 0) {
      const txRef = doc(collection(db, 'inventory_transactions'));
      batch.set(txRef, {
        product_id: productId,
        product_name_en: input.name_en.trim(),
        product_name_ta: input.name_ta.trim(),
        stock_unit_code: stockUnit?.code ?? 'piece',
        transaction_type: 'opening',
        quantity_change: initStock,
        stock_before: 0,
        stock_after: initStock,
        reserved_before: 0,
        reserved_after: 0,
        unit_cost: input.purchase_price,
        reference_type: 'opening',
        reference_id: productId,
        reason: 'Opening stock added during product creation',
        created_by: auth.currentUser?.uid ?? null,
        created_by_name: auth.currentUser?.displayName ?? 'Staff',
        created_at: now,
      });
    }
    await batch.commit();
  }

  return productId;
}

export async function softDeleteProduct(productId: string): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, 'products', productId), {
    soft_deleted_at: new Date().toISOString(),
    is_active: false,
    is_visible_online: false,
  });
}

export async function saveCategory(input: {
  id?: string;
  name_en: string;
  name_ta: string;
  description?: string;
  sort_order: number;
  is_active: boolean;
  show_on_storefront: boolean;
}): Promise<void> {
  const db = requireDb();
  if (input.id) {
    await updateDoc(doc(db, 'categories', input.id), {
      name_en: input.name_en.trim(),
      name_ta: input.name_ta.trim(),
      description: input.description ?? '',
      sort_order: input.sort_order,
      is_active: input.is_active,
      show_on_storefront: input.show_on_storefront,
      updated_at: new Date().toISOString(),
    });
  } else {
    const id = `cat-${toSlug(input.name_en) || Date.now()}`;
    await setDoc(doc(db, 'categories', id), {
      name_en: input.name_en.trim(),
      name_ta: input.name_ta.trim(),
      slug: toSlug(input.name_en) || `cat-${Date.now()}`,
      description: input.description ?? '',
      image_url: null,
      sort_order: input.sort_order,
      is_active: input.is_active,
      show_on_storefront: input.show_on_storefront,
      created_at: new Date().toISOString(),
    });
  }
}
