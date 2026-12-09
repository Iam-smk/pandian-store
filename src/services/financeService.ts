import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { requireAuth, requireDb } from '@/lib/firebase';
import { DEFAULT_STORE_SETTINGS } from '@/contexts/StoreSettingsContext';
import { roundMoney, roundQty } from '@/utils/currency';
import type {
  Category,
  CreditTransaction,
  Customer,
  Expense,
  OnlineOrder,
  ReportsSummary,
  ReturnRecord,
  Sale,
  StoreSettings,
} from '@/types/database';

export async function fetchExpenses(startDate?: string, endDate?: string): Promise<Expense[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, 'expenses'), orderBy('expense_date', 'desc')));
  const list: Expense[] = [];
  snap.forEach((d) => {
    const exp = { id: d.id, ...(d.data() as Omit<Expense, 'id'>) };
    if (startDate && exp.expense_date < startDate) return;
    if (endDate && exp.expense_date > endDate) return;
    list.push(exp);
  });
  return list;
}

export async function saveExpense(
  input: Omit<Expense, 'id' | 'created_at'> & { id?: string }
): Promise<void> {
  const db = requireDb();
  const auth = requireAuth();
  const now = new Date().toISOString();
  if (input.id) {
    const { id, ...rest } = input;
    await updateDoc(doc(db, 'expenses', id), { ...rest, updated_at: now });
  } else {
    const id = doc(collection(db, 'expenses')).id;
    await setDoc(doc(db, 'expenses', id), {
      ...input,
      created_by: auth.currentUser?.uid ?? null,
      created_at: now,
    });
  }
}

export async function deleteExpense(id: string): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, 'expenses', id));
}

export async function fetchCustomers(): Promise<Customer[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, 'customers'), orderBy('full_name', 'asc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }));
}

export async function saveCustomer(
  input: Partial<Customer> & { full_name: string; phone?: string }
): Promise<void> {
  const db = requireDb();
  const auth = requireAuth();
  const now = new Date().toISOString();
  const payload = {
    full_name: input.full_name.trim(),
    phone: input.phone?.trim() ?? '',
    email: input.email ?? '',
    default_address: input.default_address ?? '',
    area: input.area ?? '',
    credit_limit: input.credit_limit ?? 5000,
    notes: input.notes ?? '',
    is_active: input.is_active ?? true,
    updated_at: now,
  };
  if (input.id) {
    await updateDoc(doc(db, 'customers', input.id), payload);
  } else {
    const id = doc(collection(db, 'customers')).id;
    await setDoc(doc(db, 'customers', id), {
      ...payload,
      profile_id: null,
      profile_uid: null,
      pending_credit: 0,
      created_by: auth.currentUser?.uid ?? null,
      created_at: now,
    });
  }
}

export async function fetchCustomerCreditBalances(): Promise<Record<string, number>> {
  const db = requireDb();
  const snap = await getDocs(collection(db, 'customers'));
  const balances: Record<string, number> = {};
  snap.forEach((d) => {
    const data = d.data() as { pending_credit?: number };
    balances[d.id] = Number(data.pending_credit ?? 0);
  });
  return balances;
}

export async function fetchCustomerCreditHistory(customerId: string): Promise<CreditTransaction[]> {
  const db = requireDb();
  const snap = await getDocs(
    query(collection(db, 'credit_transactions'), where('customer_id', '==', customerId))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<CreditTransaction, 'id'>) }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function fetchDebtSales(customerId?: string): Promise<Sale[]> {
  const db = requireDb();
  const q = customerId
    ? query(collection(db, 'sales'), where('customer_id', '==', customerId))
    : query(collection(db, 'sales'), where('credit_amount', '>', 0));

  const snap = await getDocs(q);
  const rows: Sale[] = [];
  snap.forEach((d) => {
    const s = d.data() as Omit<Sale, 'id'>;
    if (Number(s.credit_amount ?? 0) <= 0 || s.status === 'cancelled') return;
    const settled = Number(s.credit_settled_amount ?? 0);
    const remaining = Math.max(0, roundMoney(Number(s.credit_amount) - settled));
    rows.push({
      id: d.id,
      ...s,
      credit_settled_amount: settled,
      remaining_credit: remaining,
    });
  });
  return rows.sort((a, b) => b.sale_date.localeCompare(a.sale_date));
}

