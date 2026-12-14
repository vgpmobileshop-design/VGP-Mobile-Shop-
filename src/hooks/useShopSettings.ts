import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../lib/firebase';
import {
  SHOP_CALL_NUMBER,
  SHOP_NAME,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
  type ShopSettingsRecord,
} from '../types/pos';

export interface ShopSettingsState {
  shopSettings: ShopSettingsRecord;
  shopContact: ShopContactInfo;
  isSyncedFromFirebase: boolean;
  loading: boolean;
}

const DEFAULT_SETTINGS: ShopSettingsRecord = {
  id: 'default',
  shopName: SHOP_NAME,
  callNumber: SHOP_CALL_NUMBER,
  whatsappNumber: SHOP_WHATSAPP_NUMBER,
  updatedBy: '',
  updatedAt: null,
};

export function useShopSettings(): ShopSettingsState {
  const [record, setRecord] = useState<ShopSettingsRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ref = doc(db, 'shopSettings', 'default');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<ShopSettingsRecord>;
          setRecord({
            id: 'default',
            shopName: data.shopName?.trim() || SHOP_NAME,
            callNumber: data.callNumber?.trim() || SHOP_CALL_NUMBER,
            whatsappNumber: data.whatsappNumber?.trim() || SHOP_WHATSAPP_NUMBER,
            updatedBy: data.updatedBy || '',
            updatedAt: data.updatedAt ?? null,
          });
        } else {
          setRecord(null);
        }
        setLoading(false);
      },
      () => {
        // Fallback safely to official shop defaults if offline or restricted
        setRecord(null);
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  const shopSettings = record ?? DEFAULT_SETTINGS;
  const shopContact = useMemo<ShopContactInfo>(
    () => ({
      callNumber: shopSettings.callNumber || SHOP_CALL_NUMBER,
      whatsappNumber: shopSettings.whatsappNumber || SHOP_WHATSAPP_NUMBER,
    }),
    [shopSettings.callNumber, shopSettings.whatsappNumber]
  );

  return {
    shopSettings,
    shopContact,
    isSyncedFromFirebase: Boolean(record),
    loading,
  };
}
