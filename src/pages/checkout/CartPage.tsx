import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useCart } from '@/contexts/CartContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useStoreSettings } from '@/contexts/StoreSettingsContext';
import { formatINR, formatINRExact, roundMoney } from '@/utils/currency';
import { formatCartQtySummary, parseUnitQuantityInput } from '@/utils/units';

export const CartPage: React.FC = () => {
  const { items, subtotal, updateQuantity, removeItem, clearCart } = useCart();
  const { t, language } = useLanguage();
  const { settings } = useStoreSettings();
  const [draftQtyInputs, setDraftQtyInputs] = useState<Record<string, string>>({});

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <EmptyState
          icon={<ShoppingBag className="w-7 h-7" />}
          title={t.storefront.emptyCartTitle}
          description={t.storefront.emptyCartDesc}
          action={
            <Link to="/shop">
              <Button variant="primary">{t.storefront.shopNow}</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const remainingForFree = Math.max(0, settings.default_free_delivery_threshold - subtotal);

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-slate-900">{t.nav.cart}</h1>
        <button
          type="button"
          onClick={clearCart}
          className="text-xs font-semibold text-chili-600 hover:underline"
        >
          Clear Cart
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-3">
          {items.map((item) => {
            const step = item.allowDecimalQty ? 0.5 : 1;
            const lineTotal = roundMoney(item.unitPrice * item.quantity);
            return (
              <Card key={item.productId} padding="sm" className="flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-slate-900 truncate">
                    {language === 'ta' && item.nameTa ? item.nameTa : item.nameEn}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {formatINR(item.unitPrice)} / {item.sellingUnitCode}
                    {item.allowDecimalQty && (
                      <span className="ml-1.5 font-semibold text-brand-800">
                        • {formatCartQtySummary(item.quantity, item.sellingUnitCode)}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="inline-flex items-center rounded-xl border border-slate-300 bg-cream-50">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftQtyInputs((prev) => {
                          if (!(item.productId in prev)) return prev;
                          const next = { ...prev };
                          delete next[item.productId];
                          return next;
                        });
                        updateQuantity(item.productId, item.quantity - step);
                      }}
                      className="p-2 hover:bg-cream-200 rounded-l-xl"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={
                        draftQtyInputs[item.productId] !== undefined
                          ? draftQtyInputs[item.productId]
                          : String(item.quantity)
                      }
                      onChange={(e) => {
                        const rawStr = e.target.value;
                        setDraftQtyInputs((prev) => ({
                          ...prev,
                          [item.productId]: rawStr,
                        }));
                        const parsed = parseUnitQuantityInput(rawStr, item.sellingUnitCode);
                        if (parsed !== null && parsed > 0) {
                          updateQuantity(item.productId, parsed);
                        }
                      }}
                      onBlur={() =>
                        setDraftQtyInputs((prev) => {
                          if (!(item.productId in prev)) return prev;
                          const next = { ...prev };
                          delete next[item.productId];
                          return next;
                        })
                      }
                      aria-label={`Cart quantity for ${item.nameEn}`}
                      className="w-14 bg-transparent py-1 text-center text-xs font-bold text-slate-900 focus:outline-none"
                    />
                    <span className="pr-1.5 text-[11px] font-semibold text-slate-500">
                      {item.sellingUnitCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftQtyInputs((prev) => {
                          if (!(item.productId in prev)) return prev;
                          const next = { ...prev };
                          delete next[item.productId];
                          return next;
                        });
                        updateQuantity(item.productId, item.quantity + step);
                      }}
                      className="p-2 hover:bg-cream-200 rounded-r-xl"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="w-20 text-right font-extrabold text-brand-900 text-sm">
                    {formatINRExact(lineTotal)}
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.productId)}
                    className="p-1.5 text-slate-400 hover:text-chili-600"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="lg:col-span-4">
          <Card className="space-y-4 sticky top-24">
            <h2 className="text-base font-bold text-slate-900">Order Summary</h2>
            <div className="rounded-xl bg-brand-50 border border-brand-100 p-3 text-xs text-brand-900">
              {remainingForFree > 0 ? (
                <span>
                  Add <strong>{formatINR(remainingForFree)}</strong> more for free Sivakasi delivery (standard areas)!
                </span>
              ) : (
                <span className="font-semibold">
                  You qualify for Free Delivery across standard Sivakasi areas!
                </span>
              )}
            </div>

            <div className="space-y-2 text-sm border-t border-slate-100 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-600">{t.common.subtotal}</span>
                <span className="font-bold">{formatINRExact(subtotal)}</span>
              </div>
              <p className="text-xs text-slate-400">
                Delivery fee & coupons calculated at checkout based on your Sivakasi delivery area.
              </p>
            </div>

            <Link to="/checkout" className="block">
              <Button variant="primary" size="lg" className="w-full">
                {t.storefront.checkout}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
};
