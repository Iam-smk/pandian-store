import React, { useState, useEffect, useCallback } from 'react';
import { Download, Printer, Info } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SalesTrendChart, PaymentBreakdownChart } from '@/components/charts/SalesCharts';
import { fetchReportsSummary } from '@/services/financeService';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import type { ReportsSummary } from '@/types/database';

function getMonthStartStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const ReportsPage: React.FC = () => {
  const { showToast } = useToast();
  const [startDate, setStartDate] = useState(getMonthStartStr);
  const [endDate, setEndDate] = useState(getTodayStr);
  const [report, setReport] = useState<ReportsSummary | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await fetchReportsSummary(startDate, endDate);
      setReport(data);
    } catch (err) {
      showToast('Failed to load reports', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [startDate, endDate, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportCsv = () => {
    if (!report) return;
    const rows: string[] = [
      'Section,Label,Quantity,Amount(INR)',
      `Summary,POS Sales,${report.pos_bills_count},${report.pos_sales_total}`,
      `Summary,POS Cash/UPI/Card Collected,,${report.pos_cash_collected}`,
      `Summary,Credit (Udhar) Issued,,${report.credit_issued}`,
      `Summary,Credit Collected,,${report.credit_collected}`,
      `Summary,Online Orders Delivered,${report.online_orders_count},${report.online_delivered_total}`,
      `Summary,Expenses,,${report.expenses_total ?? 0}`,
      `Summary,Purchases,,${report.purchases_total ?? 0}`,
      `Summary,Estimated Gross Profit,,${report.estimated_gross_profit ?? 0}`,
      `Summary,Estimated Net Profit,,${report.estimated_net_profit ?? 0}`,
      ...(report.best_sellers ?? []).map(
        (b) => `BestSeller,"${b.name_en.replace(/"/g, '""')}",${b.total_qty},${b.total_revenue}`
      ),
      ...(report.category_sales ?? []).map(
        (c) => `CategorySales,"${c.name_en.replace(/"/g, '""')}",,${c.total_revenue}`
      ),
    ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pandian-store-report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Reports & Profit Analytics</h1>
          <p className="text-sm text-slate-500">
            Sales, category breakdown, expenses, credit exposure & estimated gross vs net profit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          />
          <span className="text-xs text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          />
          <Button variant="outline" size="sm" icon={<Download className="w-4 h-4" />} onClick={exportCsv}>
            Export CSV
          </Button>
          <Button variant="primary" size="sm" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
            Print / PDF
          </Button>
        </div>
      </div>

      {report && (
        <div className="space-y-6 print-area">
          <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3.5 flex items-start gap-2.5 text-xs text-brand-900">
            <Info className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
            <div>
              <strong>Profit Calculation Note:</strong> Estimated Gross Profit = Total Sales −
              Recorded Purchase Cost of Sold Items. Estimated Net Profit = Gross Profit − Recorded
              Expenses. Credit (Udhar) issued is tracked separately from received cash payments.
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Total POS + Online Sales</span>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {formatINR(Number(report.pos_sales_total) + Number(report.online_delivered_total))}
              </p>
            </Card>
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Total Expenses</span>
              <p className="text-2xl font-extrabold text-chili-600 mt-1">
                {formatINR(report.expenses_total)}
              </p>
            </Card>
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Estimated Gross Profit</span>
              <p className="text-2xl font-extrabold text-brand-800 mt-1">
                {formatINR(report.estimated_gross_profit)}
              </p>
            </Card>
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Estimated Net Profit</span>
              <p
                className={`text-2xl font-extrabold mt-1 ${
                  Number(report.estimated_net_profit ?? 0) >= 0 ? 'text-brand-700' : 'text-chili-600'
                }`}
              >
                {formatINR(report.estimated_net_profit)}
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2">
              <h2 className="text-base font-bold text-slate-900 mb-3">Daily Sales Trend</h2>
              <SalesTrendChart data={report.daily_series ?? []} />
            </Card>
            <Card>
              <h2 className="text-base font-bold text-slate-900 mb-3">Payment Methods</h2>
              <PaymentBreakdownChart data={report.payment_breakdown ?? []} />
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <h2 className="text-base font-bold text-slate-900 mb-3">Category-wise Sales</h2>
              <div className="divide-y divide-slate-100 text-sm">
                {(report.category_sales ?? []).map((cat) => (
                  <div key={cat.category_id} className="py-2.5 flex justify-between">
                    <span className="font-semibold text-slate-800">{cat.name_en}</span>
                    <span className="font-bold text-brand-900">{formatINR(cat.total_revenue)}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="text-base font-bold text-slate-900 mb-3">Top 10 Products</h2>
              <div className="divide-y divide-slate-100 text-sm">
                {(report.best_sellers ?? []).map((item) => (
                  <div key={item.product_id} className="py-2.5 flex justify-between">
                    <div>
                      <span className="font-semibold text-slate-800">{item.name_en}</span>
                      <span className="text-xs text-slate-400 ml-2">({item.total_qty} qty)</span>
                    </div>
                    <span className="font-bold text-slate-900">{formatINR(item.total_revenue)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
