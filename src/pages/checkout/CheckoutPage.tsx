import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, CheckCircle2, AlertCircle, Tag } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/contexts/ToastContext';
import {
  fetchDeliveryAreas,
  placeOnlineOrder,
  validateCouponCode,
} from '@/services/orderService';
import { fetchCustomerAddresses } from '@/services/settingsService';
import { formatINR, formatINRExact, roundMoney } from '@/utils/currency';
import { addressFormSchema } from '@/utils/validation';
import type { Coupon, CustomerAddress, DeliveryArea, OnlinePaymentMethod } from '@/types/database';

export const CheckoutPage: React.FC = () => {
  const { items, subtotal, clearCart } = useCart();
  const { user, profile } = useAuth();
  const { settings } = useStoreSettings();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [areas, setAreas] = useState<DeliveryArea[]>([]);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [areaId, setAreaId] = useState<string>('');
  const [recipientName, setRecipientName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [houseNumber, setHouseNumber] = useState('');
  const [street, setStreet] = useState('');
  const [landmark, setLandmark] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [deliverySlot, setDeliverySlot] = useState(
    settings.delivery_time_slots[0] ?? '10:00 AM - 01:00 PM'
  );

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<OnlinePaymentMethod>('cod');
  const [upiRef, setUpiRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState<string>(() => crypto.randomUUID());

  useEffect(() => {
    fetchDeliveryAreas(true)
      .then((list) => {
        setAreas(list);
        if (list.length > 0 && !areaId) setAreaId(list[0].id);
      })
      .catch(() => {});

    if (user) {
      fetchCustomerAddresses(user.uid)
        .then((addrs) => {
          setSavedAddresses(addrs);
          const def = addrs.find((a) => a.is_default) ?? addrs[0];
          if (def) {
            setSelectedAddressId(def.id);
            setRecipientName(def.recipient_name);
            setPhone(def.phone);
            setHouseNumber(def.house_number);
            setStreet(def.street);
            setLandmark(def.landmark);
            if (def.area_id) setAreaId(def.area_id);
          }
        })
        .catch(() => {});
    }
  }, [user, areaId]);

  const selectedArea = useMemo(
    () => areas.find((a) => a.id === areaId) ?? null,
    [areas, areaId]
  );

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.discount_type === 'percentage') {
      const pct = roundMoney(subtotal * (appliedCoupon.discount_value / 100));
      return appliedCoupon.max_discount_amount
        ? Math.min(pct, appliedCoupon.max_discount_amount)
        : pct;
    }
    return Math.min(appliedCoupon.discount_value, subtotal);
  }, [appliedCoupon, subtotal]);

  const deliveryFee = useMemo(() => {
    if (!selectedArea) return settings.default_delivery_fee;
    return subtotal >= selectedArea.free_delivery_threshold ? 0 : selectedArea.delivery_fee;
  }, [selectedArea, subtotal, settings.default_delivery_fee]);

  const finalTotal = roundMoney(Math.max(subtotal - discountAmount, 0) + deliveryFee);

  const belowMinOrder = selectedArea ? subtotal < selectedArea.min_order_amount : false;

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    try {
      const coupon = await validateCouponCode(couponInput, subtotal);
      setAppliedCoupon(coupon);
      showToast(`Coupon ${coupon.code} applied!`, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      showToast('Invalid coupon', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSelectSavedAddress = (id: string) => {
    setSelectedAddressId(id);
    const addr = savedAddresses.find((a) => a.id === id);
    if (!addr) return;
    setRecipientName(addr.recipient_name);
    setPhone(addr.phone);
    setHouseNumber(addr.house_number);
    setStreet(addr.street);
    setLandmark(addr.landmark);
    if (addr.area_id) setAreaId(addr.area_id);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: '/checkout' } });
      return;
    }
    if (items.length === 0 || submitting) return;

    if (!selectedArea) {
      showToast('Delivery is restricted to configured Sivakasi areas', 'error');
      return;
    }
    if (belowMinOrder) {
      showToast(
        `Minimum order for ${selectedArea.area_name} is ${formatINR(selectedArea.min_order_amount)}`,
        'error'
      );
      return;
    }

    const parsed = addressFormSchema.safeParse({
      label: 'Delivery',
      recipient_name: recipientName,
      phone,
      house_number: houseNumber,
      street,
      area_id: areaId,
      landmark,
      delivery_instructions: deliveryInstructions,
    });

    if (!parsed.success) {
      showToast('Address error', 'error', parsed.error.errors[0]?.message);
      return;
    }

    try {
      setSubmitting(true);
      const res = await placeOnlineOrder({
        idempotency_key: idempotencyKey,
        delivery_area_id: selectedArea.id,
        delivery_slot: deliverySlot,
        delivery_instructions: deliveryInstructions,
        coupon_code: appliedCoupon?.code,
        payment_method: paymentMethod,
        payment_reference: paymentMethod === 'upi' ? upiRef : '',
        address_snapshot: {
          recipient_name: parsed.data.recipient_name,
          phone: parsed.data.phone,
          house_number: parsed.data.house_number,
          street: parsed.data.street,
          area_name: selectedArea.area_name,
          landmark: parsed.data.landmark,
          pincode: selectedArea.pincode,
        },
        items: items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
      });

      clearCart();
      showToast(t.storefront.orderPlacedSuccess, 'success', `Order #${res.order_number}`);
      navigate(`/orders/${res.order_id}`);
    } catch (err) {
      showToast('Order could not be placed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center space-y-3">
        <p className="text-slate-600">Your cart is empty.</p>
        <Link to="/shop">
          <Button>Browse Store</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-900">Sivakasi Local Delivery Checkout</h1>

      {!user && (
        <Card className="bg-amber-50 border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-amber-900">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>Please sign in with your mobile/email account to place and track your order.</span>
          </div>
          <Link to="/login" state={{ from: '/checkout' }}>
            <Button size="sm">Sign In to Continue</Button>
          </Link>
        </Card>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-brand-700" />
              <h2 className="text-base font-bold text-slate-900">1. Delivery Area & Address (Sivakasi)</h2>
            </div>

            {savedAddresses.length > 0 && (
              <Select
                label="Use Saved Address"
                value={selectedAddressId}
                placeholder="Choose saved address or enter manually below..."
                onChange={(e) => handleSelectSavedAddress(e.target.value)}
                options={savedAddresses.map((a) => ({
                  value: a.id,
                  label: `${a.label} — ${a.house_number}, ${a.street}, ${a.area_name}`,
                }))}
              />
            )}

            <Select
              label={t.storefront.selectDeliveryArea}
              required
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              options={areas.map((a) => ({
                value: a.id,
                label: `${a.area_name} (${a.pincode}) — Fee ₹${a.delivery_fee} (Free ≥ ₹${a.free_delivery_threshold})`,
              }))}
            />

            {selectedArea && (
              <div className="rounded-xl bg-brand-50/70 border border-brand-100 p-3 text-xs text-brand-900">
                Serviceable Sivakasi zone • Est. delivery ~{selectedArea.estimated_time_minutes} mins • Min order {formatINR(selectedArea.min_order_amount)}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Recipient Name"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
              />
              <Input
                label="10-Digit Mobile Number"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="House / Door No."
                required
                value={houseNumber}
                onChange={(e) => setHouseNumber(e.target.value)}
                placeholder="e.g., 14/2B"
              />
              <Input
                label="Street / Colony"
                required
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="e.g., Velayutham Road"
              />
            </div>

            <Input
              label="Nearby Landmark"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder="e.g., Near Bus Stand / Kali Amman Kovil"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label={t.storefront.deliverySlot}
                value={deliverySlot}
                onChange={(e) => setDeliverySlot(e.target.value)}
                options={settings.delivery_time_slots.map((s) => ({ value: s, label: s }))}
              />
              <Input
                label={t.storefront.deliveryInstructions}
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Call on arrival"
              />
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">2. {t.storefront.paymentMethod}</h2>
            <div className="space-y-2.5 text-sm">
              <label className="flex items-center gap-3 rounded-xl border p-3 cursor-pointer hover:bg-cream-50">
                <input
                  type="radio"
                  name="payMethod"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                />
                <div>
                  <p className="font-bold text-slate-900">{t.storefront.cod}</p>
                  <p className="text-xs text-slate-500">Pay cash or UPI at your doorstep on delivery</p>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-xl border p-3 cursor-pointer hover:bg-cream-50">
                <input
                  type="radio"
                  name="payMethod"
                  checked={paymentMethod === 'upi'}
                  onChange={() => setPaymentMethod('upi')}
                  className="mt-1"
                />
                <div className="flex-1 space-y-2">
                  <p className="font-bold text-slate-900">{t.storefront.upiPayment}</p>
                  <p className="text-xs text-slate-500">{t.storefront.upiInstructions}</p>
                  {paymentMethod === 'upi' && (
                    <div className="rounded-xl bg-cream-50 border border-cream-300 p-3 space-y-2">
                      {settings.upi_id && (
                        <p className="text-xs font-bold text-brand-900">
                          Store UPI ID: <code className="font-mono bg-white px-2 py-0.5 rounded">{settings.upi_id}</code>
                        </p>
                      )}
                      {settings.upi_qr_url && (
                        <img src={settings.upi_qr_url} alt="Store UPI QR" className="w-36 h-36 rounded-xl border" />
                      )}
                      <Input
                        label="UPI UTR / Transaction Reference (if already paid)"
                        value={upiRef}
                        onChange={(e) => setUpiRef(e.target.value)}
                        placeholder="Enter 12-digit UTR number (verified by store staff)"
                      />
                    </div>
                  )}
                </div>
              </label>

              {settings.enable_card_online && (
                <label className="flex items-center gap-3 rounded-xl border p-3 cursor-pointer hover:bg-cream-50">
                  <input
                    type="radio"
                    name="payMethod"
                    checked={paymentMethod === 'card'}
                    onChange={() => setPaymentMethod('card')}
                  />
                  <div>
                    <p className="font-bold text-slate-900">{t.storefront.cardPayment}</p>
                    <p className="text-xs text-slate-500">Portable POS card machine at doorstep</p>
                  </div>
                </label>
              )}
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card className="space-y-4 sticky top-24">
            <h2 className="text-base font-bold text-slate-900">Order Summary ({items.length} items)</h2>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto text-xs">
              {items.map((item) => (
                <div key={item.productId} className="py-2 flex justify-between gap-2">
                  <span>
                    {item.nameEn} × {item.quantity} {item.sellingUnitCode}
                  </span>
                  <span className="font-bold">
                    {formatINRExact(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder={t.storefront.couponCode}
                leftIcon={<Tag className="w-3.5 h-3.5" />}
              />
              <Button type="button" variant="secondary" onClick={() => void handleApplyCoupon()}>
                {t.storefront.applyCoupon}
              </Button>
            </div>

            <div className="space-y-1.5 text-sm border-t border-slate-100 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-600">{t.common.subtotal}</span>
                <span>{formatINRExact(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-brand-700 font-semibold">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span>-{formatINRExact(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">{t.storefront.deliveryFee}</span>
                <span className="font-semibold">
                  {deliveryFee === 0 ? t.storefront.free : formatINRExact(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-lg font-extrabold text-brand-900 pt-2 border-t border-slate-200">
                <span>{t.common.netPayable}</span>
                <span>{formatINRExact(finalTotal)}</span>
              </div>
            </div>

            {belowMinOrder && selectedArea && (
              <p className="text-xs font-semibold text-chili-600">
                Minimum order for {selectedArea.area_name} is {formatINR(selectedArea.min_order_amount)}.
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!user || belowMinOrder}
              loading={submitting}
              icon={<CheckCircle2 className="w-5 h-5" />}
            >
              {t.storefront.placeOrder} ({formatINRExact(finalTotal)})
            </Button>
          </Card>
        </div>
      </form>
    </div>
  );
};
