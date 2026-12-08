import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Edit2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import {
  fetchCustomerCreditBalances,
  fetchCustomers,
  saveCustomer,
} from '@/services/financeService';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import { customerFormSchema } from '@/utils/validation';
import type { Customer } from '@/types/database';

export const CustomersPage: React.FC = () => {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    default_address: '',
    area: 'Sivakasi',
    credit_limit: '5000',
    notes: '',
  });

  const load = useCallback(async () => {
    try {
      const [custs, bals] = await Promise.all([fetchCustomers(), fetchCustomerCreditBalances()]);
      setCustomers(custs);
      setBalances(bals);
    } catch (err) {
      showToast('Failed to load customers', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.area.toLowerCase().includes(q)
    );
  });

  const openModal = (c?: Customer) => {
    if (c) {
      setEditing(c);
      setForm({
        full_name: c.full_name,
        phone: c.phone,
        email: c.email,
        default_address: c.default_address,
        area: c.area,
        credit_limit: String(c.credit_limit),
        notes: c.notes,
      });
    } else {
      setEditing(null);
      setForm({
        full_name: '',
        phone: '',
        email: '',
        default_address: '',
        area: 'Sivakasi',
        credit_limit: '5000',
        notes: '',
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = customerFormSchema.safeParse(form);
    if (!parsed.success) {
      showToast('Validation error', 'error', parsed.error.errors[0]?.message);
      return;
    }
    try {
      setSaving(true);
      await saveCustomer({ id: editing?.id, ...parsed.data });
      showToast(editing ? 'Customer updated' : 'Customer added', 'success');
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast('Failed to save customer', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Customers</h1>
          <p className="text-sm text-slate-500">
            Manage in-store regulars, Sivakasi delivery customers, and credit limits.
          </p>
        </div>
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => openModal()}>
          Add Customer
        </Button>
      </div>

      <Card padding="sm">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer by name, phone, or Sivakasi area..."
          leftIcon={<Search className="w-4 h-4" />}
        />
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Area / Address</th>
                <th className="py-3 px-4 text-right">Credit Limit</th>
                <th className="py-3 px-4 text-right">Pending Udhar</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => {
                const bal = balances[c.id] ?? 0;
                return (
                  <tr key={c.id} className="hover:bg-cream-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900">{c.full_name}</td>
                    <td className="py-3 px-4 font-mono text-xs">{c.phone}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {c.area} {c.default_address ? `• ${c.default_address}` : ''}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600">
                      {formatINR(c.credit_limit)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Badge variant={bal > 0 ? 'warning' : 'success'}>{formatINR(bal)}</Badge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openModal(c)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-cream-100"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No customers found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Customer' : 'Add Customer'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <Input
            label="Full Name"
            required
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Phone Number"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="Area"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
            />
          </div>
          <Input
            label="Address"
            value={form.default_address}
            onChange={(e) => setForm({ ...form, default_address: e.target.value })}
          />
          <Input
            label="Credit / Udhar Limit (₹)"
            type="number"
            value={form.credit_limit}
            onChange={(e) => setForm({ ...form, credit_limit: e.target.value })}
          />
          <Input
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Customer
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
