import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Truck,
  Phone,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import {
  assignDeliveryStaff,
  fetchAllOrders,
  fetchDeliveryStaffOptions,
  updateOnlineOrderStatus,
} from '@/services/orderService';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import type { OnlineOrder, OrderStatus } from '@/types/database';

const ALL_STATUSES: Array<OrderStatus | 'all'> = [
  'all',
  'pending',
  'confirmed',
  'accepted',
  'preparing',
  'ready_for_delivery',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

const NEXT_STATUS_ACTION: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  pending: { next: 'confirmed', label: 'Confirm & Reserve Stock' },
  confirmed: { next: 'accepted', label: 'Accept Order' },
  accepted: { next: 'preparing', label: 'Start Preparing' },
  preparing: { next: 'ready_for_delivery', label: 'Mark Ready for Delivery' },
  ready_for_delivery: { next: 'out_for_delivery', label: 'Mark Out for Delivery' },
  out_for_delivery: { next: 'delivered', label: 'Mark Delivered (Deduct Stock)' },
};

export const OrdersManagementPage: React.FC = () => {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [staffOptions, setStaffOptions] = useState<
    Array<{ id: string; full_name: string; phone: string | null }>
  >([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [orderList, staffList] = await Promise.all([
        fetchAllOrders(statusFilter),
        fetchDeliveryStaffOptions(),
      ]);
      setOrders(orderList);
      setStaffOptions(staffList);
    } catch (err) {
      showToast('Failed to load orders', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async (
    orderId: string,
    newStatus: OrderStatus,
    confirmPayment = false
  ) => {
    try {
      setBusyId(orderId);
      await updateOnlineOrderStatus({
        orderId,
        newStatus,
        confirmPayment,
      });
      showToast(`Order updated to ${newStatus.replace(/_/g, ' ')}`, 'success');
      await load();
    } catch (err) {
      showToast('Status update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const reason = window.prompt('Enter reason for cancelling this order:');
    if (!reason) return;
    try {
      setBusyId(orderId);
      await updateOnlineOrderStatus({
        orderId,
        newStatus: 'cancelled',
        notes: reason,
      });
      showToast('Order cancelled & any reserved stock released', 'info');
      await load();
    } catch (err) {
      showToast('Cancellation failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignDriver = async (orderId: string, staffId: string) => {
    if (!staffId) return;
    try {
      setBusyId(orderId);
      await assignDeliveryStaff(orderId, staffId);
      showToast('Delivery staff assigned', 'success');
      await load();
    } catch (err) {
      showToast('Assignment failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Online Orders & Stock Reservations</h1>
        <p className="text-sm text-slate-500">
          Pending orders wait for confirmation. Confirming reserves stock; cancelling releases it; delivering deducts physical stock once.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ALL_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border transition-colors ${
              statusFilter === st
                ? 'bg-brand-700 text-white border-brand-700'
                : 'bg-white text-slate-700 border-cream-300 hover:bg-cream-100'
            }`}
          >
            {st.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {orders.map((order) => {
          const nextStep = NEXT_STATUS_ACTION[order.order_status];
          return (
            <Card key={order.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-slate-900">
                      {order.order_number}
                    </span>
                    <Badge
                      variant={
                        order.order_status === 'delivered'
                          ? 'success'
                          : order.order_status === 'cancelled'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {order.order_status.replace(/_/g, ' ')}
                    </Badge>
                    {order.reservation_active && <Badge variant="info">Stock Reserved</Badge>}
                    {order.stock_deducted && <Badge variant="success">Stock Deducted</Badge>}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Placed: {new Date(order.created_at).toLocaleString('en-IN')} • Slot:{' '}
                    <strong>{order.delivery_slot}</strong>
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xl font-extrabold text-brand-900">
                    {formatINR(order.total_amount)}
                  </p>
                  <div className="flex items-center justify-end gap-1.5 mt-1">
                    <Badge variant={order.payment_status === 'paid' ? 'success' : 'warning'}>
                      {order.payment_method.toUpperCase()} — {order.payment_status.replace('_', ' ')}
                    </Badge>
                    {order.payment_reference && (
                      <span className="text-[11px] font-mono text-slate-500">
                        Ref: {order.payment_reference}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1">
                  <p className="font-bold uppercase text-slate-400">Customer & Sivakasi Address</p>
                  <p className="font-bold text-sm text-slate-900">
                    {order.address_snapshot?.recipient_name}
                  </p>
                  <p className="inline-flex items-center gap-1 text-slate-700">
                    <Phone className="w-3.5 h-3.5 text-brand-700" />
                    {order.address_snapshot?.phone}
                  </p>
                  <p className="inline-flex items-start gap-1 text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-brand-700 shrink-0 mt-0.5" />
                    <span>
                      {order.address_snapshot?.house_number}, {order.address_snapshot?.street},{' '}
                      {order.address_snapshot?.area_name}
                      {order.address_snapshot?.landmark
                        ? ` (Landmark: ${order.address_snapshot.landmark})`
                        : ''}
                    </span>
                  </p>
                </div>

                <div>
                  <p className="font-bold uppercase text-slate-400 mb-1">Ordered Items</p>
                  <ul className="space-y-1">
                    {(order.order_items ?? []).map((item) => (
                      <li key={item.id} className="flex justify-between text-slate-700">
                        <span>
                          {item.product_name_snapshot} × {item.quantity} {item.unit_code_snapshot}
                        </span>
                        <span className="font-semibold">{formatINR(item.line_total)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <p className="font-bold uppercase text-slate-400">Delivery Assignment</p>
                  <Select
                    value={order.delivery_assignment?.delivery_staff_id ?? ''}
                    placeholder="Assign delivery staff..."
                    onChange={(e) => void handleAssignDriver(order.id, e.target.value)}
                    options={staffOptions.map((s) => ({
                      value: s.id,
                      label: `${s.full_name}${s.phone ? ` (${s.phone})` : ''}`,
                    }))}
                  />
                  {order.delivery_assignment && (
                    <p className="text-[11px] text-slate-500">
                      <Truck className="w-3.5 h-3.5 inline mr-1" />
                      Status: <strong>{order.delivery_assignment.status}</strong>
                      {order.delivery_assignment.failure_reason &&
                        ` — ${order.delivery_assignment.failure_reason}`}
                    </p>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap gap-2">
                  {order.payment_status !== 'paid' && order.order_status !== 'cancelled' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyId === order.id}
                      icon={<ShieldCheck className="w-3.5 h-3.5" />}
                      onClick={() =>
                        void handleStatusChange(order.id, order.order_status, true)
                      }
                    >
                      Confirm Payment Received
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {order.order_status !== 'cancelled' && order.order_status !== 'delivered' && (
                    <Button
                      size="sm"
                      variant="danger"
                      loading={busyId === order.id}
                      icon={<XCircle className="w-3.5 h-3.5" />}
                      onClick={() => void handleCancelOrder(order.id)}
                    >
                      Cancel Order
                    </Button>
                  )}
                  {nextStep && (
                    <Button
                      size="sm"
                      variant="primary"
                      loading={busyId === order.id}
                      icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                      onClick={() => void handleStatusChange(order.id, nextStep.next, false)}
                    >
                      {nextStep.label}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          );
        })}

        {orders.length === 0 && (
          <Card className="py-12 text-center text-sm text-slate-400">
            No online orders match the selected filter.
          </Card>
        )}
      </div>
    </div>
  );
};