export async function recordCreditPayment(params: {
  customerId: string;
  amount: number;
  paymentMethod: 'cash' | 'upi' | 'card' | 'bank_transfer';
  saleId?: string | null;
  reference?: string;
  notes?: string;
}): Promise<{ payment_id: string; previous_balance: number; new_balance: number }> {
  const db = requireDb();
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  const amount = roundMoney(params.amount);
  if (amount <= 0) throw new Error('Payment amount must be greater than zero');

  // Pre-fetch candidate open debt bills for this customer (FIFO oldest-first, or targeted bill first)
  const customerSalesSnap = await getDocs(
    query(collection(db, 'sales'), where('customer_id', '==', params.customerId))
  );
  const openSaleIds = customerSalesSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }))
    .filter((s) => {
      if (s.status === 'cancelled' || Number(s.credit_amount ?? 0) <= 0) return false;
      const settled = Number(s.credit_settled_amount ?? 0);
      return Number(s.credit_amount) - settled > 0.005;
    })
    .sort((a, b) => {
      if (params.saleId && a.id === params.saleId) return -1;
      if (params.saleId && b.id === params.saleId) return 1;
      return a.sale_date.localeCompare(b.sale_date);
    })
    .map((s) => s.id);

  return runTransaction(db, async (tx) => {
    const custRef = doc(db, 'customers', params.customerId);
    const saleRefs = openSaleIds.map((id) => doc(db, 'sales', id));
    const [custSnap, userSnap, ...saleSnaps] = await Promise.all([
      tx.get(custRef),
      tx.get(doc(db, 'users', user.uid)),
      ...saleRefs.map((r) => tx.get(r)),
    ]);
    if (!custSnap.exists()) throw new Error('Customer not found');

    const cust = custSnap.data() as { pending_credit?: number; profile_uid?: string };
    const currentBalance = Number(cust.pending_credit ?? 0);
    if (amount > currentBalance) {
      throw new Error(
        `Payment (${amount}) exceeds outstanding credit balance (${currentBalance})`
      );
    }

    const newBalance = roundMoney(currentBalance - amount);
    const now = new Date().toISOString();
    const paymentId = doc(collection(db, 'payments')).id;
    const staffName = userSnap.exists()
      ? String((userSnap.data() as { full_name?: string }).full_name ?? 'Staff')
      : 'Staff';

    // Allocate payment amount across open debt bills
    let unallocated = amount;
    const settledBills: Array<{ sale_id: string; invoice_number: string; amount: number }> = [];

    for (let idx = 0; idx < saleSnaps.length && unallocated > 0.005; idx++) {
      const sSnap = saleSnaps[idx];
      if (!sSnap.exists()) continue;
      const s = sSnap.data() as Sale;
      const prevSettled = Number(s.credit_settled_amount ?? 0);
      const billRemaining = Math.max(0, roundMoney(Number(s.credit_amount) - prevSettled));
      if (billRemaining <= 0) continue;

      if (params.saleId && sSnap.id === params.saleId && amount > billRemaining + 0.01) {
        // Still allow rolling excess into older bills OR inform cleanly; rolling handles multi-bill payments smoothly!
      }

      const applyAmt = Math.min(unallocated, billRemaining);
      const nextSettled = roundMoney(prevSettled + applyAmt);
      const nextRemaining = Math.max(0, roundMoney(Number(s.credit_amount) - nextSettled));
      unallocated = roundMoney(unallocated - applyAmt);

      settledBills.push({
        sale_id: sSnap.id,
        invoice_number: s.invoice_number,
        amount: applyAmt,
      });

      tx.update(saleRefs[idx], {
        credit_settled_amount: nextSettled,
        remaining_credit: nextRemaining,
        payment_status: nextRemaining <= 0 ? 'paid' : 'partial',
        updated_at: now,
      });
    }

    tx.update(custRef, { pending_credit: newBalance, updated_at: now });

    const billLabel =
      settledBills.length > 0
        ? ` (Bills: ${settledBills.map((b) => `${b.invoice_number} ₹${b.amount}`).join(', ')})`
        : '';

    tx.set(doc(db, 'payments', paymentId), {
      reference_type: 'credit_settlement',
      reference_id: params.saleId ?? params.customerId,
      customer_id: params.customerId,
      payment_method: params.paymentMethod,
      amount,
      status: 'confirmed',
      transaction_ref: params.reference ?? '',
      received_by: user.uid,
      confirmed_by: user.uid,
      payment_date: now,
      notes: (params.notes?.trim() || 'Udhar / debt settlement') + billLabel,
      created_at: now,
    });

    tx.set(doc(collection(db, 'credit_transactions')), {
      customer_id: params.customerId,
      profile_uid: cust.profile_uid ?? null,
      sale_id: settledBills[0]?.sale_id ?? params.saleId ?? null,
      invoice_number: settledBills[0]?.invoice_number ?? null,
      settled_bills: settledBills,
      payment_id: paymentId,
      transaction_type: 'payment',
      amount: -amount,
      balance_after: newBalance,
      notes: (params.notes?.trim() || `Payment received via ${params.paymentMethod}`) + billLabel,
      created_by: user.uid,
      creator: { full_name: staffName },
      created_at: now,
    });

    return {
      payment_id: paymentId,
      previous_balance: currentBalance,
      new_balance: newBalance,
    };
  });
}

