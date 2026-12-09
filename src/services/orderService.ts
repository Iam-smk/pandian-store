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
  updateDoc,
  where,
} from 'firebase/firestore';
import { requireAuth, requireDb } from '@/lib/firebase';
import { DEFAULT_STORE_SETTINGS } from '@/contexts/StoreSettingsContext';
import { roundMoney, roundQty } from '@/utils/currency';
import type { Coupon, DeliveryArea, OnlineOrder, OrderStatus, StoreSettings } from '@/types/database';

export async function fetchDeliveryAreas(activeOnly = true): Promise<DeliveryArea[]> {
  const db = requireDb();
  const snap = await getDocs(
    activeOnly
      ? query(collection(db, 'delivery_areas'), where('is_active', '==', true))
      : query(collection(db, 'delivery_areas'), orderBy('area_name', 'asc'))
  );
  const list: DeliveryArea[] = [];
  snap.forEach((d) => {
    const data = d.data() as Omit<DeliveryArea, 'id'>;
    if (activeOnly && !data.is_active) return;
    list.push({ id: d.id, ...data });
  });
  return list.sort((a, b) => a.area_name.localeCompare(b.area_name));
}

export async function saveDeliveryArea(
  area: Partial<DeliveryArea> & { area_name: string }
): Promise<void> {
  const db = requireDb();
  const now = new Date().toISOString();
  if (area.id) {
    const { id, ...rest } = area;
    await updateDoc(doc(db, 'delivery_areas', id), { ...rest, updated_at: now });
  } else {
    const id = doc(collection(db, 'delivery_areas')).id;
    await setDoc(doc(db, 'delivery_areas', id), { ...area, created_at: now });
  }
}

export async function validateCouponCode(code: string, subtotal: number): Promise<Coupon> {
  const db = requireDb();
  const cleanCode = code.trim().toUpperCase();
  const snap = await getDoc(doc(db, 'coupons', cleanCode));
  if (!snap.exists()) throw new Error('Invalid or expired coupon code');

  const coupon = { id: snap.id, ...(snap.data() as Omit<Coupon, 'id'>) };
  if (!coupon.is_active) throw new Error('Coupon is inactive');
  if (coupon.valid_until && new Date(coupon.valid_until) < new Date()) {
    throw new Error('Coupon has expired');
  }
  if (coupon.usage_limit && coupon.used_count >= coupon.usage_limit) {
    throw new Error('Coupon usage limit reached');
  }
  if (subtotal < Number(coupon.min_order_amount)) {
    throw new Error(`Minimum order of ₹${coupon.min_order_amount} required for this coupon`);
  }
  return coupon;
}

