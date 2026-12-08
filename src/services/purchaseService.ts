import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { requireAuth, requireDb } from '@/lib/firebase';
import { DEFAULT_STORE_SETTINGS } from '@/contexts/StoreSettingsContext';
import { roundMoney, roundQty } from '@/utils/currency';
import type { Purchase, StoreSettings, Supplier } from '@/types/database';

export async function fetchSuppliers(): Promise<Supplier[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, 'suppliers'), orderBy('name', 'asc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) }));
}

export async function saveSupplier(
  input: Partial<Supplier> & { name: string; phone: string }
): Promise<void> {
  const db = requireDb();
  const auth = requireAuth();
  const now = new Date().toISOString();
  const payload = {
    name: input.name.trim(),
    contact_person: input.contact_person ?? '',
    phone: input.phone.trim(),
    email: input.email ?? '',
    address: input.address ?? '',
    gst_number: input.gst_number ?? '',
    notes: input.notes ?? '',
    is_active: input.is_active ?? true,
    updated_at: now,
  };

  if (input.id) {
    await updateDoc(doc(db, 'suppliers', input.id), payload);
  } else {
    const id = doc(collection(db, 'suppliers')).id;
    await setDoc(doc(db, 'suppliers', id), {
      ...payload,
      created_by: auth.currentUser?.uid ?? null,
      created_at: now,
    });
  }
}

export async function fetchPurchases(): Promise<Purchase[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, 'purchases'), orderBy('created_at', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Purchase, 'id'>) }));
}

export async function createPurchaseEntry(payload: {
  supplier_id: string;
  purchase_date: string;
  paid_amount: number;
  payment_method: string;
  tax_amount: number;
  notes?: string;
  items: Array<{ product_id: string; quantity: number; unit_cost: number }>;
}): Promise<{ purchase_id: string; purchase_number: string; total_amount: number }> {
  const db = requireDb();
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  if (!payload.supplier_id || payload.items.length === 0) {
    throw new Error('Supplier and at least one purchase item are required');
  }

  return runTransaction(db, async (tx) => {
    const [supSnap, settingsSnap, counterSnap, userSnap] = await Promise.all([
      tx.get(doc(db, 'suppliers', payload.supplier_id)),
      tx.get(doc(db, 'store_settings', 'main')),
      tx.get(doc(db, 'counters', 'purchase')),
      tx.get(doc(db, 'users', user.uid)),
    ]);

    if (!supSnap.exists()) throw new Error('Supplier not found');
    const supplier = { id: supSnap.id, ...(supSnap.data() as Omit<Supplier, 'id'>) };

    const settings: StoreSettings = settingsSnap.exists()
      ? { ...DEFAULT_STORE_SETTINGS, ...(settingsSnap.data() as Partial<StoreSettings>) }
      : DEFAULT_STORE_SETTINGS;

    const nextSeq = (counterSnap.exists() ? Number(counterSnap.data().seq ?? 2000) : 2000) + 1;
    const now = new Date().toISOString();
    const dateStamp = now.slice(0, 10).replace(/-/g, '');
    const purchaseNumber = `${settings.purchase_prefix}-${dateStamp}-${String(nextSeq).padStart(4, '0')}`;
    const purchaseId = doc(collection(db, 'purchases')).id;

    const staffName = userSnap.exists()
      ? String((userSnap.data() as { full_name?: string }).full_name ?? 'Staff')
      : 'Staff';

    const prodRefs = payload.items.map((i) => doc(db, 'products', i.product_id));
    const prodSnaps = await Promise.all(prodRefs.map((r) => tx.get(r)));

    let subtotal = 0;
    const itemEntries: Array<{
      prodRef: ReturnType<typeof doc>;
      productId: string;
      nameEn: string;
      nameTa: string;
      stockUnitCode: string;
      qty: number;
      stockQty: number;
      unitCost: number;
      lineTotal: number;
      physBefore: number;
      physAfter: number;
      resBefore: number;
    }> = [];

    for (let idx = 0; idx < payload.items.length; idx++) {
      const req = payload.items[idx];
      const pSnap = prodSnaps[idx];
      if (!pSnap.exists()) throw new Error(`Product ${req.product_id} not found`);
      const p = pSnap.data() as Record<string, unknown>;

      const qty = roundQty(req.quantity);
      const unitCost = roundMoney(req.unit_cost);
      if (qty <= 0 || unitCost < 0) throw new Error('Invalid quantity or cost');

      const ratio = Number(p.unit_conversion_ratio ?? 1);
      const stockQty = roundQty(qty * ratio);
      const lineTotal = roundMoney(qty * unitCost);
      subtotal = roundMoney(subtotal + lineTotal);

      const physBefore = Number(p.physical_stock ?? 0);
      const resBefore = Number(p.reserved_stock ?? 0);
      itemEntries.push({
        prodRef: prodRefs[idx],
        productId: req.product_id,
        nameEn: String(p.name_en ?? ''),
        nameTa: String(p.name_ta ?? ''),
        stockUnitCode: String(p.stock_unit_code ?? ''),
        qty,
        stockQty,
        unitCost,
        lineTotal,
        physBefore,
        physAfter: roundQty(physBefore + stockQty),
        resBefore,
      });
    }

    const totalAmount = roundMoney(subtotal + roundMoney(payload.tax_amount || 0));
    const paidAmount = roundMoney(payload.paid_amount || 0);
    if (paidAmount > totalAmount) throw new Error('Paid amount cannot exceed purchase total');

    const payStatus: Purchase['payment_status'] =
      paidAmount === 0 ? 'unpaid' : paidAmount >= totalAmount ? 'paid' : 'partial';

    // Writes
    tx.set(doc(db, 'counters', 'purchase'), { seq: nextSeq }, { merge: true });

    for (const item of itemEntries) {
      tx.update(item.prodRef, {
        physical_stock: item.physAfter,
        available_stock: Math.max(0, roundQty(item.physAfter - item.resBefore)),
        updated_at: now,
      });
      tx.set(
        doc(db, 'product_costs', item.productId),
        {
          purchase_price: item.unitCost,
          updated_by: user.uid,
          updated_at: now,
        },
        { merge: true }
      );
      tx.set(doc(collection(db, 'inventory_transactions')), {
        product_id: item.productId,
        product_name_en: item.nameEn,
        product_name_ta: item.nameTa,
        stock_unit_code: item.stockUnitCode,
        transaction_type: 'purchase_in',
        quantity_change: item.stockQty,
        stock_before: item.physBefore,
        stock_after: item.physAfter,
        reserved_before: item.resBefore,
        reserved_after: item.resBefore,
        unit_cost: item.unitCost,
        reference_type: 'purchase',
        reference_id: purchaseId,
        reason: `Purchase ${purchaseNumber}`,
        created_by: user.uid,
        created_by_name: staffName,
        created_at: now,
      });
    }

    tx.set(doc(db, 'purchases', purchaseId), {
      purchase_number: purchaseNumber,
      supplier_id: payload.supplier_id,
      supplier: { id: supplier.id, name: supplier.name, phone: supplier.phone },
      purchase_date: payload.purchase_date,
      subtotal,
      tax_amount: roundMoney(payload.tax_amount || 0),
      total_amount: totalAmount,
      paid_amount: paidAmount,
      payment_status: payStatus,
      notes: payload.notes ?? '',
      purchase_items: itemEntries.map((item, idx) => ({
        id: `pi-${idx + 1}`,
        product_id: item.productId,
        quantity: item.qty,
        stock_quantity: item.stockQty,
        unit_cost: item.unitCost,
        line_total: item.lineTotal,
        product: { name_en: item.nameEn, name_ta: item.nameTa },
      })),
      created_by: user.uid,
      created_at: now,
    });

    if (paidAmount > 0) {
      tx.set(doc(collection(db, 'supplier_payments')), {
        supplier_id: payload.supplier_id,
        purchase_id: purchaseId,
        amount: paidAmount,
        payment_method: payload.payment_method || 'cash',
        reference_number: '',
        payment_date: payload.purchase_date,
        notes: `Initial payment for ${purchaseNumber}`,
        created_by: user.uid,
        created_at: now,
      });
    }

    return {
      purchase_id: purchaseId,
      purchase_number: purchaseNumber,
      total_amount: totalAmount,
    };
  });
}

