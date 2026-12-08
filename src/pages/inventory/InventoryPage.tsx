import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Boxes,
  AlertTriangle,
  ArrowUpDown,
  History,
  Search,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { searchProducts } from '@/services/catalogService';
import { adjustInventoryStock, fetchInventoryLedger } from '@/services/inventoryService';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import { calculateInventoryValue, formatStockDisplay } from '@/utils/units';
import { filterAndRankProducts } from '@/utils/search';
import { stockAdjustmentSchema } from '@/utils/validation';
import type { InventoryTransaction, ProductSearchItem } from '@/types/database';

export const InventoryPage: React.FC = () => {
  const { hasPermission, roleSlug } = useAuth();
  const canViewCosts = roleSlug === 'owner' || roleSlug === 'manager' || roleSlug === 'inventory_staff';
  const { showToast } = useToast();
  const canAdjust = hasPermission('inventory.adjust');

  const [products, setProducts] = useState<ProductSearchItem[]>([]);
  const [ledger, setLedger] = useState<InventoryTransaction[]>([]);
  const [tab, setTab] = useState<'overview' | 'low' | 'out' | 'ledger'>('overview');
  const [search, setSearch] = useState('');
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductSearchItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [adjForm, setAdjForm] = useState({
    transaction_type: 'adjustment_in' as 'opening' | 'adjustment_in' | 'adjustment_out' | 'damage' | 'wastage',
    quantity_change: '',
    reason: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [prods, txs] = await Promise.all([
        searchProducts({ query: '', onlineOnly: false, limit: 200, includeCosts: canViewCosts }),
        fetchInventoryLedger(null, 120),
      ]);
      setProducts(prods);
      setLedger(txs);
    } catch (err) {
      showToast('Failed to load inventory', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalValuation = useMemo(
    () =>
      products.reduce(
        (sum, p) =>
          sum + calculateInventoryValue(p.physical_stock, p.unit_conversion_ratio, p.purchase_price),
        0
      ),
    [products]
  );

  const lowStockCount = products.filter(
    (p) => p.available_stock > 0 && p.available_stock <= p.min_stock_level
  ).length;
  const outStockCount = products.filter((p) => p.available_stock <= 0).length;

  const displayedProducts = useMemo(() => {
    const ranked = filterAndRankProducts(products, search, null);
    if (tab === 'low') return ranked.filter((p) => p.available_stock > 0 && p.available_stock <= p.min_stock_level);
    if (tab === 'out') return ranked.filter((p) => p.available_stock <= 0);
    return ranked;
  }, [products, search, tab]);

  const openAdjustModal = (p: ProductSearchItem) => {
    setSelectedProduct(p);
    setAdjForm({
      transaction_type: 'adjustment_in',
      quantity_change: '',
      reason: '',
    });
    setAdjustOpen(true);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    const parsed = stockAdjustmentSchema.safeParse({
      product_id: selectedProduct.id,
      transaction_type: adjForm.transaction_type,
      quantity_change: adjForm.quantity_change,
      reason: adjForm.reason,
    });
    if (!parsed.success) {
      showToast('Invalid adjustment', 'error', parsed.error.errors[0]?.message);
      return;
    }

    try {
      setSaving(true);
      await adjustInventoryStock({
        productId: selectedProduct.id,
        transactionType: parsed.data.transaction_type,
        quantityChange: parsed.data.quantity_change,
        reason: parsed.data.reason,
      });
      showToast('Stock updated with ledger record', 'success');
      setAdjustOpen(false);
      await loadData();
    } catch (err) {
      showToast('Stock adjustment failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Inventory & Stock Control</h1>
          <p className="text-sm text-slate-500">
            Physical stock, reserved online order stock, valuation, wastage tracking & immutable ledger.
          </p>
        </div>
      </div>

      {/* Metrics Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Inventory Cost Valuation</span>
            <Boxes className="w-4 h-4 text-brand-700" />
          </div>
          <p className="text-2xl font-extrabold text-brand-900 mt-1.5">{formatINR(totalValuation)}</p>
          <p className="text-xs text-slate-500 mt-1">Across {products.length} tracked SKUs</p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Low-Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-harvest-500" />
          </div>
          <p className="text-2xl font-extrabold text-harvest-600 mt-1.5">{lowStockCount}</p>
          <p className="text-xs text-slate-500 mt-1">Items at or below minimum stock</p>
        </Card>
        <Card>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Out-of-Stock Alerts</span>
            <AlertTriangle className="w-4 h-4 text-chili-500" />
          </div>
          <p className="text-2xl font-extrabold text-chili-600 mt-1.5">{outStockCount}</p>
          <p className="text-xs text-slate-500 mt-1">Unavailable for online ordering</p>
        </Card>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['overview', `All Stock (${products.length})`],
              ['low', `Low Stock (${lowStockCount})`],
              ['out', `Out of Stock (${outStockCount})`],
              ['ledger', 'Stock History Ledger'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                tab === key
                  ? 'bg-brand-700 text-white border-brand-700'
                  : 'bg-white text-slate-700 border-cream-300 hover:bg-cream-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab !== 'ledger' && (
          <div className="sm:w-72">
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter stock items..."
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>
        )}
      </div>

      {tab === 'ledger' ? (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4 text-right">Change</th>
                  <th className="py-3 px-4 text-right">Before → After</th>
                  <th className="py-3 px-4">Reason / Reference</th>
                  <th className="py-3 px-4">Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map((tx) => (
                  <tr key={tx.id} className="hover:bg-cream-50/70">
                    <td className="py-2.5 px-4 whitespace-nowrap text-xs text-slate-500">
                      {new Date(tx.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {tx.product?.name_en ?? tx.product_id}
                    </td>
                    <td className="py-2.5 px-4">
                      <Badge
                        variant={
                          tx.quantity_change > 0
                            ? 'success'
                            : tx.transaction_type === 'damage' || tx.transaction_type === 'wastage'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {tx.transaction_type.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-bold ${
                        tx.quantity_change > 0 ? 'text-brand-700' : 'text-chili-600'
                      }`}
                    >
                      {tx.quantity_change > 0 ? `+${tx.quantity_change}` : tx.quantity_change}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs">
                      {tx.stock_before} → {tx.stock_after}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{tx.reason}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">
                      {tx.creator?.full_name ?? 'System'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-cream-50 border-b border-cream-300 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Physical Stock</th>
                  <th className="py-3 px-4 text-right">Reserved (Online)</th>
                  <th className="py-3 px-4 text-right">Available</th>
                  <th className="py-3 px-4 text-right">Min Alert</th>
                  {canAdjust && <th className="py-3 px-4 text-right">Adjust</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-cream-50/60">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{p.name_en}</div>
                      <div className="text-xs text-slate-500">{p.category_name_en}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {formatStockDisplay(
                        p.physical_stock,
                        p.stock_unit_code,
                        p.selling_unit_code,
                        p.unit_conversion_ratio
                      )}
                    </td>
                    <td className="py-3 px-4 text-right text-amber-700 font-semibold">
                      {p.reserved_stock} {p.stock_unit_code}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Badge
                        variant={
                          p.available_stock <= 0
                            ? 'danger'
                            : p.available_stock <= p.min_stock_level
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {p.available_stock} {p.stock_unit_code}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500">
                      {p.min_stock_level} {p.stock_unit_code}
                    </td>
                    {canAdjust && (
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<ArrowUpDown className="w-3.5 h-3.5" />}
                          onClick={() => openAdjustModal(p)}
                        >
                          Adjust
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Stock Adjustment Modal */}
      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title={`Adjust Stock — ${selectedProduct?.name_en ?? ''}`}
        subtitle={`Current stock unit: ${selectedProduct?.stock_unit_code ?? ''}. Every adjustment creates a permanent ledger entry.`}
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <Select
            label="Adjustment Type"
            value={adjForm.transaction_type}
            onChange={(e) =>
              setAdjForm({
                ...adjForm,
                transaction_type: e.target.value as typeof adjForm.transaction_type,
              })
            }
            options={[
              { value: 'adjustment_in', label: 'Stock-In (+)' },
              { value: 'adjustment_out', label: 'Stock-Out (-)' },
              { value: 'damage', label: 'Damaged Goods (-)' },
              { value: 'wastage', label: 'Vegetable / Perishable Wastage (-)' },
              { value: 'opening', label: 'Opening Balance Correction (+)' },
            ]}
          />
          <Input
            label={`Quantity (${selectedProduct?.stock_unit_code ?? 'units'})`}
            type="number"
            step="0.001"
            required
            value={adjForm.quantity_change}
            onChange={(e) => setAdjForm({ ...adjForm, quantity_change: e.target.value })}
            placeholder="e.g., 5000 for 5000 g (5 kg)"
          />
          <Input
            label="Mandatory Reason"
            required
            value={adjForm.reason}
            onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
            placeholder="e.g., Morning sorting spoilage / stock count reconciliation"
          />
          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <History className="w-3.5 h-3.5" /> Logged in audit trail
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setAdjustOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Confirm Adjustment
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
