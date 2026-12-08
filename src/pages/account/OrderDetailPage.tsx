import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, ArrowLeft, XCircle } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { fetchOrderDetail, updateOnlineOrderStatus } from '@/services/orderService';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINRExact } from '@/utils/currency';
import type { OnlineOrder, OrderStatus } from '@/types/database';

const PROGRESS_STEPS: OrderStatus[] = [
  'pending',
  'confirmed',
  'accepted',
  'preparing',
  'ready_for_delivery',
  'out_for_delivery',
  'delivered',
];

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [order, setOrder] = useState<OnlineOrder | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await fetchOrderDetail(id);
      setOrder(data);
    } catch (err) {
      showToast('Order not found', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [id, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCancel = async () => {
    if (!order || order.order_status !== 'pending') return;
    if (!window.confirm('Cancel this pending order?')) return;
    try {
      setCancelling(true);
      await updateOnlineOrderStatus({
        orderId: order.id,
        newStatus: 'cancelled',
        notes: 'Cancelled by customer',
      });
      showToast('Order cancelled', 'info');
      await load();
    } catch (err) {
      showToast('Cancellation failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setCancelling(false);
    }
  };

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center text-slate-500">
        Loading order details...
      </div>
    );
  }

  const currentIdx = PROGRESS_STEPS.indexOf(order.order_status);

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/account" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700">
          <ArrowLeft className="w-4 h-4" />
          Back to My Orders
        </Link>
        {order.order_status === 'pending' && (
          <Button
            size="sm"
            variant="danger"
            loading={cancelling}
            icon={<XCircle className="w-4 h-4" />}
            onClick={() => void handleCancel()}
          >
            Cancel Order
          </Button>
        )}
      </div>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">{order.order_number}</h1>
            <p className="text-xs text-slate-500">
              Ordered on {new Date(order.created_at).toLocaleString('en-IN')} • Slot:{' '}
              {order.delivery_slot}
            </p>
          </div>
          <Badge
            variant={
              order.order_status === 'delivered'
                ? 'success'
                : order.order_status === 'cancelled'
                  ? 'danger'
                  : 'warning'
            }
          >
            {t.orderStatus[order.order_status]}
          </Badge>
        </div>

        {/* Live Status Progress */}
        {order.order_status === 'cancelled' ? (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-chili-600">
            Order was cancelled. {order.cancelled_reason && `Reason: ${order.cancelled_reason}`}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 pt-2">
            {PROGRESS_STEPS.map((step, idx) => {
              const reached = idx <= currentIdx;
              return (
                <div
                  key={step}
                  className={`rounded-xl p-2 text-center border text-[11px] font-semibold ${
                    reached
                      ? 'bg-brand-50 border-brand-200 text-brand-900'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                  {reached ? (
                    <CheckCircle2 className="w-4 h-4 text-brand-700 mx-auto mb-1" />
                  ) : (
                    <Clock className="w-4 h-4 mx-auto mb-1" />
                  )}
                  <span className="leading-tight block">{t.orderStatus[step]}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card className="space-y-2 text-sm">
          <h2 className="font-bold text-slate-900">Delivery Address</h2>
          <p className="font-semibold">{order.address_snapshot?.recipient_name}</p>
          <p className="text-slate-600">{order.address_snapshot?.phone}</p>
          <p className="text-slate-600">
            {order.address_snapshot?.house_number}, {order.address_snapshot?.street},{' '}
            {order.address_snapshot?.area_name}
          </p>
          {order.address_snapshot?.landmark && (
            <p className="text-xs text-slate-500">Landmark: {order.address_snapshot.landmark}</p>
          )}
        </Card>

        <Card className="space-y-2 text-sm">
          <h2 className="font-bold text-slate-900">Payment Summary</h2>
          <div className="flex justify-between">
            <span className="text-slate-600">Method</span>
            <span className="font-semibold uppercase">{order.payment_method}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Payment Status</span>
            <Badge variant={order.payment_status === 'paid' ? 'success' : 'warning'}>
              {order.payment_status.replace('_', ' ')}
            </Badge>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold text-base">
            <span>Total</span>
            <span className="text-brand-900">{formatINRExact(order.total_amount)}</span>
          </div>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="font-bold text-slate-900 text-sm">Ordered Items</h2>
        <div className="divide-y divide-slate-100 text-sm">
          {(order.order_items ?? []).map((item) => (
            <div key={item.id} className="py-2.5 flex justify-between">
              <span>
                {item.product_name_snapshot} × {item.quantity} {item.unit_code_snapshot}
              </span>
              <span className="font-bold">{formatINRExact(item.line_total)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