export async function recordSupplierPayment(input: {
  supplier_id: string;
  purchase_id?: string | null;
  amount: number;
  payment_method: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque';
  reference_number?: string;
  payment_date: string;
  notes?: string;
}): Promise<void> {
  const db = requireDb();
  const auth = requireAuth();
  const now = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    let purchaseSnap = null;
    if (input.purchase_id) {
      purchaseSnap = await tx.get(doc(db, 'purchases', input.purchase_id));
    }

    tx.set(doc(collection(db, 'supplier_payments')), {
      supplier_id: input.supplier_id,
      purchase_id: input.purchase_id ?? null,
      amount: roundMoney(input.amount),
      payment_method: input.payment_method,
      reference_number: input.reference_number ?? '',
      payment_date: input.payment_date,
      notes: input.notes ?? '',
      created_by: auth.currentUser?.uid ?? null,
      created_at: now,
    });

    if (purchaseSnap && purchaseSnap.exists() && input.purchase_id) {
      const p = purchaseSnap.data() as Purchase;
      const nextPaid = roundMoney(Number(p.paid_amount) + input.amount);
      const total = Number(p.total_amount);
      const nextStatus = nextPaid >= total ? 'paid' : nextPaid > 0 ? 'partial' : 'unpaid';
      tx.update(doc(db, 'purchases', input.purchase_id), {
        paid_amount: Math.min(nextPaid, total),
        payment_status: nextStatus,
      });
    }
  });
}

export async function fetchSupplierBalances(): Promise<
  Record<string, { totalPurchased: number; totalPaid: number; outstanding: number }>
> {
  const db = requireDb();
  const [purchasesSnap, paymentsSnap] = await Promise.all([
    getDocs(collection(db, 'purchases')),
    getDocs(collection(db, 'supplier_payments')),
  ]);

  const map: Record<string, { totalPurchased: number; totalPaid: number; outstanding: number }> = {};
  purchasesSnap.forEach((d) => {
    const row = d.data() as { supplier_id: string; total_amount: number };
    map[row.supplier_id] ??= { totalPurchased: 0, totalPaid: 0, outstanding: 0 };
    map[row.supplier_id].totalPurchased += Number(row.total_amount);
  });
  paymentsSnap.forEach((d) => {
    const row = d.data() as { supplier_id: string; amount: number };
    map[row.supplier_id] ??= { totalPurchased: 0, totalPaid: 0, outstanding: 0 };
    map[row.supplier_id].totalPaid += Number(row.amount);
  });
  for (const key of Object.keys(map)) {
    map[key].outstanding = Math.max(0, roundMoney(map[key].totalPurchased - map[key].totalPaid));
  }
  return map;
}
