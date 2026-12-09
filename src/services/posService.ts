import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { requireAuth, requireDb } from '@/lib/firebase';
import { DEFAULT_STORE_SETTINGS } from '@/contexts/StoreSettingsContext';
import { roundMoney, roundQty } from '@/utils/currency';
import type { Customer, Sale, SaleItem, StoreSettings } from '@/types/database';

export interface PosSalePayload {
  idempotency_key: string;
  customer_id?: string | null;
  discount_amount: number;
  discount_reason?: string;
  credit_amount: number;
  notes?: string;
  items: Array<{ product_id: string; quantity: number }>;
  payments: Array<{ method: 'cash' | 'upi' | 'card'; amount: number; reference?: string }>;
}

export interface PosSaleResult {
  sale_id: string;
  invoice_number: string;
  total_amount: number;
  paid_amount: number;
  credit_amount: number;
  duplicate_prevented: boolean;
}

export async function createPosSale(payload: PosSalePayload): Promise<PosSaleResult> {
  const db = requireDb();
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const discountAmount = roundMoney(payload.discount_amount || 0);
  const creditAmount = roundMoney(payload.credit_amount || 0);
  if (payload.items.length === 0) throw new Error('At least one item is required for billing');
  if (discountAmount < 0 || creditAmount < 0) throw new Error('Amounts cannot be negative');
  if (creditAmount > 0 && !payload.customer_id) {
    throw new Error('Customer selection is required for Credit / Udhar billing');
  }

  return runTransaction(db, async (tx) => {
    const idemRef = doc(db, 'idempotency_keys', `pos_${payload.idempotency_key}`);
    const idemSnap = await tx.get(idemRef);
    if (idemSnap.exists()) {
      const existing = idemSnap.data() as PosSaleResult;
      return { ...existing, duplicate_prevented: true };
    }

    // All Firestore transaction reads MUST happen before any writes
    const settingsSnap = await tx.get(doc(db, 'store_settings', 'main'));
    const settings: StoreSettings = settingsSnap.exists()
      ? { ...DEFAULT_STORE_SETTINGS, ...(settingsSnap.data() as Partial<StoreSettings>) }
      : DEFAULT_STORE_SETTINGS;

    const counterRef = doc(db, 'counters', 'invoice');
    const counterSnap = await tx.get(counterRef);
    const nextSeq = (counterSnap.exists() ? Number(counterSnap.data().seq ?? 1000) : 1000) + 1;

    const sortedItems = [...payload.items].sort((a, b) =>
      a.product_id.localeCompare(b.product_id)
    );

    const productRefs = sortedItems.map((i) => doc(db, 'products', i.product_id));
    const costRefs = sortedItems.map((i) => doc(db, 'product_costs', i.product_id));
    const productSnaps = await Promise.all(productRefs.map((r) => tx.get(r)));
    const costSnaps = await Promise.all(
      costRefs.map((r) => tx.get(r).catch(() => null))
    );

    let customerSnap = null;
    if (payload.customer_id) {
      customerSnap = await tx.get(doc(db, 'customers', payload.customer_id));
      if (!customerSnap.exists()) throw new Error('Selected customer not found');
    }

    const userSnap = await tx.get(doc(db, 'users', user.uid));
    const cashierName = userSnap.exists()
      ? String((userSnap.data() as { full_name?: string }).full_name ?? 'Cashier')
      : 'Cashier';

    let subtotal = 0;
    let taxTotal = 0;
    const saleId = doc(collection(db, 'sales')).id;
    const now = new Date().toISOString();
    const dateStamp = now.slice(0, 10).replace(/-/g, '');
    const invoiceNumber = `${settings.invoice_prefix}-${dateStamp}-${String(nextSeq).padStart(4, '0')}`;

    const computedLines: Array<{
      prodRef: ReturnType<typeof doc>;
      physicalBefore: number;
      physicalAfter: number;
      reservedBefore: number;
      stockQtyDeducted: number;
      trackInventory: boolean;
      saleItem: SaleItem;
    }> = [];

    for (let idx = 0; idx < sortedItems.length; idx++) {
      const reqItem = sortedItems[idx];
      const pSnap = productSnaps[idx];
      if (!pSnap.exists()) throw new Error(`Product ${reqItem.product_id} not found`);

      const p = pSnap.data() as Record<string, unknown>;
      if (!p.is_active || p.soft_deleted_at) {
        throw new Error(`Product ${String(p.name_en)} is inactive`);
      }

      const qty = roundQty(reqItem.quantity);
      if (qty <= 0) throw new Error('Quantity must be greater than zero');
      if (!p.allow_decimal_qty && qty !== Math.floor(qty)) {
        throw new Error(`Product ${String(p.name_en)} does not allow fractional quantities`);
      }

      const ratio = Number(p.unit_conversion_ratio ?? 1);
      const stockQty = roundQty(qty * ratio);
      const physBefore = Number(p.physical_stock ?? 0);
      const resBefore = Number(p.reserved_stock ?? 0);
      const availBefore = physBefore - resBefore;
      const trackInv = Boolean(p.track_inventory ?? true);

      if (trackInv && !settings.allow_negative_stock && availBefore < stockQty) {
        throw new Error(
          `Insufficient available stock for ${String(p.name_en)} (available: ${availBefore}, requested: ${stockQty})`
        );
      }

      const unitPrice = Number(p.selling_price ?? 0);
      const lineSub = roundMoney(qty * unitPrice);
      const taxRate = Number(p.tax_rate ?? 0);
      const lineTax = settings.tax_enabled && taxRate > 0 ? roundMoney((lineSub * taxRate) / 100) : 0;
      const unitCost =
        costSnaps[idx] && costSnaps[idx]!.exists()
          ? Number((costSnaps[idx]!.data() as { purchase_price?: number }).purchase_price ?? 0)
          : 0;

      subtotal = roundMoney(subtotal + lineSub);
      taxTotal = roundMoney(taxTotal + lineTax);

      computedLines.push({
        prodRef: productRefs[idx],
        physicalBefore: physBefore,
        physicalAfter: trackInv ? roundQty(physBefore - stockQty) : physBefore,
        reservedBefore: resBefore,
        stockQtyDeducted: stockQty,
        trackInventory: trackInv,
        saleItem: {
          id: `si-${idx + 1}`,
          sale_id: saleId,
          product_id: reqItem.product_id,
          product_name_snapshot: String(p.name_en ?? ''),
          unit_code_snapshot: String(p.selling_unit_code ?? 'piece'),
          quantity: qty,
          stock_quantity_deducted: stockQty,
          unit_price: unitPrice,
          unit_cost_snapshot: unitCost,
          discount_amount: 0,
          tax_amount: lineTax,
          line_total: roundMoney(lineSub + lineTax),
        },
      });
    }

    if (discountAmount > subtotal) {
      throw new Error(`Discount (${discountAmount}) cannot exceed subtotal (${subtotal})`);
    }

    const totalAmount = roundMoney(subtotal - discountAmount + taxTotal);
    const validPayments = payload.payments.filter((p) => p.amount > 0);
    const paidTotal = roundMoney(validPayments.reduce((s, p) => s + roundMoney(p.amount), 0));

    if (Math.abs(paidTotal + creditAmount - totalAmount) > 0.05) {
      throw new Error(
        `Payment total (${paidTotal} paid + ${creditAmount} credit) does not match bill total (${totalAmount})`
      );
    }

    const paymentStatus: Sale['payment_status'] =
      creditAmount === 0 ? 'paid' : paidTotal === 0 ? 'credit' : 'partial';

    const custData = customerSnap?.exists()
      ? {
          ...(customerSnap.data() as Omit<Customer, 'id'> & {
            pending_credit?: number;
            profile_uid?: string;
          }),
          id: customerSnap.id,
        }
      : null;

    // ALL WRITES BELOW THIS LINE
    tx.set(counterRef, { seq: nextSeq }, { merge: true });

    for (const line of computedLines) {
      if (line.trackInventory) {
        const nextAvail = Math.max(0, roundQty(line.physicalAfter - line.reservedBefore));
        tx.update(line.prodRef, {
          physical_stock: line.physicalAfter,
          available_stock: nextAvail,
          updated_at: now,
        });
        tx.set(doc(collection(db, 'inventory_transactions')), {
          product_id: line.saleItem.product_id,
          product_name_en: line.saleItem.product_name_snapshot,
          stock_unit_code: line.saleItem.unit_code_snapshot,
          transaction_type: 'pos_sale_out',
          quantity_change: -line.stockQtyDeducted,
          stock_before: line.physicalBefore,
          stock_after: line.physicalAfter,
          reserved_before: line.reservedBefore,
          reserved_after: line.reservedBefore,
          unit_cost: line.saleItem.unit_cost_snapshot,
          reference_type: 'pos_sale',
          reference_id: saleId,
          reason: `POS sale ${invoiceNumber}`,
          created_by: user.uid,
          created_by_name: cashierName,
          created_at: now,
        });
      }
    }

    tx.set(doc(db, 'sales', saleId), {
      invoice_number: invoiceNumber,
      idempotency_key: payload.idempotency_key,
      customer_id: custData?.id ?? null,
      customer: custData
        ? { id: custData.id, full_name: custData.full_name, phone: custData.phone }
        : null,
      cashier_id: user.uid,
      cashier: { full_name: cashierName },
      subtotal,
      discount_amount: discountAmount,
      discount_reason: payload.discount_reason ?? '',
      tax_amount: taxTotal,
      total_amount: totalAmount,
      paid_amount: paidTotal,
      credit_amount: creditAmount,
      credit_settled_amount: 0,
      remaining_credit: creditAmount,
      payment_status: paymentStatus,
      payment_summary: validPayments.map((p) => ({
        method: p.method,
        amount: roundMoney(p.amount),
        reference: p.reference ?? '',
      })),
      status: 'completed',
      notes: payload.notes ?? '',
      sale_items: computedLines.map((l) => l.saleItem),
      sale_date: now,
      created_at: now,
    });

    // Record ONLY real monetary receipts in payments (Credit/Udhar is NOT cash revenue!)
    for (const pay of validPayments) {
      tx.set(doc(collection(db, 'payments')), {
        reference_type: 'pos_sale',
        reference_id: saleId,
        customer_id: custData?.id ?? null,
        payment_method: pay.method,
        amount: roundMoney(pay.amount),
        status: 'confirmed',
        transaction_ref: pay.reference ?? '',
        received_by: user.uid,
        confirmed_by: user.uid,
        payment_date: now,
        notes: `POS Invoice ${invoiceNumber}`,
        created_at: now,
      });
    }

    if (creditAmount > 0 && custData) {
      const prevCredit = Number(custData.pending_credit ?? 0);
      const nextCredit = roundMoney(prevCredit + creditAmount);
      tx.update(doc(db, 'customers', custData.id), {
        pending_credit: nextCredit,
        updated_at: now,
      });
      tx.set(doc(collection(db, 'credit_transactions')), {
        customer_id: custData.id,
        profile_uid: custData.profile_uid ?? null,
        sale_id: saleId,
        invoice_number: invoiceNumber,
        payment_id: null,
        transaction_type: 'credit_sale',
        amount: creditAmount,
        balance_after: nextCredit,
        notes: `Credit sale on Invoice ${invoiceNumber}`,
        created_by: user.uid,
        creator: { full_name: cashierName },
        created_at: now,
      });
    }

    const result: PosSaleResult = {
      sale_id: saleId,
      invoice_number: invoiceNumber,
      total_amount: totalAmount,
      paid_amount: paidTotal,
      credit_amount: creditAmount,
      duplicate_prevented: false,
    };

    tx.set(idemRef, { ...result, created_at: now });
    tx.set(doc(collection(db, 'audit_logs')), {
      actor_id: user.uid,
      action: 'create_pos_sale',
      entity_type: 'sales',
      entity_id: saleId,
      new_values: { invoice_number: invoiceNumber, total_amount: totalAmount, credit_amount: creditAmount },
      created_at: now,
    });

    return result;
  });
}