export async function placeOnlineOrder(payload: {
  idempotency_key: string;
  delivery_area_id: string;
  delivery_slot: string;
  delivery_instructions?: string;
  coupon_code?: string;
  payment_method: 'cod' | 'upi' | 'card';
  payment_reference?: string;
  address_snapshot: {
    recipient_name: string;
    phone: string;
    house_number: string;
    street: string;
    area_name: string;
    landmark?: string;
    pincode?: string;
  };
  items: Array<{ product_id: string; quantity: number }>;
}): Promise<{
  order_id: string;
  order_number: string;
  total_amount: number;
  duplicate_prevented: boolean;
}> {
  const db = requireDb();
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required to place an online order');
  if (payload.items.length === 0) throw new Error('Cart is empty');

  // Ensure a customer doc exists for this Firebase Auth user before transaction
  const custQuery = await getDocs(
    query(collection(db, 'customers'), where('profile_uid', '==', user.uid), limit(1))
  );
  let customerId: string;
  if (custQuery.empty) {
    customerId = `cust-${user.uid}`;
    await setDoc(
      doc(db, 'customers', customerId),
      {
        profile_id: user.uid,
        profile_uid: user.uid,
        full_name: payload.address_snapshot.recipient_name,
        phone: payload.address_snapshot.phone,
        email: user.email ?? '',
        default_address: `${payload.address_snapshot.house_number}, ${payload.address_snapshot.street}`,
        area: payload.address_snapshot.area_name,
        notes: '',
        credit_limit: 5000,
        pending_credit: 0,
        is_active: true,
        created_at: new Date().toISOString(),
      },
      { merge: true }
    );
  } else {
    customerId = custQuery.docs[0].id;
  }

  return runTransaction(db, async (tx) => {
    const idemRef = doc(db, 'idempotency_keys', `order_${payload.idempotency_key}`);
    const idemSnap = await tx.get(idemRef);
    if (idemSnap.exists()) {
      const prev = idemSnap.data() as {
        order_id: string;
        order_number: string;
        total_amount: number;
      };
      return { ...prev, duplicate_prevented: true };
    }

    const [settingsSnap, areaSnap, counterSnap] = await Promise.all([
      tx.get(doc(db, 'store_settings', 'main')),
      tx.get(doc(db, 'delivery_areas', payload.delivery_area_id)),
      tx.get(doc(db, 'counters', 'order')),
    ]);

    const settings: StoreSettings = settingsSnap.exists()
      ? { ...DEFAULT_STORE_SETTINGS, ...(settingsSnap.data() as Partial<StoreSettings>) }
      : DEFAULT_STORE_SETTINGS;

    if (payload.payment_method === 'card' && !settings.enable_card_online) {
      throw new Error('Online card payments are currently disabled in store settings');
    }

    if (!areaSnap.exists() || !(areaSnap.data() as DeliveryArea).is_active) {
      throw new Error('Delivery is unavailable in the selected area. We serve Sivakasi local zones only.');
    }
    const area = { id: areaSnap.id, ...(areaSnap.data() as Omit<DeliveryArea, 'id'>) };

    const couponCode = (payload.coupon_code ?? '').trim().toUpperCase();
    const couponSnap = couponCode ? await tx.get(doc(db, 'coupons', couponCode)) : null;

    const prodRefs = payload.items.map((i) => doc(db, 'products', i.product_id));
    const prodSnaps = await Promise.all(prodRefs.map((r) => tx.get(r)));

    let subtotal = 0;
    let taxTotal = 0;
    const orderItems = [];

    for (let idx = 0; idx < payload.items.length; idx++) {
      const req = payload.items[idx];
      const pSnap = prodSnaps[idx];
      if (!pSnap.exists()) throw new Error('Product not found');
      const p = pSnap.data() as Record<string, unknown>;
      if (!p.is_active || !p.is_visible_online || p.soft_deleted_at) {
        throw new Error(`${String(p.name_en)} is unavailable for online ordering`);
      }

      const qty = roundQty(req.quantity);
      if (qty <= 0) throw new Error('Invalid quantity');

      const ratio = Number(p.unit_conversion_ratio ?? 1);
      const stockReq = roundQty(qty * ratio);
      const avail = Math.max(0, Number(p.physical_stock ?? 0) - Number(p.reserved_stock ?? 0));

      if (Boolean(p.track_inventory ?? true) && avail < stockReq) {
        throw new Error(
          `Insufficient stock for ${String(p.name_en)} (available: ${avail}, requested: ${stockReq})`
        );
      }

      const unitPrice = Number(p.selling_price ?? 0);
      const lineSub = roundMoney(qty * unitPrice);
      const taxRate = Number(p.tax_rate ?? 0);
      const lineTax = settings.tax_enabled && taxRate > 0 ? roundMoney((lineSub * taxRate) / 100) : 0;

      subtotal = roundMoney(subtotal + lineSub);
      taxTotal = roundMoney(taxTotal + lineTax);

      orderItems.push({
        id: `oi-${idx + 1}`,
        product_id: req.product_id,
        product_name_snapshot: String(p.name_en ?? ''),
        unit_code_snapshot: String(p.selling_unit_code ?? 'piece'),
        quantity: qty,
        stock_quantity_required: stockReq,
        unit_price: unitPrice,
        unit_cost_snapshot: 0,
        line_total: lineSub,
      });
    }

    if (subtotal < area.min_order_amount) {
      throw new Error(`Minimum order amount for ${area.area_name} is ₹${area.min_order_amount}`);
    }

    let discountAmount = 0;
    if (couponCode && couponSnap) {
      if (!couponSnap.exists()) throw new Error(`Coupon ${couponCode} is invalid`);
      const c = couponSnap.data() as Coupon;
      if (!c.is_active) throw new Error('Coupon is inactive');
      if (c.usage_limit && c.used_count >= c.usage_limit) {
        throw new Error('Coupon usage limit reached');
      }
      if (subtotal < c.min_order_amount) {
        throw new Error(`Minimum order of ₹${c.min_order_amount} required for ${couponCode}`);
      }
      if (c.discount_type === 'percentage') {
        discountAmount = roundMoney((subtotal * c.discount_value) / 100);
        if (c.max_discount_amount) {
          discountAmount = Math.min(discountAmount, c.max_discount_amount);
        }
      } else {
        discountAmount = Math.min(c.discount_value, subtotal);
      }
      tx.update(doc(db, 'coupons', couponCode), { used_count: (c.used_count || 0) + 1 });
    }

    const deliveryFee =
      subtotal >= area.free_delivery_threshold ? 0 : Number(area.delivery_fee);
    const totalAmount = roundMoney(
      Math.max(subtotal - discountAmount, 0) + deliveryFee + taxTotal
    );

    const nextSeq = (counterSnap.exists() ? Number(counterSnap.data().seq ?? 5000) : 5000) + 1;
    const now = new Date().toISOString();
    const dateStamp = now.slice(0, 10).replace(/-/g, '');
    const orderNumber = `${settings.order_prefix}-${dateStamp}-${String(nextSeq).padStart(4, '0')}`;
    const orderId = doc(collection(db, 'online_orders')).id;
    const payRef = (payload.payment_reference ?? '').trim();

    tx.set(doc(db, 'counters', 'order'), { seq: nextSeq }, { merge: true });

    // Pending orders do NOT consume or reserve physical stock until confirmed
    tx.set(doc(db, 'online_orders', orderId), {
      order_number: orderNumber,
      idempotency_key: payload.idempotency_key,
      customer_id: customerId,
      customer_uid: user.uid,
      address_snapshot: payload.address_snapshot,
      delivery_area_id: area.id,
      delivery_area: area,
      delivery_slot: payload.delivery_slot || 'Standard Same-Day Slot',
      delivery_instructions: payload.delivery_instructions ?? '',
      subtotal,
      discount_amount: discountAmount,
      coupon_code: couponCode || null,
      delivery_fee: deliveryFee,
      tax_amount: taxTotal,
      total_amount: totalAmount,
      payment_method: payload.payment_method,
      payment_status:
        payload.payment_method === 'upi' && payRef ? 'pending_verification' : 'unpaid',
      payment_reference: payRef,
      order_status: 'pending',
      reservation_active: false,
      stock_deducted: false,
      cancelled_reason: '',
      order_items: orderItems,
      order_status_history: [
        {
          id: 'hist-1',
          from_status: null,
          to_status: 'pending',
          notes: 'Order placed by customer',
          created_at: now,
        },
      ],
      delivery_assignment: null,
      created_at: now,
      updated_at: now,
    });

    const result = {
      order_id: orderId,
      order_number: orderNumber,
      total_amount: totalAmount,
      duplicate_prevented: false,
    };
    tx.set(idemRef, { ...result, created_at: now });
    return result;
  });
}

