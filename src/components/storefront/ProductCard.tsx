import React, { useState } from 'react';
import { ShoppingBag, Plus, Minus, Check } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useLanguage } from '@/contexts/LanguageContext';
import { useCart } from '@/contexts/CartContext';
import { useToast } from '@/contexts/ToastContext';
import { formatINR } from '@/utils/currency';
import { getQuickQuantityPresets, toSellingQuantity } from '@/utils/units';
import type { ProductSearchItem } from '@/types/database';

export const ProductCard: React.FC<{ product: ProductSearchItem }> = ({ product }) => {
  const { t, language } = useLanguage();
  const { addItem } = useCart();
  const { showToast } = useToast();

  const step = product.allow_decimal_qty ? 0.5 : 1;
  const [selectedQty, setSelectedQty] = useState<number>(product.allow_decimal_qty ? 1 : 1);
  const [justAdded, setJustAdded] = useState(false);

  const availSelling = toSellingQuantity(product.available_stock, product.unit_conversion_ratio);
  const isOut = product.track_inventory && product.available_stock <= 0;
  const isLow = product.track_inventory && !isOut && product.available_stock <= product.min_stock_level;

  const presets = getQuickQuantityPresets(product.selling_unit_code, product.allow_decimal_qty);

  const handleAdd = () => {
    if (isOut) return;
    addItem(product, selectedQty);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1200);
    showToast(
      `${language === 'ta' && product.name_ta ? product.name_ta : product.name_en} (${selectedQty} ${product.selling_unit_code})`,
      'success',
      t.storefront.addedToCart
    );
  };

  return (
    <div className="rounded-2xl border border-cream-300 bg-white shadow-soft hover:shadow-card transition-all overflow-hidden flex flex-col justify-between">
      <div>
        <div className="relative h-36 bg-cream-50 flex items-center justify-center overflow-hidden border-b border-cream-200">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name_en}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-brand-700/70">
              <ShoppingBag className="w-9 h-9 mb-1" />
              <span className="text-[11px] font-bold uppercase tracking-wider">
                {product.category_name_en}
              </span>
            </div>
          )}

          <div className="absolute top-2.5 left-2.5">
            {isOut ? (
              <Badge variant="danger">{t.storefront.outOfStock}</Badge>
            ) : isLow ? (
              <Badge variant="warning">{t.storefront.lowStock}</Badge>
            ) : (
              <Badge variant="success">{t.storefront.inStock}</Badge>
            )}
          </div>
        </div>

        <div className="p-3.5">
          <p className="text-[11px] font-semibold text-brand-700 uppercase tracking-wide">
            {language === 'ta' && product.category_name_ta
              ? product.category_name_ta
              : product.category_name_en}
          </p>
          <h3 className="font-bold text-slate-900 text-sm sm:text-base mt-0.5 line-clamp-2">
            {product.name_en}
          </h3>
          {product.name_ta && (
            <p className="text-xs text-slate-500 font-tamil mt-0.5">{product.name_ta}</p>
          )}

          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-lg font-extrabold text-brand-900">
              {formatINR(product.selling_price)}
            </span>
            <span className="text-xs font-medium text-slate-500">
              / {product.selling_unit_code}
            </span>
            {product.mrp && product.mrp > product.selling_price && (
              <span className="text-xs text-slate-400 line-through">
                {formatINR(product.mrp)}
              </span>
            )}
          </div>

          {!isOut && product.track_inventory && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              Available: {availSelling} {product.selling_unit_code}
            </p>
          )}
        </div>
      </div>

      <div className="px-3.5 pb-3.5 space-y-2.5">
        {product.allow_decimal_qty && !isOut && (
          <div className="flex flex-wrap gap-1">
            {presets.slice(0, 4).map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setSelectedQty(preset.sellingQty)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  selectedQty === preset.sellingQty
                    ? 'bg-brand-700 text-white border-brand-700'
                    : 'bg-cream-50 text-slate-700 border-cream-300 hover:bg-cream-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-300 bg-cream-50">
            <button
              type="button"
              disabled={isOut || selectedQty <= step}
              onClick={() => setSelectedQty((q) => Math.max(step, Number((q - step).toFixed(2))))}
              className="p-2 text-slate-700 hover:bg-cream-200 rounded-l-xl disabled:opacity-40"
              aria-label="Decrease quantity"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 text-xs font-bold text-slate-900 min-w-[44px] text-center">
              {selectedQty} {product.selling_unit_code}
            </span>
            <button
              type="button"
              disabled={isOut}
              onClick={() => setSelectedQty((q) => Number((q + step).toFixed(2)))}
              className="p-2 text-slate-700 hover:bg-cream-200 rounded-r-xl disabled:opacity-40"
              aria-label="Increase quantity"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <Button
            variant={justAdded ? 'secondary' : 'primary'}
            size="sm"
            disabled={isOut}
            onClick={handleAdd}
            className="flex-1 h-9"
            icon={justAdded ? <Check className="w-4 h-4" /> : undefined}
          >
            {isOut ? t.storefront.outOfStock : justAdded ? 'Added' : t.storefront.addToCart}
          </Button>
        </div>
      </div>
    </div>
  );
};
