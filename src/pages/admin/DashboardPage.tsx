import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  IndianRupee,
  Receipt,
  ShoppingBag,
  Package,
  AlertTriangle,
  Wallet,
  Clock,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SkeletonBlock } from '@/components/ui/Skeleton';
import { SalesTrendChart, PaymentBreakdownChart } from '@/components/charts/SalesCharts';
import { fetchReportsSummary } from '@/services/financeService';
import { fetchRecentSales } from '@/services/posService';
import { fetchAllOrders } from '@/services/orderService';
import { seedInitialStoreData } from '@/services/seedService';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import type { OnlineOrder, ReportsSummary, Sale } from '@/types/database';

type DatePreset = 'today' | 'yesterday' | 'last7' | 'month' | 'custom';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DashboardPage: React.FC = () => {
  const { user, hasPermission, roleSlug } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const canViewSales = roleSlug === 'owner' || roleSlug === 'manager' || hasPermission('pos.view');
  const canViewOrders = roleSlug === 'owner' || roleSlug === 'manager' || hasPermission('orders.manage');
  const canViewFinancials = roleSlug === 'owner' || roleSlug === 'manager' || hasPermission('reports.financial');
  const [seeding, setSeeding] = useState(false);

  const [preset, setPreset] = useState<DatePreset>('today');
  const [startDate, setStartDate] = useState<string>(() => toLocalDateStr(new Date()));
  const [endDate, setEndDate] = useState<string>(() => toLocalDateStr(new Date()));
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [recentOrders, setRecentOrders] = useState<OnlineOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const applyPreset = (next: DatePreset) => {
    setPreset(next);
    const now = new Date();
    if (next === 'today') {
      const s = toLocalDateStr(now);
      setStartDate(s);
      setEndDate(s);
    } else if (next === 'yesterday') {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      const s = toLocalDateStr(y);
      setStartDate(s);
      setEndDate(s);
    } else if (next === 'last7') {
      const s = new Date(now);
      s.setDate(now.getDate() - 6);
      setStartDate(toLocalDateStr(s));
      setEndDate(toLocalDateStr(now));
    } else if (next === 'month') {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toLocalDateStr(s));
      setEndDate(toLocalDateStr(now));
    }
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [rep, sales, orders] = await Promise.all([
        fetchReportsSummary(startDate, endDate, {
          canViewFinancials,
          canViewSales,
          canViewOrders,
        }),
        canViewSales ? fetchRecentSales(6) : Promise.resolve([]),
        canViewOrders ? fetchAllOrders('all') : Promise.resolve([]),
      ]);
      setSummary(rep);
      setRecentSales(sales);
      setRecentOrders(orders.slice(0, 6));
    } catch (err) {
      showToast('Failed to load dashboard metrics', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, canViewFinancials, canViewSales, canViewOrders, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalCombinedSales =
    Number(summary?.pos_sales_total ?? 0) + Number(summary?.online_delivered_total ?? 0);

  const handleSeedStore = async () => {
    try {
      setSeeding(true);
      const res = await seedInitialStoreData(user?.uid);
      if (res.createdProducts > 0) {
        showToast(`Loaded ${res.createdProducts} starter products & Sivakasi delivery areas`, 'success');
      } else {
        showToast('Store catalogue is already initialized', 'info');
      }
      await loadData();
    } catch (err) {
      showToast('Seed failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {roleSlug === 'owner' && !loading && (summary?.total_products ?? 0) === 0 && (
        <Card className="bg-brand-50 border-brand-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-extrabold text-brand-900 text-base">
              Initialize Pandian Store Starter Catalogue
            </h2>
            <p className="text-xs text-brand-800 mt-0.5">
              Load default Vegetables, Rice & Grains, Dals, Spices, Household items (no fruits), English/Tamil/Tanglish aliases, units, suppliers, and Sivakasi delivery zones into Firestore.
            </p>
          </div>
          <Button variant="primary" loading={seeding} onClick={() => void handleSeedStore()}>
            Load Starter Store Data
          </Button>
        </Card>
      )}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">{t.dashboard.title}</h1>
          <p className="text-sm text-slate-500">
            Live database figures for {startDate === endDate ? startDate : `${startDate} to ${endDate}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['today', t.dashboard.dateToday],
              ['yesterday', t.dashboard.dateYesterday],
              ['last7', t.dashboard.date7Days],
              ['month', t.dashboard.dateMonth],
              ['custom', t.dashboard.dateCustom],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                preset === key
                  ? 'bg-brand-700 text-white border-brand-700'
                  : 'bg-white text-slate-700 border-cream-300 hover:bg-cream-100'
              }`}
            >
              {label}
            </button>
          ))}
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void loadData()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {preset === 'custom' && (
        <Card padding="sm" className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-600">
            From:
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="ml-2 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            To:
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="ml-2 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
            />
          </label>
        </Card>
      )}

      {loading && !summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="bg-gradient-to-br from-brand-700 to-brand-900 text-white border-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-brand-100">
                  {t.dashboard.todaySales}
                </span>
                <IndianRupee className="w-5 h-5 text-brand-200" />
              </div>
              <p className="text-2xl font-extrabold mt-2">{formatINR(totalCombinedSales)}</p>
              <p className="text-xs text-brand-200 mt-1">
                POS: {formatINR(summary?.pos_sales_total)} • Online Delivered:{' '}
                {formatINR(summary?.online_delivered_total)}
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  {t.dashboard.cashCollected}
                </span>
                <Receipt className="w-5 h-5 text-brand-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 mt-2">
                {formatINR(
                  Number(summary?.pos_cash_collected ?? 0) + Number(summary?.credit_collected ?? 0)
                )}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {summary?.pos_bills_count ?? 0} POS bills • Credit issued:{' '}
                <span className="font-semibold text-amber-700">{formatINR(summary?.credit_issued)}</span>
              </p>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  {t.dashboard.onlineOrders}
                </span>
                <ShoppingBag className="w-5 h-5 text-harvest-500" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 mt-2">
                {summary?.online_orders_count ?? 0}
              </p>
              <div className="mt-1 flex items-center gap-2 text-xs">
                <Badge variant={Number(summary?.pending_orders_count) > 0 ? 'warning' : 'success'}>
                  <Clock className="w-3 h-3" />
                  {summary?.pending_orders_count ?? 0} active pending
                </Badge>
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  {t.dashboard.totalProducts}
                </span>
                <Package className="w-5 h-5 text-brand-700" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 mt-2">
                {summary?.total_products ?? 0}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <Link to="/admin/inventory" className="text-amber-700 font-semibold hover:underline">
                  {summary?.low_stock_count ?? 0} Low Stock
                </Link>
                <span className="text-slate-300">•</span>
                <Link to="/admin/inventory" className="text-chili-600 font-semibold hover:underline">
                  {summary?.out_of_stock_count ?? 0} Out of Stock
                </Link>
              </div>
            </Card>
          </div>

          {/* Financial Row (Only rendered when role has financial permission) */}
          {summary?.financials_visible && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">
                    {t.dashboard.expenses}
                  </span>
                  <Wallet className="w-4 h-4 text-chili-500" />
                </div>
                <p className="text-xl font-extrabold text-slate-900 mt-1.5">
                  {formatINR(summary.expenses_total)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Purchases recorded: {formatINR(summary.purchases_total)}
                </p>
              </Card>

              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">
                    {t.dashboard.estimatedGrossProfit}
                  </span>
                  <TrendingUp className="w-4 h-4 text-brand-600" />
                </div>
                <p className="text-xl font-extrabold text-brand-800 mt-1.5">
                  {formatINR(summary.estimated_gross_profit)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Est. Net Profit:{' '}
                  <strong
                    className={
                      Number(summary.estimated_net_profit ?? 0) >= 0
                        ? 'text-brand-700'
                        : 'text-chili-600'
                    }
                  >
                    {formatINR(summary.estimated_net_profit)}
                  </strong>
                </p>
              </Card>

              <Card>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase">
                    Total Pending Udhar (Credit)
                  </span>
                  <AlertTriangle className="w-4 h-4 text-harvest-500" />
                </div>
                <p className="text-xl font-extrabold text-harvest-600 mt-1.5">
                  {formatINR(summary.total_pending_credit)}
                </p>
                <Link
                  to="/admin/credit"
                  className="text-xs font-semibold text-brand-700 hover:underline mt-1 inline-block"
                >
                  Open Credit / Udhar Ledger →
                </Link>
              </Card>
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2">
              <h2 className="text-base font-bold text-slate-900 mb-1">Revenue Overview</h2>
              <p className="text-xs text-slate-500 mb-4">POS sales vs Delivered online orders</p>
              <SalesTrendChart data={summary?.daily_series ?? []} />
            </Card>

            <Card>
              <h2 className="text-base font-bold text-slate-900 mb-1">Received Payments Breakdown</h2>
              <p className="text-xs text-slate-500 mb-4">
                Excludes uncollected Credit / Udhar balances
              </p>
              <PaymentBreakdownChart data={summary?.payment_breakdown ?? []} />
            </Card>
          </div>

          {/* Best Sellers & Recent Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900">Best-Selling Products</h2>
                <Link to="/admin/reports" className="text-xs font-semibold text-brand-700 hover:underline">
                  Full Reports →
                </Link>
              </div>
              {summary?.best_sellers?.length ? (
                <div className="divide-y divide-slate-100">
                  {summary.best_sellers.slice(0, 6).map((item, idx) => (
                    <div key={item.product_id} className="py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-cream-200 text-xs font-bold text-slate-700 flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {item.name_en}
                          </p>
                          {item.name_ta && (
                            <p className="text-xs text-slate-500 font-tamil truncate">
                              {item.name_ta}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-slate-900">
                          {formatINR(item.total_revenue)}
                        </p>
                        <p className="text-xs text-slate-500">{item.total_qty} sold</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 py-6 text-center">No sales recorded in range</p>
              )}
            </Card>

            <Card>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900">Recent Transactions</h2>
                <Link to="/pos" className="text-xs font-semibold text-brand-700 hover:underline">
                  Open POS →
                </Link>
              </div>
              <div className="space-y-2.5">
                {recentSales.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-cream-50/70 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{s.invoice_number}</p>
                      <p className="text-xs text-slate-500">
                        {s.customer?.full_name ?? 'Walk-in'} •{' '}
                        {new Date(s.sale_date).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-slate-900">
                        {formatINR(s.total_amount)}
                      </p>
                      <Badge
                        variant={
                          s.payment_status === 'paid'
                            ? 'success'
                            : s.payment_status === 'credit'
                              ? 'warning'
                              : 'info'
                        }
                      >
                        {s.payment_status}
                      </Badge>
                    </div>
                  </div>
                ))}
                {recentOrders.slice(0, 3).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-xl border border-amber-100 bg-amber-50/50 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{o.order_number} (Online)</p>
                      <p className="text-xs text-slate-500">
                        {o.address_snapshot?.recipient_name} • {o.address_snapshot?.area_name}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-slate-900">
                        {formatINR(o.total_amount)}
                      </p>
                      <Badge variant="info">{o.order_status.replace(/_/g, ' ')}</Badge>
                    </div>
                  </div>
                ))}
                {recentSales.length === 0 && recentOrders.length === 0 && (
                  <p className="text-sm text-slate-400 py-6 text-center">No recent transactions yet</p>
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
