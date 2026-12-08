import React, { useState } from 'react';
import { formatINR } from '@/utils/currency';

interface DailyPoint {
  day: string;
  pos_sales: number;
  online_sales: number;
}

export const SalesTrendChart: React.FC<{ data: DailyPoint[] }> = ({ data }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-400">
        No sales chart data in selected period
      </div>
    );
  }

  const maxTotal = Math.max(
    100,
    ...data.map((d) => Number(d.pos_sales || 0) + Number(d.online_sales || 0))
  );

  const visibleData = data.slice(-14);

  return (
    <div className="w-full">
      <div className="flex items-center justify-end gap-4 text-xs font-medium text-slate-600 mb-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-brand-700 inline-block" />
          POS Billing
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-harvest-500 inline-block" />
          Online Delivery
        </span>
      </div>

      <div className="relative h-56 flex items-end gap-1.5 sm:gap-2.5 pt-6 pb-2 border-b border-slate-200">
        {visibleData.map((point, idx) => {
          const pos = Number(point.pos_sales || 0);
          const online = Number(point.online_sales || 0);
          const total = pos + online;
          const posPct = Math.round((pos / maxTotal) * 100);
          const onlinePct = Math.round((online / maxTotal) * 100);
          const shortDate = point.day.slice(5);

          return (
            <div
              key={point.day}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="relative flex-1 flex flex-col items-center h-full justify-end group"
            >
              {hoverIdx === idx && (
                <div className="absolute -top-2 z-20 rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-[11px] whitespace-nowrap shadow-lg pointer-events-none">
                  <div className="font-bold">{point.day}</div>
                  <div>POS: {formatINR(pos)}</div>
                  <div>Online: {formatINR(online)}</div>
                  <div className="border-t border-slate-700 mt-0.5 pt-0.5 font-semibold">
                    Total: {formatINR(total)}
                  </div>
                </div>
              )}

              <div className="w-full max-w-[36px] flex flex-col-reverse items-stretch h-44 justify-start rounded-t-lg overflow-hidden bg-cream-100/80">
                {pos > 0 && (
                  <div
                    style={{ height: `${Math.max(posPct, 3)}%` }}
                    className="w-full bg-brand-700 transition-all duration-300 group-hover:bg-brand-600"
                  />
                )}
                {online > 0 && (
                  <div
                    style={{ height: `${Math.max(onlinePct, 3)}%` }}
                    className="w-full bg-harvest-500 transition-all duration-300 group-hover:bg-harvest-600"
                  />
                )}
              </div>
              <span className="mt-1.5 text-[10px] font-medium text-slate-500 truncate max-w-full">
                {shortDate}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface BreakdownItem {
  payment_method: string;
  total_amount: number;
  tx_count: number;
}

const methodColors: Record<string, string> = {
  cash: 'bg-brand-700',
  upi: 'bg-emerald-500',
  card: 'bg-sky-600',
  bank_transfer: 'bg-amber-500',
};

export const PaymentBreakdownChart: React.FC<{ data: BreakdownItem[] }> = ({ data }) => {
  const total = data.reduce((acc, item) => acc + Number(item.total_amount || 0), 0);
  if (!data || data.length === 0 || total <= 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-400">
        No confirmed monetary payments recorded yet
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100">
        {data.map((item) => {
          const pct = (Number(item.total_amount) / total) * 100;
          return (
            <div
              key={item.payment_method}
              style={{ width: `${pct}%` }}
              className={`${methodColors[item.payment_method] ?? 'bg-slate-500'} h-full`}
              title={`${item.payment_method.toUpperCase()}: ${formatINR(item.total_amount)}`}
            />
          );
        })}
      </div>

      <div className="space-y-2">
        {data.map((item) => {
          const pct = Math.round((Number(item.total_amount) / total) * 100);
          return (
            <div key={item.payment_method} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    methodColors[item.payment_method] ?? 'bg-slate-500'
                  }`}
                />
                <span className="font-semibold uppercase text-slate-700 text-xs">
                  {item.payment_method.replace('_', ' ')}
                </span>
                <span className="text-xs text-slate-400">({item.tx_count} txns)</span>
              </div>
              <div className="font-bold text-slate-900">
                {formatINR(item.total_amount)}{' '}
                <span className="text-xs font-normal text-slate-500">({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
