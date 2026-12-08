import React, { useState } from 'react';
import { Printer, Receipt, FileText } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { formatINRExact } from '@/utils/currency';
import type { Sale } from '@/types/database';

interface InvoiceReceiptModalProps {
  open: boolean;
  onClose: () => void;
  sale: Sale | null;
}

export const InvoiceReceiptModal: React.FC<InvoiceReceiptModalProps> = ({
  open,
  onClose,
  sale,
}) => {
  const { settings } = useStoreSettings();
  const [formatMode, setFormatMode] = useState<'thermal' | 'a4'>('thermal');

  if (!sale) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Invoice ${sale.invoice_number}`}
      subtitle="Print preview — 80mm thermal receipt or A4 invoice"
      size="lg"
    >
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
        <div className="inline-flex rounded-xl bg-cream-100 p-1 border border-cream-300">
          <button
            type="button"
            onClick={() => setFormatMode('thermal')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              formatMode === 'thermal' ? 'bg-brand-700 text-white' : 'text-slate-600'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            80mm Thermal
          </button>
          <button
            type="button"
            onClick={() => setFormatMode('a4')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              formatMode === 'a4' ? 'bg-brand-700 text-white' : 'text-slate-600'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            A4 Invoice
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" size="sm" icon={<Printer className="w-4 h-4" />} onClick={handlePrint}>
            Print Receipt
          </Button>
        </div>
      </div>

      <div
        className={`print-area bg-white border border-slate-200 rounded-xl p-5 mx-auto text-slate-900 ${
          formatMode === 'thermal' ? 'thermal-80mm max-w-[320px] font-mono text-xs' : 'w-full text-sm'
        }`}
      >
        <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
          <h3 className="font-extrabold text-base tracking-tight uppercase">{settings.store_name}</h3>
          <p className="text-xs text-slate-600">{settings.address}</p>
          <p className="text-xs text-slate-600">
            {settings.city}, {settings.state} - {settings.pincode}
          </p>
          {settings.phone && <p className="text-xs text-slate-600">Ph: {settings.phone}</p>}
          {settings.tax_enabled && settings.gstin && (
            <p className="text-xs font-semibold mt-0.5">GSTIN: {settings.gstin}</p>
          )}
        </div>

        <div className="flex justify-between text-xs mb-1">
          <span>
            <strong>Bill No:</strong> {sale.invoice_number}
          </span>
          <span>{new Date(sale.sale_date).toLocaleString('en-IN')}</span>
        </div>

        {sale.customer && (
          <div className="text-xs mb-2 pb-2 border-b border-dashed border-slate-200">
            <div>
              <strong>Customer:</strong> {sale.customer.full_name}
            </div>
            {sale.customer.phone && <div>Ph: {sale.customer.phone}</div>}
          </div>
        )}

        <table className="w-full text-left border-collapse my-2">
          <thead>
            <tr className="border-y border-dashed border-slate-300 text-[11px] uppercase">
              <th className="py-1.5 pr-2">Item</th>
              <th className="py-1.5 text-right">Qty</th>
              <th className="py-1.5 text-right">Rate</th>
              <th className="py-1.5 text-right">Amt</th>
            </tr>
          </thead>
          <tbody>
            {(sale.sale_items ?? []).map((item) => (
              <tr key={item.id} className="border-b border-slate-100">
                <td className="py-1.5 pr-2">{item.product_name_snapshot}</td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  {item.quantity} {item.unit_code_snapshot}
                </td>
                <td className="py-1.5 text-right">{formatINRExact(item.unit_price)}</td>
                <td className="py-1.5 text-right font-semibold">{formatINRExact(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-dashed border-slate-300 pt-2 space-y-1 text-xs">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatINRExact(sale.subtotal)}</span>
          </div>
          {sale.discount_amount > 0 && (
            <div className="flex justify-between text-brand-700">
              <span>Discount</span>
              <span>-{formatINRExact(sale.discount_amount)}</span>
            </div>
          )}
          {settings.tax_enabled && sale.tax_amount > 0 && (
            <div className="flex justify-between">
              <span>Tax</span>
              <span>{formatINRExact(sale.tax_amount)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-extrabold border-t border-slate-300 pt-1.5 mt-1">
            <span>TOTAL</span>
            <span>{formatINRExact(sale.total_amount)}</span>
          </div>
          <div className="flex justify-between">
            <span>Paid ({sale.payment_summary?.map((p) => p.method.toUpperCase()).join(' + ') || 'Cash'})</span>
            <span>{formatINRExact(sale.paid_amount)}</span>
          </div>
          {sale.credit_amount > 0 && (
            <div className="flex justify-between font-bold text-amber-700">
              <span>Credit / Udhar Balance Added</span>
              <span>{formatINRExact(sale.credit_amount)}</span>
            </div>
          )}
        </div>

        <div className="text-center border-t border-dashed border-slate-300 mt-4 pt-3 text-[11px] text-slate-600">
          <p className="font-semibold">{settings.invoice_footer}</p>
        </div>
      </div>
    </Modal>
  );
};