export async function fetchCustomerOrders(): Promise<OnlineOrder[]> {
  const db = requireDb();
  const auth = requireAuth();
  if (!auth.currentUser) return [];
  const snap = await getDocs(
    query(collection(db, 'online_orders'), where('customer_uid', '==', auth.currentUser.uid))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<OnlineOrder, 'id'>) }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function fetchOrderDetail(orderId: string): Promise<OnlineOrder> {
  const db = requireDb();
  const snap = await getDoc(doc(db, 'online_orders', orderId));
  if (!snap.exists()) throw new Error('Order not found');
  return { id: snap.id, ...(snap.data() as Omit<OnlineOrder, 'id'>) };
}

export async function fetchAllOrders(statusFilter?: OrderStatus | 'all'): Promise<OnlineOrder[]> {
  const db = requireDb();
  const q =
    statusFilter && statusFilter !== 'all'
      ? query(collection(db, 'online_orders'), where('order_status', '==', statusFilter), limit(150))
      : query(collection(db, 'online_orders'), orderBy('created_at', 'desc'), limit(150));

  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<OnlineOrder, 'id'>) }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function updateOnlineOrderStatus(params: {
  orderId: string;
  newStatus: OrderStatus;
  notes?: string;
  confirmPayment?: boolean;
}): Promise<void> {
  const db = requireDb();
  const auth = requireAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

  await runTransaction(db, async (tx) => {
    const orderRef = doc(db, 'online_orders', params.orderId);
    const [orderSnap, userSnap] = await Promise.all([
      tx.get(orderRef),
      tx.get(doc(db, 'users', user.uid)),
    ]);
    if (!orderSnap.exists()) throw new Error('Order not found');

    const order = orderSnap.data() as OnlineOrder & { customer_uid?: string };
    const oldStatus = order.order_status;
    if (oldStatus === 'cancelled') throw new Error('Cancelled order cannot change status');
    if (oldStatus === 'delivered' && params.newStatus !== 'delivered') {
      throw new Error('Delivered order cannot revert; use Returns workflow instead');
    }

    const orderItems = order.order_items ?? [];
    const prodRefs = orderItems.map((i) => doc(db, 'products', i.product_id));
    const prodSnaps = await Promise.all(prodRefs.map((r) => tx.get(r)));
    const staffName = userSnap.exists()
      ? String((userSnap.data() as { full_name?: string }).full_name ?? 'Staff')
      : 'Staff';
    const now = new Date().toISOString();

    let reservationActive = Boolean(order.reservation_active);
    let stockDeducted = Boolean(order.stock_deducted);
    let paymentStatus = order.payment_status;

    const shouldReserve =
      ['confirmed', 'accepted', 'preparing', 'ready_for_delivery', 'out_for_delivery', 'delivered'].includes(
        params.newStatus
      ) &&
      !reservationActive &&
      !stockDeducted;

    const shouldRelease =
      params.newStatus === 'cancelled' && reservationActive && !stockDeducted;

    const shouldDeduct = params.newStatus === 'delivered' && !stockDeducted;

    if (shouldReserve) {
      for (let idx = 0; idx < orderItems.length; idx++) {
        const oi = orderItems[idx];
        const p = prodSnaps[idx].data() as Record<string, unknown>;
        if (!p || !Boolean(p.track_inventory ?? true)) continue;
        const phys = Number(p.physical_stock ?? 0);
        const res = Number(p.reserved_stock ?? 0);
        const avail = phys - res;
        if (avail < oi.stock_quantity_required) {
          throw new Error(
            `Cannot reserve stock for ${oi.product_name_snapshot} (available: ${avail}, required: ${oi.stock_quantity_required})`
          );
        }
        const nextRes = roundQty(res + oi.stock_quantity_required);
        tx.update(prodRefs[idx], {
          reserved_stock: nextRes,
          available_stock: Math.max(0, roundQty(phys - nextRes)),
          updated_at: now,
        });
        tx.set(doc(collection(db, 'inventory_transactions')), {
          product_id: oi.product_id,
          product_name_en: oi.product_name_snapshot,
          stock_unit_code: oi.unit_code_snapshot,
          transaction_type: 'online_reserve',
          quantity_change: 0,
          stock_before: phys,
          stock_after: phys,
          reserved_before: res,
          reserved_after: nextRes,
          reference_type: 'online_order',
          reference_id: params.orderId,
          reason: `Reserved for order ${order.order_number}`,
          created_by: user.uid,
          created_by_name: staffName,
          created_at: now,
        });
      }
      reservationActive = true;
    }

    if (shouldRelease) {
      for (let idx = 0; idx < orderItems.length; idx++) {
        const oi = orderItems[idx];
        const p = prodSnaps[idx].data() as Record<string, unknown>;
        if (!p || !Boolean(p.track_inventory ?? true)) continue;
        const phys = Number(p.physical_stock ?? 0);
        const res = Number(p.reserved_stock ?? 0);
        const nextRes = Math.max(0, roundQty(res - oi.stock_quantity_required));
        tx.update(prodRefs[idx], {
          reserved_stock: nextRes,
          available_stock: Math.max(0, roundQty(phys - nextRes)),
          updated_at: now,
        });
        tx.set(doc(collection(db, 'inventory_transactions')), {
          product_id: oi.product_id,
          product_name_en: oi.product_name_snapshot,
          stock_unit_code: oi.unit_code_snapshot,
          transaction_type: 'online_release',
          quantity_change: 0,
          stock_before: phys,
          stock_after: phys,
          reserved_before: res,
          reserved_after: nextRes,
          reference_type: 'online_order',
          reference_id: params.orderId,
          reason: `Reservation released on cancellation of ${order.order_number}`,
          created_by: user.uid,
          created_by_name: staffName,
          created_at: now,
        });
      }
      reservationActive = false;
    }

    if (shouldDeduct) {
      for (let idx = 0; idx < orderItems.length; idx++) {
        const oi = orderItems[idx];
        const p = prodSnaps[idx].data() as Record<string, unknown>;
        if (!p || !Boolean(p.track_inventory ?? true)) continue;
        const phys = Number(p.physical_stock ?? 0);
        const res = Number(p.reserved_stock ?? 0);
        if (phys < oi.stock_quantity_required) {
          throw new Error(`Physical stock insufficient to fulfill ${oi.product_name_snapshot}`);
        }
        const nextPhys = roundQty(phys - oi.stock_quantity_required);
        const nextRes = reservationActive
          ? Math.max(0, roundQty(res - oi.stock_quantity_required))
          : res;
        tx.update(prodRefs[idx], {
          physical_stock: nextPhys,
          reserved_stock: nextRes,
          available_stock: Math.max(0, roundQty(nextPhys - nextRes)),
          updated_at: now,
        });
        tx.set(doc(collection(db, 'inventory_transactions')), {
          product_id: oi.product_id,
          product_name_en: oi.product_name_snapshot,
          stock_unit_code: oi.unit_code_snapshot,
          transaction_type: 'online_sale_out',
          quantity_change: -oi.stock_quantity_required,
          stock_before: phys,
          stock_after: nextPhys,
          reserved_before: res,
          reserved_after: nextRes,
          reference_type: 'online_order',
          reference_id: params.orderId,
          reason: `Delivered order ${order.order_number}`,
          created_by: user.uid,
          created_by_name: staffName,
          created_at: now,
        });
      }
      stockDeducted = true;
      reservationActive = false;
    }

    if (params.confirmPayment && paymentStatus !== 'paid') {
      tx.set(doc(db, 'payments', `ord_pay_${params.orderId}`), {
        reference_type: 'online_order',
        reference_id: params.orderId,
        customer_id: order.customer_id,
        payment_method: order.payment_method === 'cod' ? 'cash' : order.payment_method,
        amount: order.total_amount,
        status: 'confirmed',
        transaction_ref: order.payment_reference ?? '',
        received_by: user.uid,
        confirmed_by: user.uid,
        payment_date: now,
        notes: `Online order payment confirmed: ${order.order_number}`,
        created_at: now,
      });
      paymentStatus = 'paid';
    }

    const nextHistory = [...(order.order_status_history ?? [])];
    if (oldStatus !== params.newStatus) {
      nextHistory.push({
        id: `hist-${nextHistory.length + 1}`,
        from_status: oldStatus,
        to_status: params.newStatus,
        notes: params.notes ?? '',
        created_at: now,
      });
    }

    tx.update(orderRef, {
      order_status: params.newStatus,
      reservation_active: reservationActive,
      stock_deducted: stockDeducted,
      payment_status: paymentStatus,
      cancelled_reason:
        params.newStatus === 'cancelled'
          ? params.notes || order.cancelled_reason || ''
          : order.cancelled_reason || '',
      order_status_history: nextHistory,
      updated_at: now,
    });
  });
}

