import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../lib/firebase';
import {
  type BranchRecord,
  DEFAULT_BRANCHES,
  SHOP_CALL_NUMBER,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
} from '../types/pos';

export interface BranchesState {
  branches: BranchRecord[];
  activeBranches: BranchRecord[];
  firestoreBranchIds: Set<string>;
  isAllDefaultsSynced: boolean;
  loaded: boolean;
}

export function useBranches(
  isOwnerOrAdmin: boolean = false,
  contactFallback?: ShopContactInfo
): BranchesState {
  const [rawDocs, setRawDocs] = useState<BranchRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const fallbackCall = contactFallback?.callNumber || SHOP_CALL_NUMBER;
  const fallbackWa = contactFallback?.whatsappNumber || SHOP_WHATSAPP_NUMBER;

  useEffect(() => {
    const q = isOwnerOrAdmin
      ? query(collection(db, 'branches'), orderBy('sortOrder', 'asc'), limit(20))
      : query(
          collection(db, 'branches'),
          where('isActive', '==', true),
          limit(20)
        );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as BranchRecord);
        list.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
        setRawDocs(list);
        setLoaded(true);
      },
      () => {
        setRawDocs([]);
        setLoaded(true);
      }
    );

    return () => unsub();
  }, [isOwnerOrAdmin]);

  const firestoreBranchIds = useMemo(
    () => new Set(rawDocs.map((b) => b.id)),
    [rawDocs]
  );

  const isAllDefaultsSynced = useMemo(
    () =>
      DEFAULT_BRANCHES.every((def) => firestoreBranchIds.has(def.id)),
    [firestoreBranchIds]
  );

  // Merge Firestore records with guaranteed Payur & Sappanipatti defaults so restarts never duplicate or break UI
  const branches = useMemo(() => {
    const byId = new Map<string, BranchRecord>();
    for (const def of DEFAULT_BRANCHES) {
      byId.set(def.id, {
        ...def,
        callNumber: fallbackCall,
        whatsappNumber: fallbackWa,
      });
    }
    for (const docItem of rawDocs) {
      byId.set(docItem.id, {
        ...docItem,
        callNumber: docItem.callNumber || fallbackCall,
        whatsappNumber: docItem.whatsappNumber || fallbackWa,
      });
    }
    return Array.from(byId.values()).sort(
      (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)
    );
  }, [rawDocs, fallbackCall, fallbackWa]);

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches]
  );

  return {
    branches,
    activeBranches,
    firestoreBranchIds,
    isAllDefaultsSynced,
    loaded,
  };
}
