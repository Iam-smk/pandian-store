import React, { useState, useEffect, useCallback } from 'react';
import { RotateCcw, Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { fetchReturns, processReturn } from '@/services/financeService';
import { fetchRecentSales } from '@/services/posService';
import { useToast } from '@/contexts/ToastContext';
import { formatINR, roundMoney } from '@/utils/currency';
import type { ReturnRecord, Sale } from '@/types/database';

export const ReturnsPage: React.FC = () => {
  const { showToast } = useToast();
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [refundMethod, setRefundMethod] = useState<'cash' | 'upi' | 'card' | 'credit_adjustment'>('cash');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [itemSelections, setItemSelections] = useState<
    Array<{
      product_id: string;
      name: string;
      maxQty: number;
      unitPrice: number;
      qty: number;
      condition: 'sellable' | 'damaged' | 'expired';
      restock: boolean;
    }>
  >([]);

  const load = useCallback(async () => {
    try {
      const [retList, saleList] = await Promise.all([fetchReturns(), fetchRecentSales(50)]);
      setReturns(retList);
      setSales(saleList);
    } catch (err) {
      showToast('Failed to load returns', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSelectSale = (saleId: string) => {
    setSelectedSaleId(saleId);
    const sale = sales.find((s) => s.id === saleId);
    if (!sale) {
      setItemSelections([]);
      return;
    }
    setItemSelections(
      (sale.sale_items ?? []).map((si) => ({
        product_id: si.product_id,
        name: si.product_name_snapshot,
        maxQty: si.quantity,
        unitPrice: si.unit_price,
        qty: 0,
        condition: 'sellable',
        restock: true,
      }))
    );
  };

  const handleProcessReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = itemSelections.filter((i) => i.qty > 0);
    if (!selectedSaleId || chosen.length === 0 || !reason.trim()) {
      showToast('Select a bill, at least one item quantity > 0, and enter a reason', 'error');
      return;
    }

    try {
      setSaving(true);
      const res = await processReturn({
        source_type: 'pos_sale',
        sale_id: selectedSaleId,
        return_type: chosen.every((i) => i.qty === i.maxQty) ? 'full' : 'partial',
        refund_method: refundMethod,
        reason,
        items: chosen.map((i) => ({
          product_id: i.product_id,
          quantity: i.qty,
          refund_amount: roundMoney(i.qty * i.unitPrice),
          condition: i.condition,
          restock: i.condition === 'sellable' ? i.restock : false,
        })),
      });
      showToast(`Return ${res.return_number} processed`, 'success');
      setModalOpen(false);
      setReason('');
      setSelectedSaleId('');
      setItemSelections([]);
      await load();
    } catch (err) {
      showToast('Return processing failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Returns & Cancellations</h1>
          <p className="text-sm text-slate-500">
            Process partial or full returns. Damaged/expired returns are logged separately and never restocked as sellable inventory.
          </p>
        </div>
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => setModalOpen(true)}>
          Process Return
        </Button>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Return #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Items & Condition</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4 text-right">Refund</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {returns.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    <div className="flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5 text-brand-700" />
                      {r.return_number}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">
                    {new Date(r.created_at).toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {(r.return_items ?? []).map((ri) => (
                      <div key={ri.id} className="flex items-center gap-1.5 mb-1">
                        <span>
                          {ri.product?.name_en} × {ri.quantity}
                        </span>
                        <Badge variant={ri.restocked ? 'success' : 'danger'}>
                          {ri.condition} {ri.restocked ? '(Restocked)' : '(Not Restocked)'}
                        </Badge>
                      </div>
                    ))}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{r.reason}</td>
                  <td className="py-3 px-4 text-right font-bold text-chili-600">
                    {formatINR(r.total_refund_amount)}
                  </td>
                </tr>
              ))}
              {returns.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    No returns recorded yet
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
        title="Process Bill Return"
        subtitle="Original transaction history is always preserved"
        size="xl"
      >
        <form onSubmit={handleProcessReturn} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Select POS Invoice"
              required
              value={selectedSaleId}
              placeholder="Choose invoice..."
              onChange={(e) => handleSelectSale(e.target.value)}
              options={sales.map((s) => ({
                value: s.id,
                label: `${s.invoice_number} — ${formatINR(s.total_amount)}`,
              }))}
            />
            <Select
              label="Refund Method"
              value={refundMethod}
              onChange={(e) => setRefundMethod(e.target.value as typeof refundMethod)}
              options={[
                { value: 'cash', label: 'Cash Refund' },
                { value: 'upi', label: 'UPI Refund' },
                { value: 'credit_adjustment', label: 'Reduce Udhar Balance' },
              ]}
            />
          </div>

          {itemSelections.length > 0 && (
            <div className="space-y-2 border rounded-xl p-3 bg-cream-50">
              {itemSelections.map((item, idx) => (
                <div
                  key={item.product_id}
                  className="grid grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border text-xs"
                >
                  <div className="col-span-12 sm:col-span-4 font-bold">
                    {item.name} <span className="text-slate-400">(Max: {item.maxQty})</span>
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      min="0"
                      max={item.maxQty}
                      step="0.1"
                      value={item.qty}
                      onChange={(e) => {
                        const next = [...itemSelections];
                        next[idx].qty = Math.min(item.maxQty, Math.max(0, Number(e.target.value)));
                        setItemSelections(next);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1"
                      placeholder="Qty"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <select
                      value={item.condition}
                      onChange={(e) => {
                        const next = [...itemSelections];
                        const cond = e.target.value as 'sellable' | 'damaged' | 'expired';
                        next[idx].condition = cond;
                        next[idx].restock = cond === 'sellable';
                        setItemSelections(next);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1"
                    >
                      <option value="sellable">Sellable (Good)</option>
                      <option value="damaged">Damaged</option>
                      <option value="expired">Expired / Spoiled</option>
                    </select>
                  </div>
                  <div className="col-span-3 text-right">
                    <label className="inline-flex items-center gap-1 font-semibold">
                      <input
                        type="checkbox"
                        disabled={item.condition !== 'sellable'}
                        checked={item.condition === 'sellable' && item.restock}
                        onChange={(e) => {
                          const next = [...itemSelections];
                          next[idx].restock = e.target.checked;
                          setItemSelections(next);
                        }}
                      />
                      Restock
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Input
            label="Mandatory Return Reason"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Customer exchanged packet / quality issue"
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Complete Return
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
