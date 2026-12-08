import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import type { ProductSearchItem, UnitCode } from '@/types/database';
import { roundMoney, roundQty } from '@/utils/currency';

export interface StorefrontCartItem {
  productId: string;
  nameEn: string;
  nameTa: string;
  sellingUnitCode: UnitCode;
  allowDecimalQty: boolean;
  unitPrice: number;
  unitConversionRatio: number;
  availableStock: number;
  imageUrl: string | null;
  quantity: number;
}

interface CartContextValue {
  items: StorefrontCartItem[];
  itemCount: number;
  subtotal: number;
  addItem: (product: ProductSearchItem, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
}

const CART_STORAGE_KEY = 'pandian_store_customer_cart_v1';

const CartContext = createContext<CartContextValue | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<StorefrontCartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as StorefrontCartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota issues
    }
  }, [items]);

  const addItem = useCallback((product: ProductSearchItem, quantity?: number) => {
    const step = quantity ?? (product.allow_decimal_qty ? 0.5 : 1);
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = roundQty(existing.quantity + step);
        return prev.map((i) => (i.productId === product.id ? { ...i, quantity: nextQty } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          nameEn: product.name_en,
          nameTa: product.name_ta,
          sellingUnitCode: product.selling_unit_code,
          allowDecimalQty: product.allow_decimal_qty,
          unitPrice: product.selling_price,
          unitConversionRatio: product.unit_conversion_ratio,
          availableStock: product.available_stock,
          imageUrl: product.image_url,
          quantity: roundQty(step),
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    const cleanQty = roundQty(quantity);
    setItems((prev) => {
      if (cleanQty <= 0) {
        return prev.filter((i) => i.productId !== productId);
      }
      return prev.map((i) => (i.productId === productId ? { ...i, quantity: cleanQty } : i));
    });
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const subtotal = useMemo(
    () => roundMoney(items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)),
    [items]
  );

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount: items.length,
        subtotal,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
