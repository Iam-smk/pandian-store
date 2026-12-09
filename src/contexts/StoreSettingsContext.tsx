import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import type { StoreSettings } from '@/types/database';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  id: 1,
  store_name: 'Pandian Store',
  store_name_ta: 'பாண்டியன் ஸ்டோர்',
  tagline: 'Freshness • Quality • Always Near You',
  address: 'Main Bazaar Road',
  city: 'Sivakasi',
  state: 'Tamil Nadu',
  pincode: '626123',
  phone: '',
  email: '',
  logo_url: '/assets/pandian-store-logo.jpg',
  upi_id: '',
  upi_qr_url: '',
  invoice_prefix: 'PS-INV',
  order_prefix: 'PS-ORD',
  purchase_prefix: 'PS-PUR',
  return_prefix: 'PS-RET',
  invoice_footer: 'Thank you for shopping with Pandian Store, Sivakasi!',
  currency_code: 'INR',
  currency_symbol: '₹',
  tax_enabled: false,
  gstin: '',
  default_tax_rate: 0,
  allow_negative_stock: false,
  default_delivery_fee: 25,
  default_min_order: 150,
  default_free_delivery_threshold: 500,
  max_delivery_distance_km: 8,
  delivery_time_slots: [
    '07:00 AM - 09:30 AM',
    '10:00 AM - 01:00 PM',
    '04:00 PM - 06:30 PM',
    '06:30 PM - 09:00 PM',
  ],
  business_hours: {
    open: '06:30',
    close: '21:30',
    days: 'Mon - Sun',
  },
  default_language: 'en',
  enable_phone_otp: true,
  enable_card_online: false,
};

interface StoreSettingsContextValue {
  settings: StoreSettings;
  loading: boolean;
  refreshSettings: () => Promise<void>;
}

const StoreSettingsContext = createContext<StoreSettingsContextValue | undefined>(undefined);

export const StoreSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  const refreshSettings = useCallback(async () => {
    if (!db) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const snap = await getDoc(doc(db, 'store_settings', 'main'));
      if (snap.exists()) {
        setSettings({
          ...DEFAULT_STORE_SETTINGS,
          ...(snap.data() as Partial<StoreSettings>),
        });
      }
    } catch {
      // Fall back cleanly to defaults if rules are not yet published
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  return (
    <StoreSettingsContext.Provider value={{ settings, loading, refreshSettings }}>
      {children}
    </StoreSettingsContext.Provider>
  );
};

export function useStoreSettings(): StoreSettingsContextValue {
  const ctx = useContext(StoreSettingsContext);
  if (!ctx) throw new Error('useStoreSettings must be used within StoreSettingsProvider');
  return ctx;
}
