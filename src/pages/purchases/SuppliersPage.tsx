import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Edit2, IndianRupee } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import {
  fetchSupplierBalances,
  fetchSuppliers,
  recordSupplierPayment,
  saveSupplier,
} from '@/services/purchaseService';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import { supplierFormSchema } from '@/utils/validation';
import type { Supplier } from '@/types/database';

export const SuppliersPage: React.FC = () => {
  const { showToast } = useToast();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [balances, setBalances] = useState<
    Record<string, { totalPurchased: number; totalPaid: number; outstanding: number }>
  >({});

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [payOpen, setPayOpen] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    email: '',
    address: '',
    gst_number: '',
    notes: '',
  });

  const [payForm, setPayForm] = useState({
    amount: '',
    payment_method: 'cash' as 'cash' | 'upi' | 'bank_transfer' | 'card' | 'cheque',
    reference_number: '',
    payment_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const load = useCallback(async () => {
    try {
      const [supList, balMap] = await Promise.all([fetchSuppliers(), fetchSupplierBalances()]);
      setSuppliers(supList);
      setBalances(balMap);
    } catch (err) {
      showToast('Failed to load suppliers', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openModal = (s?: Supplier) => {
    if (s) {
      setEditing(s);
      setForm({
        name: s.name,
        contact_person: s.contact_person,
        phone: s.phone,
        email: s.email,
        address: s.address,
        gst_number: s.gst_number,
        notes: s.notes,
      });
    } else {
      setEditing(null);
      setForm({
        name: '',
        contact_person: '',
        phone: '',
        email: '',
        address: '',
        gst_number: '',
        notes: '',
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = supplierFormSchema.safeParse(form);
    if (!parsed.success) {
      showToast('Validation error', 'error', parsed.error.errors[0]?.message);
      return;
    }
    try {
      setSaving(true);
      await saveSupplier({ id: editing?.id, ...parsed.data });
      showToast(editing ? 'Supplier updated' : 'Supplier added', 'success');
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast('Could not save supplier', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOpen) return;
    try {
      setSaving(true);
      await recordSupplierPayment({
        supplier_id: payOpen.id,
        amount: Number(payForm.amount),
        payment_method: payForm.payment_method,
        reference_number: payForm.reference_number,
        payment_date: payForm.payment_date,
        notes: payForm.notes,
      });
      showToast('Supplier payment recorded', 'success');
      setPayOpen(null);
      await load();
    } catch (err) {
      showToast('Payment failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Suppliers & Wholesalers</h1>
          <p className="text-sm text-slate-500">
            Track mandi vendors, wholesale contacts, payable amounts, and settled payments.
          </p>
        </div>
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
          Add Supplier
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {suppliers.map((s) => {
          const bal = balances[s.id] ?? { totalPurchased: 0, totalPaid: 0, outstanding: 0 };
          return (
            <Card key={s.id} className="flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900">{s.name}</h3>
                    <p className="text-xs text-slate-500">
                      {s.contact_person ? `${s.contact_person} • ` : ''}
                      {s.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModal(s)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-cream-100"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
                {s.address && <p className="text-xs text-slate-600 mt-2">{s.address}</p>}
              </div>

              <div className="rounded-xl bg-cream-50 p-3 space-y-1 text-xs border border-cream-200">
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Purchased</span>
                  <span className="font-semibold">{formatINR(bal.totalPurchased)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Paid</span>
                  <span className="font-semibold text-brand-700">{formatINR(bal.totalPaid)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-cream-200 font-bold">
                  <span>Outstanding Payable</span>
                  <span className={bal.outstanding > 0 ? 'text-chili-600' : 'text-slate-800'}>
                    {formatINR(bal.outstanding)}
                  </span>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                icon={<IndianRupee className="w-3.5 h-3.5" />}
                onClick={() => {
                  setPayForm({
                    amount: String(bal.outstanding || ''),
                    payment_method: 'cash',
                    reference_number: '',
                    payment_date: new Date().toISOString().slice(0, 10),
                    notes: '',
                  });
                  setPayOpen(s);
                }}
              >
                Record Payment
              </Button>
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Supplier' : 'Add Supplier'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <Input
            label="Business Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Contact Person"
              value={form.contact_person}
              onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
            />
            <Input
              label="Phone"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <Input
            label="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <Input
            label="GST / Business ID (Optional)"
            value={form.gst_number}
            onChange={(e) => setForm({ ...form, gst_number: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Supplier
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(payOpen)}
        onClose={() => setPayOpen(null)}
        title={`Pay Supplier — ${payOpen?.name ?? ''}`}
        size="sm"
      >
        <form onSubmit={handlePayment} className="space-y-3">
          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            required
            value={payForm.amount}
            onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
          />
          <Select
            label="Method"
            value={payForm.payment_method}
            onChange={(e) =>
              setPayForm({
                ...payForm,
                payment_method: e.target.value as typeof payForm.payment_method,
              })
            }
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'upi', label: 'UPI' },
              { value: 'bank_transfer', label: 'Bank Transfer' },
              { value: 'cheque', label: 'Cheque' },
            ]}
          />
          <Input
            label="Payment Date"
            type="date"
            value={payForm.payment_date}
            onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
          />
          <Input
            label="Reference / Remarks"
            value={payForm.notes}
            onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPayOpen(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Confirm Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
