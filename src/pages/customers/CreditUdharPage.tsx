import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { BookOpen, IndianRupee, Printer, Search, Receipt, CheckCircle2 } from 'lucide-react';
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
  fetchDebtSales,
  recordCreditPayment,
} from '@/services/financeService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR, formatINRExact, roundMoney } from '@/utils/currency';
import type { CreditTransaction, Customer, Sale } from '@/types/database';

export const CreditUdharPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canSettle = hasPermission('credit.manage');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [allDebtSales, setAllDebtSales] = useState<Sale[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerBills, setCustomerBills] = useState<Sale[]>([]);
  const [history, setHistory] = useState<CreditTransaction[]>([]);

  const [viewMode, setViewMode] = useState<'customers' | 'bills'>('customers');
  const [billStatusFilter, setBillStatusFilter] = useState<'open' | 'settled' | 'all'>('open');
  const [searchQuery, setSearchQuery] = useState('');

  const [payOpen, setPayOpen] = useState(false);
  const [payCustomer, setPayCustomer] = useState<Customer | null>(null);
  const [paySaleId, setPaySaleId] = useState<string>('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'card' | 'bank_transfer'>('cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [custs, bals, debtBills] = await Promise.all([
        fetchCustomers(),
        fetchCustomerCreditBalances(),
        fetchDebtSales(),
      ]);
      setCustomers(custs);
      setBalances(bals);
      setAllDebtSales(debtBills);
    } catch (err) {
      showToast('Failed to load debt & credit ledger', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openStatement = useCallback(
    async (c: Customer) => {
      setSelectedCustomer(c);
      try {
        const [txs, bills] = await Promise.all([
          fetchCustomerCreditHistory(c.id),
          fetchDebtSales(c.id),
        ]);
        setHistory(txs);
        setCustomerBills(bills);
      } catch (err) {
        showToast('Could not load customer statement', 'error', err instanceof Error ? err.message : undefined);
      }
    },
    [showToast]
  );

  // Aggregate bill-wise totals per customer
  const customerTotalsMap = useMemo(() => {
    const map: Record<string, { debtBilled: number; settled: number; billCount: number }> = {};
    for (const s of allDebtSales) {
      if (!s.customer_id) continue;
      map[s.customer_id] ??= { debtBilled: 0, settled: 0, billCount: 0 };
      map[s.customer_id].debtBilled = roundMoney(
        map[s.customer_id].debtBilled + Number(s.credit_amount ?? 0)
      );
      map[s.customer_id].settled = roundMoney(
        map[s.customer_id].settled + Number(s.credit_settled_amount ?? 0)
      );
      map[s.customer_id].billCount += 1;
    }
    return map;
  }, [allDebtSales]);

  const storeTotals = useMemo(() => {
    const totalPending = Object.values(balances).reduce((sum, b) => sum + Number(b || 0), 0);
    const totalDebtBilled = allDebtSales.reduce((sum, s) => sum + Number(s.credit_amount || 0), 0);
    const totalCredited = allDebtSales.reduce(
      (sum, s) => sum + Number(s.credit_settled_amount || 0),
      0
    );
    return {
      totalPending: roundMoney(totalPending),
      totalDebtBilled: roundMoney(totalDebtBilled),
      totalCredited: roundMoney(totalCredited),
    };
  }, [balances, allDebtSales]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return c.full_name.toLowerCase().includes(q) || (c.phone ?? '').includes(q);
      })
      .sort((a, b) => (balances[b.id] ?? 0) - (balances[a.id] ?? 0));
  }, [customers, balances, searchQuery]);

  const filteredDebtBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDebtSales.filter((s) => {
      const rem = Number(s.remaining_credit ?? 0);
      if (billStatusFilter === 'open' && rem <= 0) return false;
      if (billStatusFilter === 'settled' && rem > 0) return false;
      if (!q) return true;
      return (
        s.invoice_number.toLowerCase().includes(q) ||
        (s.customer?.full_name ?? '').toLowerCase().includes(q) ||
        (s.customer?.phone ?? '').includes(q)
      );
    });
  }, [allDebtSales, billStatusFilter, searchQuery]);

  const openPayModal = (customer: Customer, specificBill?: Sale) => {
    setPayCustomer(customer);
    setPaySaleId(specificBill?.id ?? '');
    const defaultAmt = specificBill
      ? Number(specificBill.remaining_credit ?? 0)
      : balances[customer.id] ?? 0;
    setPayAmount(String(defaultAmt || ''));
    setPayMethod('cash');
    setPayRef('');
    setPayNotes(specificBill ? `Settlement for ${specificBill.invoice_number}` : '');
    setPayOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      showToast('Enter a valid positive amount', 'error');
      return;
    }

    try {
      setSaving(true);
      await recordCreditPayment({
        customerId: payCustomer.id,
        amount: amt,
        paymentMethod: payMethod,
        saleId: paySaleId || null,
        reference: payRef,
        notes: payNotes,
      });
      showToast('Customer payment credited to debt bills!', 'success');
      setPayOpen(false);
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      await load();
      if (selectedCustomer && selectedCustomer.id === payCustomer.id) {
        await openStatement(payCustomer);
      }
    } catch (err) {
      showToast('Failed to record payment', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const openBillsForPayModal = useMemo(() => {
    if (!payCustomer) return [];
    return allDebtSales.filter(
      (s) => s.customer_id === payCustomer.id && Number(s.remaining_credit ?? 0) > 0
    );
  }, [allDebtSales, payCustomer]);

  const selectedTotals = selectedCustomer ? customerTotalsMap[selectedCustomer.id] : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Debt & Credit Manager</h1>
          <p className="text-sm text-slate-500">
            Track bill-wise debt amounts, customer payments credited against debt, and pending Udhar balances.
          </p>
        </div>
        <Button variant="outline" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
          Print Statement
        </Button>
      </div>

      {/* Store-Wide Debt & Credit KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
        <Card className="bg-amber-50 border-amber-200">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-amber-800">
            <span>Net Pending Debt</span>
            <BookOpen className="w-4 h-4" />
          </div>
          <p className="text-2xl font-extrabold text-amber-950 mt-1.5">
            {formatINR(storeTotals.totalPending)}
          </p>
          <p className="text-xs text-amber-800 mt-1">
            Across {customers.filter((c) => (balances[c.id] ?? 0) > 0).length} customers
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-500">
            <span>Total Debt Bills Issued</span>
            <Receipt className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
            {formatINR(storeTotals.totalDebtBilled)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{allDebtSales.length} bills with debt</p>
        </Card>

        <Card className="bg-brand-50/70 border-brand-200">
          <div className="flex items-center justify-between text-xs font-bold uppercase text-brand-800">
            <span>Total Paid / Credited</span>
            <CheckCircle2 className="w-4 h-4 text-brand-700" />
          </div>
          <p className="text-2xl font-extrabold text-brand-900 mt-1.5">
            {formatINR(storeTotals.totalCredited)}
          </p>
          <p className="text-xs text-brand-700 mt-1">Settled against debt bills</p>
        </Card>
      </div>

      {/* View Switch & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setViewMode('customers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
              viewMode === 'customers'
                ? 'bg-brand-700 text-white border-brand-700'
                : 'bg-white text-slate-700 border-cream-300 hover:bg-cream-100'
            }`}
          >
            Customer-wise Ledger
          </button>
          <button
            type="button"
            onClick={() => setViewMode('bills')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
              viewMode === 'bills'
                ? 'bg-brand-700 text-white border-brand-700'
                : 'bg-white text-slate-700 border-cream-300 hover:bg-cream-100'
            }`}
          >
            Bill-wise Debt Manager ({allDebtSales.filter((s) => (s.remaining_credit ?? 0) > 0).length} Open)
          </button>
        </div>

        <div className="sm:w-72">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search customer or invoice #..."
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {viewMode === 'bills' ? (
        <Card padding="none" className="overflow-hidden">
          <div className="p-3 border-b border-slate-100 bg-cream-50 flex flex-wrap items-center justify-between gap-2 no-print">
            <span className="text-xs font-bold uppercase text-slate-500">Filter Debt Bills</span>
            <div className="flex gap-1.5">
              {(
                [
                  ['open', 'Open Debt'],
                  ['settled', 'Settled'],
                  ['all', 'All Debt Bills'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBillStatusFilter(key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    billStatusFilter === key
                      ? 'bg-brand-700 text-white border-brand-700'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Bill Total</th>
                  <th className="py-3 px-4 text-right">Paid at Billing</th>
                  <th className="py-3 px-4 text-right">Debt Billed</th>
                  <th className="py-3 px-4 text-right">Credited Later</th>
                  <th className="py-3 px-4 text-right">Remaining Debt</th>
                  <th className="py-3 px-4 text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDebtBills.map((bill) => {
                  const custObj =
                    customers.find((c) => c.id === bill.customer_id) ??
                    (bill.customer as Customer | undefined);
                  const rem = Number(bill.remaining_credit ?? 0);
                  return (
                    <tr key={bill.id} className="hover:bg-cream-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900">{bill.invoice_number}</td>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {new Date(bill.sale_date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {custObj?.full_name ?? 'Customer'}
                        </div>
                        {custObj?.phone && (
                          <div className="text-[11px] text-slate-500">{custObj.phone}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">{formatINRExact(bill.total_amount)}</td>
                      <td className="py-3 px-4 text-right text-slate-600">
                        {formatINRExact(bill.paid_amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-amber-800">
                        {formatINRExact(bill.credit_amount)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-brand-700">
                        {formatINRExact(bill.credit_settled_amount ?? 0)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Badge variant={rem > 0 ? 'warning' : 'success'}>
                          {rem > 0 ? formatINRExact(rem) : 'Settled'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right no-print">
                        {canSettle && rem > 0 && custObj && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openPayModal(custObj as Customer, bill)}
                          >
                            Pay / Credit
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredDebtBills.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      No debt bills match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Customer List */}
          <Card padding="none" className="lg:col-span-5 overflow-hidden no-print">
            <div className="px-4 py-3 border-b border-slate-100 bg-cream-50 font-bold text-sm text-slate-800">
              Customer-wise Debt & Credit Summary
            </div>
            <div className="divide-y divide-slate-100 max-h-[580px] overflow-y-auto">
              {filteredCustomers.map((c) => {
                const bal = balances[c.id] ?? 0;
                const totals = customerTotalsMap[c.id];
                const isSelected = selectedCustomer?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => void openStatement(c)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-brand-50' : 'hover:bg-cream-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">{c.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {c.phone || 'No phone'} • Debt Billed: {formatINR(totals?.debtBilled ?? 0)} •
                        Paid: {formatINR(totals?.settled ?? 0)}
                      </p>
                    </div>
                    <Badge variant={bal > 0 ? 'warning' : 'success'}>{formatINR(bal)}</Badge>
                  </button>
                );
              })}
              {filteredCustomers.length === 0 && (
                <p className="py-10 text-center text-sm text-slate-400">No customers found.</p>
              )}
            </div>
          </Card>

          {/* Selected Customer Statement + Bill-wise Table */}
          <Card className="lg:col-span-7 print-area">
            {!selectedCustomer ? (
              <div className="py-16 text-center text-sm text-slate-400">
                Select a customer on the left to inspect their bill-wise debt, payments credited, and ledger statement.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {selectedCustomer.full_name}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selectedCustomer.phone || 'No phone'} • {selectedCustomer.area || 'Sivakasi'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Pending Debt Balance</p>
                    <p className="text-2xl font-extrabold text-amber-700">
                      {formatINRExact(balances[selectedCustomer.id] ?? 0)}
                    </p>
                    {canSettle && (balances[selectedCustomer.id] ?? 0) > 0 && (
                      <Button
                        size="sm"
                        className="mt-2 no-print"
                        icon={<IndianRupee className="w-3.5 h-3.5" />}
                        onClick={() => openPayModal(selectedCustomer)}
                      >
                        Receive Payment / Credit
                      </Button>
                    )}
                  </div>
                </div>

                {/* Customer Summary Strip */}
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-cream-50 border border-cream-200 p-2.5">
                    <p className="text-slate-500">Total Debt Bills</p>
                    <p className="font-extrabold text-sm text-slate-900 mt-0.5">
                      {formatINRExact(selectedTotals?.debtBilled ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-brand-50 border border-brand-200 p-2.5">
                    <p className="text-brand-700">Customer Paid (Credited)</p>
                    <p className="font-extrabold text-sm text-brand-900 mt-0.5">
                      {formatINRExact(selectedTotals?.settled ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                    <p className="text-amber-800">Remaining Debt</p>
                    <p className="font-extrabold text-sm text-amber-950 mt-0.5">
                      {formatINRExact(balances[selectedCustomer.id] ?? 0)}
                    </p>
                  </div>
                </div>

                {/* Bill-wise Breakdown for this Customer */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Bill-wise Debt Breakdown ({customerBills.length})
                  </h3>
                  <div className="overflow-x-auto border rounded-xl border-slate-200">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-cream-50 border-b text-slate-500 uppercase">
                        <tr>
                          <th className="py-2 px-3">Invoice</th>
                          <th className="py-2 px-3 text-right">Bill Amt</th>
                          <th className="py-2 px-3 text-right">Debt</th>
                          <th className="py-2 px-3 text-right">Credited</th>
                          <th className="py-2 px-3 text-right">Balance</th>
                          <th className="py-2 px-3 text-right no-print">Pay</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {customerBills.map((bill) => {
                          const rem = Number(bill.remaining_credit ?? 0);
                          return (
                            <tr key={bill.id}>
                              <td className="py-2 px-3">
                                <div className="font-bold text-slate-900">
                                  {bill.invoice_number}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {new Date(bill.sale_date).toLocaleDateString('en-IN')}
                                </div>
                              </td>
                              <td className="py-2 px-3 text-right">
                                {formatINRExact(bill.total_amount)}
                              </td>
                              <td className="py-2 px-3 text-right font-semibold text-amber-800">
                                {formatINRExact(bill.credit_amount)}
                              </td>
                              <td className="py-2 px-3 text-right font-semibold text-brand-700">
                                {formatINRExact(bill.credit_settled_amount ?? 0)}
                              </td>
                              <td className="py-2 px-3 text-right font-bold">
                                <Badge variant={rem > 0 ? 'warning' : 'success'}>
                                  {rem > 0 ? formatINRExact(rem) : 'Paid'}
                                </Badge>
                              </td>
                              <td className="py-2 px-3 text-right no-print">
                                {canSettle && rem > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => openPayModal(selectedCustomer, bill)}
                                    className="font-bold text-brand-700 hover:underline"
                                  >
                                    Pay
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {customerBills.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-400">
                              No debt bills recorded for this customer.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Chronological Credit / Payment Ledger */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Debt & Payment Ledger
                  </h3>
                  <div className="overflow-x-auto border rounded-xl border-slate-200">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-cream-50 border-b text-slate-500 uppercase">
                        <tr>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Details / Staff</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                          <th className="py-2 px-3 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {history.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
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
                                {tx.transaction_type === 'credit_sale'
                                  ? 'Debt Added'
                                  : tx.transaction_type === 'payment'
                                    ? 'Credited'
                                    : 'Adjustment'}
                              </Badge>
                            </td>
                            <td className="py-2 px-3 text-slate-600">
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
                              {tx.amount > 0
                                ? `+${formatINRExact(tx.amount)}`
                                : formatINRExact(tx.amount)}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold">
                              {formatINRExact(tx.balance_after)}
                            </td>
                          </tr>
                        ))}
                        {history.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-400">
                              No credit transactions recorded yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Receive Payment Modal (Bill-specific or FIFO Auto-Credit) */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title={`Credit Payment — ${payCustomer?.full_name ?? ''}`}
        subtitle="Settle a specific bill or automatically apply payment to oldest debt bills"
        size="sm"
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <Select
            label="Apply Payment To"
            value={paySaleId}
            onChange={(e) => {
              const id = e.target.value;
              setPaySaleId(id);
              if (id) {
                const b = openBillsForPayModal.find((item) => item.id === id);
                if (b) setPayAmount(String(b.remaining_credit ?? ''));
              } else if (payCustomer) {
                setPayAmount(String(balances[payCustomer.id] ?? ''));
              }
            }}
            options={[
              {
                value: '',
                label: `All Open Debt Bills (FIFO) — Total ${formatINR(
                  payCustomer ? balances[payCustomer.id] ?? 0 : 0
                )}`,
              },
              ...openBillsForPayModal.map((b) => ({
                value: b.id,
                label: `${b.invoice_number} — Balance ${formatINR(b.remaining_credit)}`,
              })),
            ]}
          />
          <Input
            label="Customer Payment Amount (₹)"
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
            placeholder="Partial or full debt payment"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Credit Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
