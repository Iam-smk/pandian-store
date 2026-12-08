import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Plus, Trash2, LogOut, ClipboardList } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/contexts/ToastContext';
import { fetchCustomerOrders, fetchDeliveryAreas } from '@/services/orderService';
import {
  deleteCustomerAddress,
  fetchCustomerAddresses,
  saveCustomerAddress,
} from '@/services/settingsService';
import { formatINR } from '@/utils/currency';
import { addressFormSchema } from '@/utils/validation';
import type { CustomerAddress, DeliveryArea, OnlineOrder } from '@/types/database';

export const CustomerAccountPage: React.FC = () => {
  const { user, profile, signOut } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [areas, setAreas] = useState<DeliveryArea[]>([]);
  const [addrModal, setAddrModal] = useState(false);

  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipient_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    house_number: '',
    street: '',
    area_id: '',
    landmark: '',
    delivery_instructions: '',
    is_default: true,
  });

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [ordList, addrList, areaList] = await Promise.all([
        fetchCustomerOrders(),
        fetchCustomerAddresses(user.uid),
        fetchDeliveryAreas(true),
      ]);
      setOrders(ordList);
      setAddresses(addrList);
      setAreas(areaList);
      if (areaList.length > 0 && !addrForm.area_id) {
        setAddrForm((prev) => ({ ...prev, area_id: areaList[0].id }));
      }
    } catch (err) {
      showToast('Failed to load account details', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [user, showToast, addrForm.area_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsed = addressFormSchema.safeParse(addrForm);
    if (!parsed.success) {
      showToast('Validation error', 'error', parsed.error.errors[0]?.message);
      return;
    }
    const chosenArea = areas.find((a) => a.id === parsed.data.area_id);
    try {
      await saveCustomerAddress(user.uid, {
        label: parsed.data.label,
        recipient_name: parsed.data.recipient_name,
        phone: parsed.data.phone,
        house_number: parsed.data.house_number,
        street: parsed.data.street,
        area_id: parsed.data.area_id,
        area_name: chosenArea?.area_name ?? 'Sivakasi',
        landmark: parsed.data.landmark ?? '',
        delivery_instructions: parsed.data.delivery_instructions ?? '',
        is_default: addrForm.is_default,
      });
      showToast('Address saved', 'success');
      setAddrModal(false);
      await load();
    } catch (err) {
      showToast('Failed to save address', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center space-y-4">
        <p className="text-slate-600">Sign in to view your orders and Sivakasi delivery addresses.</p>
        <Link to="/login">
          <Button>{t.nav.signIn}</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{profile?.full_name ?? 'My Account'}</h1>
          <p className="text-xs text-slate-500">
            {profile?.phone ?? ''} {profile?.email ? `• ${profile.email}` : ''}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          icon={<LogOut className="w-4 h-4" />}
          onClick={async () => {
            await signOut();
            navigate('/');
          }}
        >
          {t.nav.signOut}
        </Button>
      </div>

      {/* Saved Sivakasi Addresses */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-brand-700" />
            Saved Sivakasi Delivery Addresses
          </h2>
          <Button size="sm" variant="secondary" icon={<Plus className="w-4 h-4" />} onClick={() => setAddrModal(true)}>
            Add Address
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {addresses.map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-cream-300 bg-cream-50/70 p-3.5 flex justify-between gap-2 text-xs"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900">{a.label}</span>
                  {a.is_default && <Badge variant="success">Default</Badge>}
                </div>
                <p className="font-semibold text-slate-700">
                  {a.recipient_name} • {a.phone}
                </p>
                <p className="text-slate-600">
                  {a.house_number}, {a.street}, {a.area_name}
                  {a.landmark ? ` (Near ${a.landmark})` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteCustomerAddress(a.id);
                  await load();
                }}
                className="text-slate-400 hover:text-chili-600 self-start p-1"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {addresses.length === 0 && (
            <p className="text-xs text-slate-400">No saved delivery addresses yet.</p>
          )}
        </div>
      </Card>

      {/* Order History */}
      <Card className="space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-brand-700" />
          My Online Orders ({orders.length})
        </h2>
        <div className="divide-y divide-slate-100">
          {orders.map((order) => (
            <div key={order.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/orders/${order.id}`}
                    className="font-extrabold text-sm text-brand-800 hover:underline"
                  >
                    {order.order_number}
                  </Link>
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
                <p className="text-xs text-slate-500 mt-0.5">
                  {new Date(order.created_at).toLocaleString('en-IN')} • {order.order_items?.length ?? 0} items •{' '}
                  {order.delivery_slot}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-extrabold text-slate-900">{formatINR(order.total_amount)}</span>
                <Link to={`/orders/${order.id}`}>
                  <Button size="sm" variant="outline">
                    {t.storefront.trackOrder}
                  </Button>
                </Link>
              </div>
            </div>
          ))}
          {orders.length === 0 && (
            <p className="text-sm text-slate-400 py-6 text-center">
              You have not placed any online orders yet.
            </p>
          )}
        </div>
      </Card>

      <Modal open={addrModal} onClose={() => setAddrModal(false)} title="Add Sivakasi Address">
        <form onSubmit={handleSaveAddress} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Address Label"
              required
              value={addrForm.label}
              onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
              placeholder="Home / Shop / Parents"
            />
            <Select
              label="Sivakasi Area"
              required
              value={addrForm.area_id}
              onChange={(e) => setAddrForm({ ...addrForm, area_id: e.target.value })}
              options={areas.map((a) => ({ value: a.id, label: a.area_name }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Recipient Name"
              required
              value={addrForm.recipient_name}
              onChange={(e) => setAddrForm({ ...addrForm, recipient_name: e.target.value })}
            />
            <Input
              label="Mobile Number"
              required
              value={addrForm.phone}
              onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="House / Door No."
              required
              value={addrForm.house_number}
              onChange={(e) => setAddrForm({ ...addrForm, house_number: e.target.value })}
            />
            <Input
              label="Street Name"
              required
              value={addrForm.street}
              onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })}
            />
          </div>
          <Input
            label="Landmark"
            value={addrForm.landmark}
            onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAddrModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Address</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