export async function fetchReturns(): Promise<ReturnRecord[]> {
  const db = requireDb();
  const snap = await getDocs(query(collection(db, 'returns'), orderBy('created_at', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReturnRecord, 'id'>) }));
}

export async function processReturn(payload: {
  source_type: 'pos_sale' | 'online_order';
  sale_id?: string | null;
  order_id?: string | null;
  return_type: 'full' | 'partial';
  refund_method: 'cash' | 'upi' | 'card' | 'credit_adjustment';
  reason: string;
  items: Array<{
    product_id: string;
    quantity: number;
    refund_amount: number;
    condition: 'sellable' | 'damaged' | 'expired';
    restock: boolean;
  }>;
}): Promise<{ return_id: string; return_number: string; total_refund_amount: number }> {
  const db = requireDb();
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');
  if (!payload.reason.trim()) throw new Error('Return reason is mandatory');
  if (payload.items.length === 0) throw new Error('At least one return item is required');

  return runTransaction(db, async (tx) => {
    const sourceCollection = payload.source_type === 'pos_sale' ? 'sales' : 'online_orders';
    const sourceId = payload.source_type === 'pos_sale' ? payload.sale_id : payload.order_id;
    if (!sourceId) throw new Error('Original transaction ID is required');

    const sourceRef = doc(db, sourceCollection, sourceId);
    const [sourceSnap, settingsSnap, counterSnap, userSnap] = await Promise.all([
      tx.get(sourceRef),
      tx.get(doc(db, 'store_settings', 'main')),
      tx.get(doc(db, 'counters', 'return')),
      tx.get(doc(db, 'users', user.uid)),
    ]);

    if (!sourceSnap.exists()) throw new Error('Original bill/order not found');
    const sourceData = sourceSnap.data() as Record<string, unknown>;
    const customerId = (sourceData.customer_id as string | null) ?? null;

    const custSnap =
      payload.refund_method === 'credit_adjustment' && customerId
        ? await tx.get(doc(db, 'customers', customerId))
        : null;

    const prodRefs = payload.items.map((i) => doc(db, 'products', i.product_id));
    const prodSnaps = await Promise.all(prodRefs.map((r) => tx.get(r)));

    const settings: StoreSettings = settingsSnap.exists()
      ? { ...DEFAULT_STORE_SETTINGS, ...(settingsSnap.data() as Partial<StoreSettings>) }
      : DEFAULT_STORE_SETTINGS;
    const nextSeq = (counterSnap.exists() ? Number(counterSnap.data().seq ?? 3000) : 3000) + 1;
    const now = new Date().toISOString();
    const dateStamp = now.slice(0, 10).replace(/-/g, '');
    const returnNumber = `${settings.return_prefix}-${dateStamp}-${String(nextSeq).padStart(4, '0')}`;
    const returnId = doc(collection(db, 'returns')).id;
    const staffName = userSnap.exists()
      ? String((userSnap.data() as { full_name?: string }).full_name ?? 'Staff')
      : 'Staff';

    const originalLines =
      ((payload.source_type === 'pos_sale'
        ? sourceData.sale_items
        : sourceData.order_items) as Array<{ product_id: string; quantity: number }>) ?? [];

    let totalRefund = 0;
    const returnItems = [];

    tx.set(doc(db, 'counters', 'return'), { seq: nextSeq }, { merge: true });

    for (let idx = 0; idx < payload.items.length; idx++) {
      const req = payload.items[idx];
      const pSnap = prodSnaps[idx];
      if (!pSnap.exists()) throw new Error('Product not found');
      const p = pSnap.data() as Record<string, unknown>;

      const soldQty = originalLines
        .filter((l) => l.product_id === req.product_id)
        .reduce((s, l) => s + Number(l.quantity), 0);
      if (req.quantity > soldQty) {
        throw new Error(`Return quantity exceeds sold quantity for ${String(p.name_en)}`);
      }

      const ratio = Number(p.unit_conversion_ratio ?? 1);
      const stockQty = roundQty(req.quantity * ratio);
      const restock = req.condition === 'sellable' && req.restock;
      const refundAmt = roundMoney(req.refund_amount);
      totalRefund = roundMoney(totalRefund + refundAmt);

      returnItems.push({
        id: `ri-${idx + 1}`,
        product_id: req.product_id,
        quantity: req.quantity,
        stock_quantity: stockQty,
        refund_amount: refundAmt,
        condition: req.condition,
        restocked: restock,
        product: { name_en: String(p.name_en ?? ''), name_ta: String(p.name_ta ?? '') },
      });

      const physBefore = Number(p.physical_stock ?? 0);
      const resBefore = Number(p.reserved_stock ?? 0);

      if (Boolean(p.track_inventory ?? true)) {
        if (restock) {
          const physAfter = roundQty(physBefore + stockQty);
          tx.update(prodRefs[idx], {
            physical_stock: physAfter,
            available_stock: Math.max(0, roundQty(physAfter - resBefore)),
            updated_at: now,
          });
          tx.set(doc(collection(db, 'inventory_transactions')), {
            product_id: req.product_id,
            product_name_en: String(p.name_en ?? ''),
            stock_unit_code: String(p.stock_unit_code ?? ''),
            transaction_type: 'return_restock',
            quantity_change: stockQty,
            stock_before: physBefore,
            stock_after: physAfter,
            reserved_before: resBefore,
            reserved_after: resBefore,
            reference_type: 'return',
            reference_id: returnId,
            reason: `Restocked return ${returnNumber}: ${payload.reason}`,
            created_by: user.uid,
            created_by_name: staffName,
            created_at: now,
          });
        } else {
          tx.set(doc(collection(db, 'inventory_transactions')), {
            product_id: req.product_id,
            product_name_en: String(p.name_en ?? ''),
            stock_unit_code: String(p.stock_unit_code ?? ''),
            transaction_type: 'return_damaged',
            quantity_change: 0,
            stock_before: physBefore,
            stock_after: physBefore,
            reserved_before: resBefore,
            reserved_after: resBefore,
            reference_type: 'return',
            reference_id: returnId,
            reason: `Non-sellable return (${req.condition}) ${returnNumber}: ${payload.reason}`,
            created_by: user.uid,
            created_by_name: staffName,
            created_at: now,
          });
        }
      }
    }

    tx.set(doc(db, 'returns', returnId), {
      return_number: returnNumber,
      source_type: payload.source_type,
      sale_id: payload.sale_id ?? null,
      order_id: payload.order_id ?? null,
      customer_id: customerId,
      return_type: payload.return_type,
      total_refund_amount: totalRefund,
      refund_method: payload.refund_method,
      reason: payload.reason.trim(),
      return_items: returnItems,
      processed_by: user.uid,
      created_at: now,
    });

    if (payload.refund_method === 'credit_adjustment' && custSnap?.exists() && customerId) {
      const cust = custSnap.data() as { pending_credit?: number; profile_uid?: string };
      const curr = Number(cust.pending_credit ?? 0);
      const nextBal = Math.max(0, roundMoney(curr - totalRefund));
      tx.update(doc(db, 'customers', customerId), { pending_credit: nextBal, updated_at: now });
      tx.set(doc(collection(db, 'credit_transactions')), {
        customer_id: customerId,
        profile_uid: cust.profile_uid ?? null,
        sale_id: payload.sale_id ?? null,
        transaction_type: 'adjustment',
        amount: -Math.min(totalRefund, curr),
        balance_after: nextBal,
        notes: `Return credit adjustment ${returnNumber}`,
        created_by: user.uid,
        creator: { full_name: staffName },
        created_at: now,
      });
    }

    if (payload.source_type === 'pos_sale') {
      tx.update(sourceRef, {
        status: payload.return_type === 'full' ? 'returned' : 'partial_return',
      });
    }

    return {
      return_id: returnId,
      return_number: returnNumber,
      total_refund_amount: totalRefund,
    };
  });
}

