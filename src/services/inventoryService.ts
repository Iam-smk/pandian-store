import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  updateDoc,
  where,
} from 'firebase/firestore';
import { requireAuth, requireDb } from '@/lib/firebase';
import { DEFAULT_STORE_SETTINGS } from '@/contexts/StoreSettingsContext';
import { roundQty } from '@/utils/currency';
import type { InventoryTransaction, StoreSettings } from '@/types/database';

export async function adjustInventoryStock(params: {
  productId: string;
  transactionType: 'opening' | 'adjustment_in' | 'adjustment_out' | 'damage' | 'wastage';
  quantityChange: number;
  reason: string;
}): Promise<{ product_id: string; stock_before: number; stock_after: number }> {
  const db = requireDb();
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const reason = params.reason.trim();
  if (!reason) throw new Error('Mandatory reason is required for stock adjustments');

  let delta = roundQty(params.quantityChange);
  if (delta === 0) throw new Error('Quantity change cannot be zero');

  if (['adjustment_out', 'damage', 'wastage'].includes(params.transactionType) && delta > 0) {
    delta = -delta;
  } else if (['opening', 'adjustment_in'].includes(params.transactionType) && delta < 0) {
    throw new Error('Stock-in adjustments must have a positive quantity');
  }

  return runTransaction(db, async (tx) => {
    const prodRef = doc(db, 'products', params.productId);
    const [prodSnap, settingsSnap, userSnap] = await Promise.all([
      tx.get(prodRef),
      tx.get(doc(db, 'store_settings', 'main')),
      tx.get(doc(db, 'users', user.uid)),
    ]);

    if (!prodSnap.exists()) throw new Error('Product not found');
    const prod = prodSnap.data() as Record<string, unknown>;
    const settings: StoreSettings = settingsSnap.exists()
      ? { ...DEFAULT_STORE_SETTINGS, ...(settingsSnap.data() as Partial<StoreSettings>) }
      : DEFAULT_STORE_SETTINGS;

    const physBefore = Number(prod.physical_stock ?? 0);
    const resBefore = Number(prod.reserved_stock ?? 0);
    const physAfter = roundQty(physBefore + delta);

    if (!settings.allow_negative_stock && physAfter < resBefore) {
      throw new Error(`Stock cannot drop below reserved quantity (${resBefore})`);
    }

    const now = new Date().toISOString();
    const staffName = userSnap.exists()
      ? String((userSnap.data() as { full_name?: string }).full_name ?? 'Staff')
      : 'Staff';

    tx.update(prodRef, {
      physical_stock: physAfter,
      available_stock: Math.max(0, roundQty(physAfter - resBefore)),
      last_counted_at: now,
      updated_at: now,
    });

    tx.set(doc(collection(db, 'inventory_transactions')), {
      product_id: params.productId,
      product_name_en: String(prod.name_en ?? ''),
      product_name_ta: String(prod.name_ta ?? ''),
      stock_unit_code: String(prod.stock_unit_code ?? ''),
      transaction_type: params.transactionType,
      quantity_change: delta,
      stock_before: physBefore,
      stock_after: physAfter,
      reserved_before: resBefore,
      reserved_after: resBefore,
      unit_cost: null,
      reference_type: 'manual_adjustment',
      reference_id: params.productId,
      reason,
      created_by: user.uid,
      created_by_name: staffName,
      created_at: now,
    });

    tx.set(doc(collection(db, 'audit_logs')), {
      actor_id: user.uid,
      action: 'adjust_inventory_stock',
      entity_type: 'products',
      entity_id: params.productId,
      old_values: { physical_stock: physBefore },
      new_values: { physical_stock: physAfter, reason, type: params.transactionType },
      created_at: now,
    });

    return {
      product_id: params.productId,
      stock_before: physBefore,
      stock_after: physAfter,
    };
  });
}

export async function fetchInventoryLedger(
  productId?: string | null,
  maxRows = 120
): Promise<InventoryTransaction[]> {
  const db = requireDb();
  const q = productId
    ? query(
        collection(db, 'inventory_transactions'),
        where('product_id', '==', productId),
        orderBy('created_at', 'desc'),
        limit(maxRows)
      )
    : query(
        collection(db, 'inventory_transactions'),
        orderBy('created_at', 'desc'),
        limit(maxRows)
      );

  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      ...(data as unknown as Omit<InventoryTransaction, 'id'>),
      product: {
        name_en: String(data.product_name_en ?? ''),
        name_ta: String(data.product_name_ta ?? ''),
        stock_unit: { code: String(data.stock_unit_code ?? '') },
      },
      creator: { full_name: String(data.created_by_name ?? 'System') },
    };
  });
}

export async function bulkUpdatePricesAndMinStock(
  updates: Array<{ id: string; selling_price: number; min_stock_level: number; is_active: boolean }>
): Promise<void> {
  const db = requireDb();
  for (const row of updates) {
    await updateDoc(doc(db, 'products', row.id), {
      selling_price: row.selling_price,
      min_stock_level: row.min_stock_level,
      is_active: row.is_active,
      updated_at: new Date().toISOString(),
    });
  }
}