export async function fetchSaleById(saleId: string): Promise<Sale> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'sales', saleId));
  if (!snap.exists()) throw new Error('Sale invoice not found');
  return { id: snap.id, ...(snap.data() as Omit<Sale, 'id'>) };
}

export async function fetchRecentSales(maxRows = 40): Promise<Sale[]> {
  const db = requireDb();
  const snap = await getDocs(
    query(collection(db, 'sales'), orderBy('sale_date', 'desc'), limit(maxRows))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }));
}

export async function searchCustomersForPos(queryStr: string): Promise<Customer[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, 'customers'), where('is_active', '==', true)));
  const q = queryStr.trim().toLowerCase();
  const list: Customer[] = [];
  snap.forEach((d) => {
    const c = { id: d.id, ...(d.data() as Omit<Customer, 'id'>) };
    if (!q || c.full_name.toLowerCase().includes(q) || c.phone.includes(q)) {
      list.push(c);
    }
  });
  return list.sort((a, b) => a.full_name.localeCompare(b.full_name)).slice(0, 30);
}

export async function quickCreateCustomer(input: {
  full_name: string;
  phone?: string;
  area?: string;
  default_address?: string;
}): Promise<Customer> {
  const db = requireDb();
  const auth = requireAuth();
  const id = doc(collection(db, 'customers')).id;
  const now = new Date().toISOString();
  const payload = {
    profile_id: null,
    profile_uid: null,
    full_name: input.full_name.trim(),
    phone: input.phone?.trim() ?? '',
    email: '',
    default_address: input.default_address?.trim() ?? '',
    area: input.area?.trim() ?? 'Sivakasi',
    notes: '',
    credit_limit: 5000,
    pending_credit: 0,
    is_active: true,
    created_by: auth.currentUser?.uid ?? null,
    created_at: now,
    updated_at: now,
  };
  await setDoc(doc(db, 'customers', id), payload);
  return { id, ...payload };
}