function toIstDateKey(isoStr: string): string {
  const d = new Date(isoStr);
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function enumerateDays(startDate: string, endDate: string): string[] {
  const days: string[] = [];
  const cur = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  let guard = 0;
  while (cur <= end && guard < 90) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return days;
}

export async function fetchReportsSummary(
  startDate: string,
  endDate: string,
  options?: { canViewFinancials?: boolean; canViewSales?: boolean; canViewOrders?: boolean }
): Promise<ReportsSummary> {
  const db = requireDb();
  const canFinancial = options?.canViewFinancials ?? true;
  const canSales = options?.canViewSales ?? true;
  const canOrders = options?.canViewOrders ?? true;

  const [productsSnap, catsSnap, salesSnap, ordersSnap, paymentsSnap, expensesSnap, purchasesSnap, customersSnap] =
    await Promise.all([
      getDocs(collection(db, 'products')).catch(() => null),
      getDocs(collection(db, 'categories')).catch(() => null),
      canSales ? getDocs(collection(db, 'sales')).catch(() => null) : Promise.resolve(null),
      canOrders ? getDocs(collection(db, 'online_orders')).catch(() => null) : Promise.resolve(null),
      canSales || canFinancial ? getDocs(collection(db, 'payments')).catch(() => null) : Promise.resolve(null),
      canFinancial ? getDocs(collection(db, 'expenses')).catch(() => null) : Promise.resolve(null),
      canFinancial ? getDocs(collection(db, 'purchases')).catch(() => null) : Promise.resolve(null),
      canFinancial ? getDocs(collection(db, 'customers')).catch(() => null) : Promise.resolve(null),
    ]);

  let totalProducts = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  const productCatMap: Record<string, string> = {};
  const productInfoMap: Record<string, { name_en: string; name_ta: string }> = {};

  productsSnap?.forEach((d) => {
    const p = d.data() as Record<string, unknown>;
    if (p.soft_deleted_at || !p.is_active) return;
    totalProducts++;
    const avail = Math.max(0, Number(p.physical_stock ?? 0) - Number(p.reserved_stock ?? 0));
    const min = Number(p.min_stock_level ?? 0);
    if (avail <= 0) outOfStockCount++;
    else if (avail <= min) lowStockCount++;
    productCatMap[d.id] = String(p.category_id ?? '');
    productInfoMap[d.id] = { name_en: String(p.name_en ?? ''), name_ta: String(p.name_ta ?? '') };
  });

  const catRevenueMap: Record<string, { category_id: string; name_en: string; name_ta: string; total_revenue: number }> = {};
  catsSnap?.forEach((d) => {
    const c = d.data() as Category;
    catRevenueMap[d.id] = {
      category_id: d.id,
      name_en: c.name_en,
      name_ta: c.name_ta,
      total_revenue: 0,
    };
  });

  const dayMap: Record<string, { day: string; pos_sales: number; online_sales: number }> = {};
  for (const day of enumerateDays(startDate, endDate)) {
    dayMap[day] = { day, pos_sales: 0, online_sales: 0 };
  }

  let posSalesTotal = 0;
  let posBillsCount = 0;
  let posCashCollected = 0;
  let creditIssued = 0;
  let posCogs = 0;

  const bestSellerMap: Record<string, { product_id: string; name_en: string; name_ta: string; total_qty: number; total_revenue: number }> = {};

  salesSnap?.forEach((d) => {
    const s = d.data() as Sale;
    if (s.status === 'cancelled') return;
    const dayKey = toIstDateKey(s.sale_date);
    if (dayKey < startDate || dayKey > endDate) return;

    posBillsCount++;
    posSalesTotal = roundMoney(posSalesTotal + Number(s.total_amount));
    posCashCollected = roundMoney(posCashCollected + Number(s.paid_amount));
    creditIssued = roundMoney(creditIssued + Number(s.credit_amount));

    if (dayMap[dayKey]) {
      dayMap[dayKey].pos_sales = roundMoney(dayMap[dayKey].pos_sales + Number(s.total_amount));
    }

    for (const item of s.sale_items ?? []) {
      posCogs = roundMoney(posCogs + Number(item.quantity) * Number(item.unit_cost_snapshot || 0));
      const pInfo = productInfoMap[item.product_id] ?? {
        name_en: item.product_name_snapshot,
        name_ta: '',
      };
      bestSellerMap[item.product_id] ??= {
        product_id: item.product_id,
        name_en: pInfo.name_en,
        name_ta: pInfo.name_ta,
        total_qty: 0,
        total_revenue: 0,
      };
      bestSellerMap[item.product_id].total_qty = roundQty(
        bestSellerMap[item.product_id].total_qty + Number(item.quantity)
      );
      bestSellerMap[item.product_id].total_revenue = roundMoney(
        bestSellerMap[item.product_id].total_revenue + Number(item.line_total)
      );

      const catId = productCatMap[item.product_id];
      if (catId && catRevenueMap[catId]) {
        catRevenueMap[catId].total_revenue = roundMoney(
          catRevenueMap[catId].total_revenue + Number(item.line_total)
        );
      }
    }
  });

  let onlineOrdersCount = 0;
  let onlineDeliveredTotal = 0;
  let pendingOrdersCount = 0;
  let onlineCogs = 0;

  ordersSnap?.forEach((d) => {
    const o = d.data() as OnlineOrder & {
      order_items?: Array<{
        product_id: string;
        product_name_snapshot: string;
        quantity: number;
        unit_cost_snapshot?: number;
        line_total: number;
      }>;
    };
    if (
      ['pending', 'confirmed', 'accepted', 'preparing', 'ready_for_delivery', 'out_for_delivery'].includes(
        o.order_status
      )
    ) {
      pendingOrdersCount++;
    }
    if (o.order_status === 'cancelled') return;
    const dayKey = toIstDateKey(o.created_at);
    if (dayKey < startDate || dayKey > endDate) return;

    onlineOrdersCount++;
    if (o.order_status === 'delivered') {
      onlineDeliveredTotal = roundMoney(onlineDeliveredTotal + Number(o.total_amount));
      if (dayMap[dayKey]) {
        dayMap[dayKey].online_sales = roundMoney(
          dayMap[dayKey].online_sales + Number(o.total_amount)
        );
      }
      for (const item of o.order_items ?? []) {
        onlineCogs = roundMoney(
          onlineCogs + Number(item.quantity) * Number(item.unit_cost_snapshot || 0)
        );
        const pInfo = productInfoMap[item.product_id] ?? {
          name_en: item.product_name_snapshot,
          name_ta: '',
        };
        bestSellerMap[item.product_id] ??= {
          product_id: item.product_id,
          name_en: pInfo.name_en,
          name_ta: pInfo.name_ta,
          total_qty: 0,
          total_revenue: 0,
        };
        bestSellerMap[item.product_id].total_qty = roundQty(
          bestSellerMap[item.product_id].total_qty + Number(item.quantity)
        );
        bestSellerMap[item.product_id].total_revenue = roundMoney(
          bestSellerMap[item.product_id].total_revenue + Number(item.line_total)
        );
      }
    }
  });

  let creditCollected = 0;
  const methodMap: Record<string, { payment_method: string; total_amount: number; tx_count: number }> = {};

  paymentsSnap?.forEach((d) => {
    const p = d.data() as {
      reference_type: string;
      payment_method: string;
      amount: number;
      status: string;
      payment_date: string;
    };
    if (p.status !== 'confirmed') return;
    const dayKey = toIstDateKey(p.payment_date);
    if (dayKey < startDate || dayKey > endDate) return;

    if (p.reference_type === 'credit_settlement') {
      creditCollected = roundMoney(creditCollected + Number(p.amount));
    }
    if (['pos_sale', 'online_order', 'credit_settlement'].includes(p.reference_type)) {
      methodMap[p.payment_method] ??= {
        payment_method: p.payment_method,
        total_amount: 0,
        tx_count: 0,
      };
      methodMap[p.payment_method].total_amount = roundMoney(
        methodMap[p.payment_method].total_amount + Number(p.amount)
      );
      methodMap[p.payment_method].tx_count += 1;
    }
  });

  let expensesTotal: number | null = null;
  let purchasesTotal: number | null = null;
  let grossProfit: number | null = null;
  let netProfit: number | null = null;
  let totalPendingCredit: number | null = null;

  if (canFinancial) {
    let expSum = 0;
    expensesSnap?.forEach((d) => {
      const e = d.data() as Expense;
      if (e.expense_date >= startDate && e.expense_date <= endDate) {
        expSum = roundMoney(expSum + Number(e.amount));
      }
    });
    expensesTotal = expSum;

    let purSum = 0;
    purchasesSnap?.forEach((d) => {
      const p = d.data() as { purchase_date: string; total_amount: number };
      if (p.purchase_date >= startDate && p.purchase_date <= endDate) {
        purSum = roundMoney(purSum + Number(p.total_amount));
      }
    });
    purchasesTotal = purSum;

    grossProfit = roundMoney(posSalesTotal + onlineDeliveredTotal - (posCogs + onlineCogs));
    netProfit = roundMoney(grossProfit - expSum);

    let creditSum = 0;
    customersSnap?.forEach((d) => {
      creditSum = roundMoney(creditSum + Number((d.data() as { pending_credit?: number }).pending_credit ?? 0));
    });
    totalPendingCredit = creditSum;
  }

  return {
    start_date: startDate,
    end_date: endDate,
    pos_sales_total: posSalesTotal,
    pos_bills_count: posBillsCount,
    pos_cash_collected: posCashCollected,
    credit_issued: creditIssued,
    credit_collected: creditCollected,
    online_orders_count: onlineOrdersCount,
    online_delivered_total: onlineDeliveredTotal,
    pending_orders_count: pendingOrdersCount,
    total_products: totalProducts,
    low_stock_count: lowStockCount,
    out_of_stock_count: outOfStockCount,
    financials_visible: canFinancial,
    expenses_total: expensesTotal,
    purchases_total: purchasesTotal,
    estimated_gross_profit: grossProfit,
    estimated_net_profit: netProfit,
    total_pending_credit: totalPendingCredit,
    daily_series: Object.values(dayMap),
    payment_breakdown: Object.values(methodMap),
    best_sellers: Object.values(bestSellerMap)
      .sort((a, b) => b.total_revenue - a.total_revenue)
      .slice(0, 10),
    category_sales: Object.values(catRevenueMap).sort(
      (a, b) => b.total_revenue - a.total_revenue
    ),
  };
}
