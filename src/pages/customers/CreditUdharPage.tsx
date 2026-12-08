import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { BookOpen, IndianRupee, Printer } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import {
  fetchCustomerCreditBalances,
  fetchCustomerCreditHistory,
  fetchCustomers,
  recordCreditPayment,
} from '@/services/financeService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR, formatINRExact } from '@/utils/currency';
import type { CreditTransaction, Customer } from '@/types/database';

export const CreditUdharPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canSettle = hasPermission('credit.manage');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [history, setHistory] = useState<CreditTransaction[]>([]);

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'card' | 'bank_transfer'>('cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [custs, bals] = await Promise.all([fetchCustomers(), fetchCustomerCreditBalances()]);
      setCustomers(custs);
      setBalances(bals);
    } catch (err) {
      showToast('Failed to load credit ledger', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openStatement = async (c: Customer) => {
    setSelectedCustomer(c);
    try {
      const list = await fetchCustomerCreditHistory(c.id);
      setHistory(list);
    } catch (err) {
      showToast('Could not load statement', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const totalPending = useMemo(
    () => Object.values(balances).reduce((sum, b) => sum + Number(b || 0), 0),
    [balances]
  );

  const customersWithBalance = customers.filter((c) => (balances[c.id] ?? 0) > 0);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      showToast('Enter a valid positive amount', 'error');
      return;
    }

    try {
      setSaving(true);
      await recordCreditPayment({
        customerId: selectedCustomer.id,
        amount: amt,
        paymentMethod: payMethod,
        reference: payRef,
        notes: payNotes,
      });
      showToast('Credit payment recorded', 'success');
      setPayOpen(false);
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      await load();
      await openStatement(selectedCustomer);
    } catch (err) {
      showToast('Failed to record payment', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Credit / Udhar Ledger</h1>
          <p className="text-sm text-slate-500">
            Track customer credit balances separately from cash revenue. Record partial or full settlements with staff audit history.
          </p>
        </div>
        <Button variant="outline" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
          Print Statement
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print">
        <Card className="bg-amber-50 border-amber-200">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-amber-800">
            <span>Total Outstanding Credit</span>
            <BookOpen className="w-4 h-4" />
          </div>
          <p className="text-2xl font-extrabold text-amber-950 mt-1.5">{formatINR(totalPending)}</p>
          <p className="text-xs text-amber-800 mt-1">
            Across {customersWithBalance.length} customers with pending balance
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Customer Balances */}
        <Card padding="none" className="lg:col-span-5 overflow-hidden no-print">
          <div className="px-4 py-3 border-b border-slate-100 bg-cream-50 font-bold text-sm text-slate-800">
            Customer-wise Outstanding Balances
          </div>
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {customers.map((c) => {
              const bal = balances[c.id] ?? 0;
              const isSelected = selectedCustomer?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void openStatement(c)}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between transition-colors ${
                    isSelected ? 'bg-brand-50' : 'hover:bg-cream-50'
                  }`}
                >
                  <div>
                    <p className="font-bold text-sm text-slate-900">{c.full_name}</p>
                    <p className="text-xs text-slate-500">{c.phone}</p>
                  </div>
                  <Badge variant={bal > 0 ? 'warning' : 'success'}>{formatINR(bal)}</Badge>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Selected Customer Statement */}
        <Card className="lg:col-span-7 print-area">
          {!selectedCustomer ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Select a customer on the left to view their Udhar statement and record payments.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {selectedCustomer.full_name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedCustomer.phone} • {selectedCustomer.area}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Pending Balance</p>
                  <p className="text-2xl font-extrabold text-amber-700">
                    {formatINRExact(balances[selectedCustomer.id] ?? 0)}
                  </p>
                  {canSettle && (balances[selectedCustomer.id] ?? 0) > 0 && (
                    <Button
                      size="sm"
                      className="mt-2 no-print"
                      icon={<IndianRupee className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setPayAmount(String(balances[selectedCustomer.id] ?? 0));
                        setPayOpen(true);
                      }}
                    >
                      Receive Payment
                    </Button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead className="bg-cream-50 border-b text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Notes / Staff</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 px-3 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(tx.created_at).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2 px-3">
                          <Badge
                            variant={
                              tx.transaction_type === 'payment'
                                ? 'success'
                                : tx.transaction_type === 'credit_sale'
                                  ? 'warning'
                                  : 'info'
                            }
                          >
                            {tx.transaction_type.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-xs text-slate-600">
                          <div>{tx.notes}</div>
                          {tx.creator?.full_name && (
                            <div className="text-[10px] text-slate-400">
                              By: {tx.creator.full_name}
                            </div>
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-bold ${
                            tx.amount < 0 ? 'text-brand-700' : 'text-amber-700'
                          }`}
                        >
                          {tx.amount > 0 ? `+${formatINRExact(tx.amount)}` : formatINRExact(tx.amount)}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold">
                          {formatINRExact(tx.balance_after)}
                        </td>
                      </tr>
                    ))}
                    {history.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No credit transactions recorded for this customer.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Receive Credit Payment — ${selectedCustomer?.full_name ?? ''}`}
        size="sm"
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <Input
            label="Payment Amount (₹)"
            type="number"
            step="0.01"
            required
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
          />
          <Select
            label="Payment Method"
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'upi', label: 'UPI' },
              { value: 'card', label: 'Card' },
              { value: 'bank_transfer', label: 'Bank Transfer' },
            ]}
          />
          <Input
            label="Reference (Optional)"
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
          />
          <Input
            label="Notes"
            value={payNotes}
            onChange={(e) => setPayNotes(e.target.value)}
            placeholder="Partial or full Udhar settlement"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Record Settlement
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
