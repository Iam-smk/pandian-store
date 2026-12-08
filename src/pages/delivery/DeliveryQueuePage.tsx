import React, { useState, useEffect, useCallback } from 'react';
import { Phone, MapPin, CheckCircle2, AlertTriangle, Truck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { fetchAssignedDeliveries, recordDeliveryOutcome } from '@/services/orderService';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import type { OnlineOrder } from '@/types/database';

export const DeliveryQueuePage: React.FC = () => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [tab, setTab] = useState<'pending' | 'completed'>('pending');
  const [failModalOrder, setFailModalOrder] = useState<OnlineOrder | null>(null);
  const [failureReason, setFailureReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await fetchAssignedDeliveries();
      setOrders(list);
    } catch (err) {
      showToast('Failed to load deliveries', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const displayed = orders.filter((o) =>
    tab === 'pending'
      ? o.order_status !== 'delivered' && o.order_status !== 'cancelled'
      : o.order_status === 'delivered' || o.delivery_assignment?.status === 'failed'
  );

  const handleOutcome = async (
    order: OnlineOrder,
    outcome: 'picked_up' | 'in_transit' | 'delivered'
  ) => {
    try {
      setBusyId(order.id);
      await recordDeliveryOutcome({
        orderId: order.id,
        outcome,
        collectedCod: order.payment_method === 'cod' ? order.total_amount : 0,
      });
      showToast(`Delivery marked ${outcome.replace('_', ' ')}`, 'success');
      await load();
    } catch (err) {
      showToast('Update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleFailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!failModalOrder || !failureReason.trim()) return;
    try {
      setBusyId(failModalOrder.id);
      await recordDeliveryOutcome({
        orderId: failModalOrder.id,
        outcome: 'failed',
        failureReason: failureReason.trim(),
      });
      showToast('Failed delivery attempt recorded', 'info');
      setFailModalOrder(null);
      setFailureReason('');
      await load();
    } catch (err) {
      showToast('Failed to record attempt', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Sivakasi Delivery Queue</h1>
        <p className="text-xs text-slate-500">
          Mobile-friendly view of deliveries assigned to you.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('pending')}
          className={`py-2.5 rounded-xl text-xs font-bold border ${
            tab === 'pending'
              ? 'bg-brand-700 text-white border-brand-700'
              : 'bg-white text-slate-700 border-cream-300'
          }`}
        >
          Active Deliveries
        </button>
        <button
          type="button"
          onClick={() => setTab('completed')}
          className={`py-2.5 rounded-xl text-xs font-bold border ${
            tab === 'completed'
              ? 'bg-brand-700 text-white border-brand-700'
              : 'bg-white text-slate-700 border-cream-300'
          }`}
        >
          Completed / Attempted
        </button>
      </div>

      <div className="space-y-3">
        {displayed.map((order) => (
          <Card key={order.id} className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-extrabold text-base text-slate-900">{order.order_number}</p>
                <p className="text-xs text-slate-500">{order.delivery_slot}</p>
              </div>
              <div className="text-right">
                <p className="font-extrabold text-brand-900">{formatINR(order.total_amount)}</p>
                <Badge variant={order.payment_method === 'cod' ? 'warning' : 'success'}>
                  {order.payment_method === 'cod'
                    ? `Collect COD ${formatINR(order.total_amount)}`
                    : order.payment_status}
                </Badge>
              </div>
            </div>

            <div className="rounded-xl bg-cream-50 p-3 text-sm space-y-1.5 border border-cream-200">
              <p className="font-bold text-slate-900">{order.address_snapshot?.recipient_name}</p>
              <a
                href={`tel:${order.address_snapshot?.phone}`}
                className="inline-flex items-center gap-1.5 text-brand-700 font-semibold text-xs"
              >
                <Phone className="w-4 h-4" />
                {order.address_snapshot?.phone}
              </a>
              <p className="flex items-start gap-1.5 text-xs text-slate-700">
                <MapPin className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
                <span>
                  {order.address_snapshot?.house_number}, {order.address_snapshot?.street},{' '}
                  {order.address_snapshot?.area_name}
                  {order.address_snapshot?.landmark
                    ? ` — Landmark: ${order.address_snapshot.landmark}`
                    : ''}
                </span>
              </p>
              {order.delivery_instructions && (
                <p className="text-xs text-amber-800 bg-amber-50 p-2 rounded-lg">
                  Note: {order.delivery_instructions}
                </p>
              )}
            </div>

            <div className="text-xs text-slate-600">
              <strong>Items ({order.order_items?.length ?? 0}):</strong>{' '}
              {(order.order_items ?? [])
                .map((i) => `${i.product_name_snapshot} (${i.quantity} ${i.unit_code_snapshot})`)
                .join(', ')}
            </div>

            {order.order_status !== 'delivered' && order.order_status !== 'cancelled' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  loading={busyId === order.id}
                  icon={<Truck className="w-4 h-4" />}
                  onClick={() => void handleOutcome(order, 'in_transit')}
                >
                  Start Delivery
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  loading={busyId === order.id}
                  icon={<AlertTriangle className="w-4 h-4" />}
                  onClick={() => setFailModalOrder(order)}
                >
                  Mark Failed
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  loading={busyId === order.id}
                  icon={<CheckCircle2 className="w-4 h-4" />}
                  onClick={() => void handleOutcome(order, 'delivered')}
                >
                  Delivered
                </Button>
              </div>
            )}
          </Card>
        ))}

        {displayed.length === 0 && (
          <Card className="py-10 text-center text-sm text-slate-400">
            No deliveries in this queue.
          </Card>
        )}
      </div>

      <Modal
        open={Boolean(failModalOrder)}
        onClose={() => setFailModalOrder(null)}
        title={`Failed Delivery — ${failModalOrder?.order_number ?? ''}`}
        size="sm"
      >
        <form onSubmit={handleFailSubmit} className="space-y-3">
          <Input
            label="Reason for Failed Attempt"
            required
            value={failureReason}
            onChange={(e) => setFailureReason(e.target.value)}
            placeholder="e.g., Customer phone unreachable / door locked"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setFailModalOrder(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={Boolean(busyId)}>
              Record Failed Attempt
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
