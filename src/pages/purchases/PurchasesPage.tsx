import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Printer } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { searchProducts } from '@/services/catalogService';
import { createPurchaseEntry, fetchPurchases, fetchSuppliers } from '@/services/purchaseService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR, roundMoney } from '@/utils/currency';
import type { ProductSearchItem, Purchase, Supplier } from '@/types/database';

export const PurchasesPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission('purchases.manage');

  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<ProductSearchItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Array<{ product_id: string; quantity: string; unit_cost: string }>>([
    { product_id: '', quantity: '1', unit_cost: '0' },
  ]);

  const loadData = useCallback(async () => {
    try {
      const [purList, supList, prodList] = await Promise.all([
        fetchPurchases(),
        fetchSuppliers(),
        searchProducts({ query: '', onlineOnly: false, limit: 200, includeCosts: true }),
      ]);
      setPurchases(purList);
      setSuppliers(supList);
      setProducts(prodList);
      if (supList.length > 0 && !supplierId) setSupplierId(supList[0].id);
    } catch (err) {
      showToast('Failed to load purchases', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast, supplierId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const estimatedTotal = roundMoney(
    items.reduce((sum, i) => sum + Number(i.quantity || 0) * Number(i.unit_cost || 0), 0)
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items
      .filter((i) => i.product_id && Number(i.quantity) > 0)
      .map((i) => ({
        product_id: i.product_id,
        quantity: Number(i.quantity),
        unit_cost: Number(i.unit_cost),
      }));

    if (!supplierId || validItems.length === 0) {
      showToast('Select a supplier and at least one valid product row', 'error');
      return;
    }

    try {
      setSaving(true);
      const res = await createPurchaseEntry({
        supplier_id: supplierId,
        purchase_date: purchaseDate,
        paid_amount: Number(paidAmount || 0),
        payment_method: paymentMethod,
        tax_amount: 0,
        notes,
        items: validItems,
      });
      showToast(`Purchase ${res.purchase_number} recorded & inventory updated`, 'success');
      setCreateOpen(false);
      setItems([{ product_id: '', quantity: '1', unit_cost: '0' }]);
      setPaidAmount('0');
      setNotes('');
      await loadData();
    } catch (err) {
      showToast('Purchase entry failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Purchase Management</h1>
          <p className="text-sm text-slate-500">
            Record wholesale purchases from suppliers. Stock quantities and costs update automatically.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
            Print Records
          </Button>
          {canManage && (
            <Button icon={<Plus className="w-4 h-4" />} onClick={() => setCreateOpen(true)}>
              New Purchase Entry
            </Button>
          )}
        </div>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Purchase #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((p) => (
                <tr key={p.id} className="hover:bg-cream-50/70">
                  <td className="py-3 px-4 font-bold text-slate-900">{p.purchase_number}</td>
                  <td className="py-3 px-4 text-slate-600">{p.purchase_date}</td>
                  <td className="py-3 px-4 font-semibold">{p.supplier?.name}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {(p.purchase_items ?? [])
                      .map((pi) => `${pi.product?.name_en ?? 'Item'} (${pi.quantity})`)
                      .join(', ')}
                  </td>
                  <td className="py-3 px-4 text-right font-bold">{formatINR(p.total_amount)}</td>
                  <td className="py-3 px-4 text-right text-slate-600">{formatINR(p.paid_amount)}</td>
                  <td className="py-3 px-4">
                    <Badge
                      variant={
                        p.payment_status === 'paid'
                          ? 'success'
                          : p.payment_status === 'partial'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {p.payment_status}
                    </Badge>
                  </td>
                </tr>
              ))}
              {purchases.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No purchase entries recorded yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Wholesale Purchase"
        subtitle="Quantities are entered in each product's selling unit and converted automatically to stock units."
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Supplier"
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
            />
            <Input
              label="Purchase Date"
              type="date"
              required
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
            />
            <Select
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'upi', label: 'UPI' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'card', label: 'Card' },
              ]}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-600">Purchase Line Items</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setItems([...items, { product_id: '', quantity: '1', unit_cost: '0' }])}
              >
                Add Line
              </Button>
            </div>

            {items.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end bg-cream-50 p-2.5 rounded-xl">
                <div className="col-span-12 sm:col-span-6">
                  <Select
                    label={idx === 0 ? 'Product' : undefined}
                    value={row.product_id}
                    placeholder="Select product..."
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      const next = [...items];
                      next[idx] = {
                        ...row,
                        product_id: e.target.value,
                        unit_cost: prod?.purchase_price ? String(prod.purchase_price) : row.unit_cost,
                      };
                      setItems(next);
                    }}
                    options={products.map((p) => ({
                      value: p.id,
                      label: `${p.name_en} (${p.selling_unit_code})`,
                    }))}
                  />
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <Input
                    label={idx === 0 ? 'Qty' : undefined}
                    type="number"
                    step="0.01"
                    value={row.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].quantity = e.target.value;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <Input
                    label={idx === 0 ? 'Unit Cost (₹)' : undefined}
                    type="number"
                    step="0.01"
                    value={row.unit_cost}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].unit_cost = e.target.value;
                      setItems(next);
                    }}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 text-right">
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="p-2 text-chili-600 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-2 border-t border-slate-100">
            <Input
              label="Amount Paid Now (₹)"
              type="number"
              step="0.01"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
            />
            <div className="text-right">
              <span className="text-xs text-slate-500">Total Purchase Value</span>
              <p className="text-2xl font-extrabold text-brand-900">{formatINR(estimatedTotal)}</p>
            </div>
          </div>

          <Input
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional mandi bill number or transport remarks"
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Purchase & Stock-In
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