export async function assignDeliveryStaff(
  orderId: string,
  staffProfileId: string
): Promise<void> {
  const db = requireDb();
  const auth = requireAuth();
  const [staffSnap] = await Promise.all([getDoc(doc(db, 'users', staffProfileId))]);
  const staff = staffSnap.exists()
    ? (staffSnap.data() as { full_name?: string; phone?: string | null })
    : {};

  await updateDoc(doc(db, 'online_orders', orderId), {
    delivery_assignment: {
      id: orderId,
      delivery_staff_id: staffProfileId,
      assigned_by: auth.currentUser?.uid ?? null,
      assigned_at: new Date().toISOString(),
      delivered_at: null,
      status: 'assigned',
      failure_reason: '',
      delivery_notes: '',
      collected_cod_amount: 0,
      staff: { full_name: staff.full_name ?? 'Delivery Staff', phone: staff.phone ?? null },
    },
    updated_at: new Date().toISOString(),
  });
}

export async function fetchDeliveryStaffOptions(): Promise<
  Array<{ id: string; full_name: string; phone: string | null }>
> {
  const db = requireDb();
  const snap = await getDocs(
    query(
      collection(db, 'users'),
      where('role', 'in', ['delivery_staff', 'manager', 'owner']),
      where('is_active', '==', true)
    )
  );
  return snap.docs.map((d) => {
    const u = d.data() as { full_name?: string; phone?: string | null };
    return { id: d.id, full_name: u.full_name ?? 'Staff', phone: u.phone ?? null };
  });
}

