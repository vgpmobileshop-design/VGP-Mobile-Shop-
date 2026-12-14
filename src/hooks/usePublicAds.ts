import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../lib/firebase';
import type { AdvertisementRecord } from '../types/pos';

export function usePublicAds() {
  const [ads, setAds] = useState<AdvertisementRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, 'advertisements'),
      where('enabled', '==', true),
      limit(40)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setAds(snap.docs.map((d) => d.data() as AdvertisementRecord));
        setLoading(false);
      },
      () => {
        // Keep storefront resilient if rules or network fail temporarily
        setAds([]);
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  const activeAds = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return ads.filter((ad) => {
      if (!ad.enabled) return false;
      if (ad.startDate && ad.startDate > today) return false;
      if (ad.endDate && ad.endDate < today) return false;
      return true;
    });
  }, [ads]);

  return { activeAds, loading };
}
