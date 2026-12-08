import React, { useState, useEffect, useCallback } from 'react';
import { Save, Plus, Upload, MapPin } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { useToast } from '@/contexts/ToastContext';
import { updateStoreSettings, uploadStoreAsset } from '@/services/settingsService';
import { fetchDeliveryAreas, saveDeliveryArea } from '@/services/orderService';
import { formatINR } from '@/utils/currency';
import { deliveryAreaSchema } from '@/utils/validation';
import type { DeliveryArea, StoreSettings } from '@/types/database';

export const SettingsPage: React.FC = () => {
  const { settings, refreshSettings } = useStoreSettings();
  const { showToast } = useToast();

  const [form, setForm] = useState<StoreSettings>(settings);
  const [areas, setAreas] = useState<DeliveryArea[]>([]);
  const [saving, setSaving] = useState(false);
  const [areaModal, setAreaModal] = useState(false);
  const [editingArea, setEditingArea] = useState<DeliveryArea | null>(null);
  const [areaForm, setAreaForm] = useState({
    area_name: '',
    area_name_ta: '',
    pincode: '626123',
    delivery_fee: '20',
    min_order_amount: '150',
    free_delivery_threshold: '500',
    estimated_time_minutes: '40',
    max_distance_km: '4',
    is_active: true,
  });

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadAreas = useCallback(async () => {
    try {
      const list = await fetchDeliveryAreas(false);
      setAreas(list);
    } catch {
      // Ignore if not configured
    }
  }, []);

  useEffect(() => {
    void loadAreas();
  }, [loadAreas]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await updateStoreSettings({
        store_name: form.store_name,
        store_name_ta: form.store_name_ta,
        tagline: form.tagline,
        address: form.address,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        phone: form.phone,
        email: form.email,
        logo_url: form.logo_url,
        upi_id: form.upi_id,
        upi_qr_url: form.upi_qr_url,
        invoice_prefix: form.invoice_prefix,
        order_prefix: form.order_prefix,
        invoice_footer: form.invoice_footer,
        tax_enabled: form.tax_enabled,
        gstin: form.gstin,
        default_tax_rate: Number(form.default_tax_rate),
        allow_negative_stock: form.allow_negative_stock,
        default_delivery_fee: Number(form.default_delivery_fee),
        default_min_order: Number(form.default_min_order),
        default_free_delivery_threshold: Number(form.default_free_delivery_threshold),
        max_delivery_distance_km: Number(form.max_delivery_distance_km),
        delivery_time_slots: form.delivery_time_slots,
        business_hours: form.business_hours,
        default_language: form.default_language,
        enable_phone_otp: form.enable_phone_otp,
        enable_card_online: form.enable_card_online,
      });
      await refreshSettings();
      showToast('Store settings saved', 'success');
    } catch (err) {
      showToast('Failed to save settings', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleAssetUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'upi-qr'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadStoreAsset(file, kind);
      setForm((prev) =>
        kind === 'logo' ? { ...prev, logo_url: url } : { ...prev, upi_qr_url: url }
      );
      showToast(`${kind === 'logo' ? 'Logo' : 'UPI QR'} uploaded`, 'success');
    } catch (err) {
      showToast('Upload failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const openAreaModal = (a?: DeliveryArea) => {
    if (a) {
      setEditingArea(a);
      setAreaForm({
        area_name: a.area_name,
        area_name_ta: a.area_name_ta,
        pincode: a.pincode,
        delivery_fee: String(a.delivery_fee),
        min_order_amount: String(a.min_order_amount),
        free_delivery_threshold: String(a.free_delivery_threshold),
        estimated_time_minutes: String(a.estimated_time_minutes),
        max_distance_km: String(a.max_distance_km),
        is_active: a.is_active,
      });
    } else {
      setEditingArea(null);
      setAreaForm({
        area_name: '',
        area_name_ta: '',
        pincode: '626123',
        delivery_fee: String(form.default_delivery_fee),
        min_order_amount: String(form.default_min_order),
        free_delivery_threshold: String(form.default_free_delivery_threshold),
        estimated_time_minutes: '40',
        max_distance_km: '4',
        is_active: true,
      });
    }
    setAreaModal(true);
  };

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = deliveryAreaSchema.safeParse(areaForm);
    if (!parsed.success) {
      showToast('Validation error', 'error', parsed.error.errors[0]?.message);
      return;
    }
    try {
      await saveDeliveryArea({ id: editingArea?.id, ...parsed.data });
      showToast('Delivery area saved', 'success');
      setAreaModal(false);
      await loadAreas();
    } catch (err) {
      showToast('Failed to save delivery area', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Store Settings</h1>
        <p className="text-sm text-slate-500">
          Configure Pandian Store profile, UPI details, optional GST, Sivakasi delivery zones, and system policies.
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
            Store Profile & Branding
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Store Name (English)"
              value={form.store_name}
              onChange={(e) => setForm({ ...form, store_name: e.target.value })}
            />
            <Input
              label="Store Name (தமிழ்)"
              value={form.store_name_ta}
              onChange={(e) => setForm({ ...form, store_name_ta: e.target.value })}
            />
            <Input
              label="Address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
              <Input
                label="Pincode"
                value={form.pincode}
                onChange={(e) => setForm({ ...form, pincode: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pt-2">
            <div className="sm:col-span-6">
              <Input
                label="Logo Path (Git) or URL"
                value={form.logo_url}
                onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                placeholder="/assets/pandian-store-logo.jpg"
                hint="Place custom logos inside public/assets/store/ in Git"
              />
            </div>
            <div className="sm:col-span-6 flex items-center gap-3">
              <img
                src={form.logo_url || '/assets/pandian-store-logo.jpg'}
                alt="Store Logo"
                className="h-16 rounded-xl border bg-[#07190e] p-1"
              />
              <label className="inline-flex items-center gap-2 cursor-pointer rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-cream-100">
                <Upload className="w-4 h-4" />
                <span>Pick Local Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleAssetUpload(e, 'logo')}
                />
              </label>
            </div>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
            Payments, UPI & Tax Configuration
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Store UPI ID"
              value={form.upi_id}
              onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
              placeholder="e.g., pandianstore@okaxis"
            />
            <Input
              label="Invoice Prefix"
              value={form.invoice_prefix}
              onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })}
            />
            <Input
              label="Online Order Prefix"
              value={form.order_prefix}
              onChange={(e) => setForm({ ...form, order_prefix: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-6">
              <Input
                label="UPI QR Path (Git) or URL"
                value={form.upi_qr_url}
                onChange={(e) => setForm({ ...form, upi_qr_url: e.target.value })}
                placeholder="/assets/store/upi-qr.png"
                hint="Commit your shop UPI QR inside public/assets/store/ in Git"
              />
            </div>
            <div className="sm:col-span-6 flex items-center gap-3">
              {form.upi_qr_url && (
                <img src={form.upi_qr_url} alt="UPI QR" className="h-20 w-20 rounded-xl border" />
              )}
              <label className="inline-flex items-center gap-2 cursor-pointer rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-cream-100">
                <Upload className="w-4 h-4" />
                <span>Pick Local UPI QR</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleAssetUpload(e, 'upi-qr')}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={form.tax_enabled}
                onChange={(e) => setForm({ ...form, tax_enabled: e.target.checked })}
              />
              Enable GST / Tax on Invoices
            </label>
            <Input
              label="GSTIN (Only when Tax Enabled)"
              disabled={!form.tax_enabled}
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value })}
              placeholder="33XXXXX0000X1Z5"
            />
            <Input
              label="Default Tax Rate (%)"
              type="number"
              disabled={!form.tax_enabled}
              value={String(form.default_tax_rate)}
              onChange={(e) => setForm({ ...form, default_tax_rate: Number(e.target.value) })}
            />
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
            Operations, Language & Auth Policies
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Default Language"
              value={form.default_language}
              onChange={(e) =>
                setForm({ ...form, default_language: e.target.value as 'en' | 'ta' })
              }
              options={[
                { value: 'en', label: 'English' },
                { value: 'ta', label: 'தமிழ் (Tamil)' },
              ]}
            />
            <Input
              label="Max Delivery Distance (km)"
              type="number"
              value={String(form.max_delivery_distance_km)}
              onChange={(e) =>
                setForm({ ...form, max_delivery_distance_km: Number(e.target.value) })
              }
            />
            <Input
              label="Invoice Thank-You Footer"
              value={form.invoice_footer}
              onChange={(e) => setForm({ ...form, invoice_footer: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap gap-6 text-sm font-semibold pt-2">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.allow_negative_stock}
                onChange={(e) => setForm({ ...form, allow_negative_stock: e.target.checked })}
              />
              Allow Negative Stock in POS (Default: Off)
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.enable_phone_otp}
                onChange={(e) => setForm({ ...form, enable_phone_otp: e.target.checked })}
              />
              Enable Phone OTP Login (Requires Phone Provider enabled in Firebase Authentication)
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.enable_card_online}
                onChange={(e) => setForm({ ...form, enable_card_online: e.target.checked })}
              />
              Allow Card Payment Option on Checkout
            </label>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" loading={saving} icon={<Save className="w-4 h-4" />}>
            Save Store Settings
          </Button>
        </div>
      </form>

      {/* Sivakasi Delivery Areas CRUD */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Sivakasi Local Delivery Areas</h2>
            <p className="text-xs text-slate-500">
              Checkout restricts online orders strictly to active areas listed here.
            </p>
          </div>
          <Button size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => openAreaModal()}>
            Add Area
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {areas.map((a) => (
            <div
              key={a.id}
              onClick={() => openAreaModal(a)}
              className="cursor-pointer rounded-xl border border-cream-300 bg-cream-50/70 p-3.5 hover:border-brand-600 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-sm text-slate-900 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-700" />
                    {a.area_name}
                  </p>
                  {a.area_name_ta && (
                    <p className="text-xs text-slate-500 font-tamil">{a.area_name_ta}</p>
                  )}
                </div>
                <Badge variant={a.is_active ? 'success' : 'neutral'}>
                  {a.is_active ? 'Active' : 'Disabled'}
                </Badge>
              </div>
              <div className="mt-2.5 text-xs text-slate-600 space-y-0.5">
                <div>Pincode: {a.pincode} • ETA ~{a.estimated_time_minutes} mins</div>
                <div>
                  Fee: {formatINR(a.delivery_fee)} • Min Order: {formatINR(a.min_order_amount)}
                </div>
                <div>Free delivery above {formatINR(a.free_delivery_threshold)}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={areaModal}
        onClose={() => setAreaModal(false)}
        title={editingArea ? 'Edit Sivakasi Delivery Area' : 'Add Delivery Area'}
      >
        <form onSubmit={handleSaveArea} className="space-y-3">
          <Input
            label="Area Name (English)"
            required
            value={areaForm.area_name}
            onChange={(e) => setAreaForm({ ...areaForm, area_name: e.target.value })}
          />
          <Input
            label="Area Name (தமிழ்)"
            value={areaForm.area_name_ta}
            onChange={(e) => setAreaForm({ ...areaForm, area_name_ta: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Pincode"
              required
              value={areaForm.pincode}
              onChange={(e) => setAreaForm({ ...areaForm, pincode: e.target.value })}
            />
            <Input
              label="Est. Time (Minutes)"
              type="number"
              required
              value={areaForm.estimated_time_minutes}
              onChange={(e) =>
                setAreaForm({ ...areaForm, estimated_time_minutes: e.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Delivery Fee (₹)"
              type="number"
              value={areaForm.delivery_fee}
              onChange={(e) => setAreaForm({ ...areaForm, delivery_fee: e.target.value })}
            />
            <Input
              label="Min Order (₹)"
              type="number"
              value={areaForm.min_order_amount}
              onChange={(e) => setAreaForm({ ...areaForm, min_order_amount: e.target.value })}
            />
            <Input
              label="Free Above (₹)"
              type="number"
              value={areaForm.free_delivery_threshold}
              onChange={(e) =>
                setAreaForm({ ...areaForm, free_delivery_threshold: e.target.value })
              }
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={areaForm.is_active}
              onChange={(e) => setAreaForm({ ...areaForm, is_active: e.target.checked })}
            />
            Area Active for Customer Checkout
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAreaModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Area</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