export async function fetchAssignedDeliveries(): Promise<OnlineOrder[]> {
  const db = requireDb();
  const auth = requireAuth();
  if (!auth.currentUser) return [];

  const snap = await getDocs(
    query(
      collection(db, 'online_orders'),
      where('delivery_assignment.delivery_staff_id', '==', auth.currentUser.uid)
    )
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<OnlineOrder, 'id'>) }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function recordDeliveryOutcome(params: {
  orderId: string;
  outcome: 'picked_up' | 'in_transit' | 'delivered' | 'failed';
  failureReason?: string;
  notes?: string;
  collectedCod?: number;
}): Promise<void> {
  const db = requireDb();
  const orderRef = doc(db, 'online_orders', params.orderId);
  const snap = await getDoc(orderRef);
  if (!snap.exists()) throw new Error('Order not found');
  const order = snap.data() as OnlineOrder;
  const now = new Date().toISOString();

  if (params.outcome === 'failed') {
    if (!params.failureReason?.trim()) {
      throw new Error('Failure reason is required when marking a delivery failed');
    }
    await updateDoc(orderRef, {
      'delivery_assignment.status': 'failed',
      'delivery_assignment.failure_reason': params.failureReason.trim(),
      'delivery_assignment.delivery_notes': params.notes ?? '',
      order_status_history: [
        ...(order.order_status_history ?? []),
        {
          id: `hist-${(order.order_status_history?.length ?? 0) + 1}`,
          from_status: order.order_status,
          to_status: order.order_status,
          notes: `Delivery attempt failed: ${params.failureReason.trim()}`,
          created_at: now,
        },
      ],
      updated_at: now,
    });
    return;
  }

  if (params.outcome === 'delivered') {
    await updateDoc(orderRef, {
      'delivery_assignment.status': 'delivered',
      'delivery_assignment.delivered_at': now,
      'delivery_assignment.delivery_notes': params.notes ?? '',
      'delivery_assignment.collected_cod_amount':
        order.payment_method === 'cod' ? params.collectedCod || order.total_amount : 0,
    });
    await updateOnlineOrderStatus({
      orderId: params.orderId,
      newStatus: 'delivered',
      notes: params.notes || 'Delivered by delivery staff',
      confirmPayment: order.payment_method === 'cod' || order.payment_status === 'paid',
    });
    return;
  }

  await updateDoc(orderRef, {
    'delivery_assignment.status': params.outcome,
    'delivery_assignment.picked_up_at': order.delivery_assignment?.picked_up_at ?? now,
    'delivery_assignment.delivery_notes': params.notes ?? '',
    updated_at: now,
  });
  if (order.order_status !== 'out_for_delivery') {
    await updateOnlineOrderStatus({
      orderId: params.orderId,
      newStatus: 'out_for_delivery',
      notes: 'Out for delivery',
      confirmPayment: false,
    });
  }
}
