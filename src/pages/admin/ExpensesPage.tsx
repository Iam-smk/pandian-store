import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Trash2, Wallet } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { deleteExpense, fetchExpenses, saveExpense } from '@/services/financeService';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import { expenseFormSchema } from '@/utils/validation';
import type { Expense } from '@/types/database';

export const ExpensesPage: React.FC = () => {
  const { showToast } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    category: 'electricity' as Expense['category'],
    amount: '',
    expense_date: new Date().toISOString().slice(0, 10),
    payment_method: 'cash' as Expense['payment_method'],
    description: '',
    reference_number: '',
  });

  const load = useCallback(async () => {
    try {
      const list = await fetchExpenses();
      setExpenses(list);
    } catch (err) {
      showToast('Failed to load expenses', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount), 0),
    [expenses]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = expenseFormSchema.safeParse(form);
    if (!parsed.success) {
      showToast('Validation error', 'error', parsed.error.errors[0]?.message);
      return;
    }
    try {
      setSaving(true);
      await saveExpense(parsed.data);
      showToast('Expense recorded', 'success');
      setModalOpen(false);
      setForm({
        category: 'electricity',
        amount: '',
        expense_date: new Date().toISOString().slice(0, 10),
        payment_method: 'cash',
        description: '',
        reference_number: '',
      });
      await load();
    } catch (err) {
      showToast('Could not save expense', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this expense entry?')) return;
    try {
      await deleteExpense(id);
      showToast('Expense deleted', 'info');
      await load();
    } catch (err) {
      showToast('Delete failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Store Expenses</h1>
          <p className="text-sm text-slate-500">
            Track electricity, shop rent, transport, staff salaries, packaging & daily overheads.
          </p>
        </div>
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => setModalOpen(true)}>
          Add Expense
        </Button>
      </div>

      <Card className="max-w-xs">
        <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
          <span>Recorded Total</span>
          <Wallet className="w-4 h-4 text-chili-500" />
        </div>
        <p className="text-2xl font-extrabold text-slate-900 mt-1">{formatINR(totalExpenses)}</p>
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {expenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-cream-50/70">
                  <td className="py-3 px-4 text-slate-600">{exp.expense_date}</td>
                  <td className="py-3 px-4">
                    <Badge variant="neutral">{exp.category}</Badge>
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800">{exp.description}</td>
                  <td className="py-3 px-4 uppercase text-xs text-slate-500">
                    {exp.payment_method.replace('_', ' ')}
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-chili-600">
                    {formatINR(exp.amount)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(exp.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-chili-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {expenses.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No expenses logged yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Store Expense">
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={form.category}
              onChange={(e) =>
                setForm({ ...form, category: e.target.value as Expense['category'] })
              }
              options={[
                { value: 'electricity', label: 'Electricity Bill' },
                { value: 'rent', label: 'Shop Rent' },
                { value: 'transportation', label: 'Transportation / Auto' },
                { value: 'salary', label: 'Employee Salary' },
                { value: 'packaging', label: 'Carry Bags & Packaging' },
                { value: 'maintenance', label: 'Maintenance' },
                { value: 'other', label: 'Other Expense' },
              ]}
            />
            <Input
              label="Date"
              type="date"
              required
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Amount (₹)"
              type="number"
              step="0.01"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
            <Select
              label="Payment Method"
              value={form.payment_method}
              onChange={(e) =>
                setForm({
                  ...form,
                  payment_method: e.target.value as Expense['payment_method'],
                })
              }
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'upi', label: 'UPI' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'card', label: 'Card' },
              ]}
            />
          </div>
          <Input
            label="Description"
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="e.g., TNEB monthly electricity bill"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Expense
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
