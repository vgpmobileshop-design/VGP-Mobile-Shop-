import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AdvertisementRecord,
  BackupHistoryRecord,
  BackupPolicyRecord,
  CustomerRecord,
  ExpenseRecord,
  InvoiceRecord,
  ModelGroupRecord,
  ProductRecord,
  PurchaseRecord,
  RepairEnquiryRecord,
  RepairJobRecord,
  ServicePriceRecord,
  StockMovementRecord,
  SupplierRecord,
} from '../types/pos';
import type { PosAuthState } from './usePosAuth';

export interface ShopDataState {
  loading: boolean;
  customers: CustomerRecord[];
  repairJobs: RepairJobRecord[];
  products: ProductRecord[];
  modelGroups: ModelGroupRecord[];
  suppliers: SupplierRecord[];
  purchases: PurchaseRecord[];
  stockMovements: StockMovementRecord[];
  servicePrices: ServicePriceRecord[];
  invoices: InvoiceRecord[];
  expenses: ExpenseRecord[];
  advertisements: AdvertisementRecord[];
  repairEnquiries: RepairEnquiryRecord[];
  backups: BackupHistoryRecord[];
  backupPolicy: BackupPolicyRecord | null;
}

export function useShopData(authState: PosAuthState): ShopDataState {
  const { authReady, firebaseUser, hasDashboardAccess, isOwner, adminRecord } = authState;
  const uid = firebaseUser?.uid ?? null;
  const enabled = Boolean(authReady && uid && hasDashboardAccess);

  const canCustomers = Boolean(
    isOwner ||
      adminRecord?.permissions?.manageCustomers ||
      adminRecord?.permissions?.manageJobCards ||
      adminRecord?.permissions?.manageBilling
  );
  const canJobs = Boolean(isOwner || adminRecord?.permissions?.manageJobCards);
  const canStock = Boolean(
    isOwner || adminRecord?.permissions?.manageStock || adminRecord?.permissions?.manageBilling
  );
  const canPurchases = Boolean(
    isOwner || adminRecord?.permissions?.manageStock || adminRecord?.permissions?.viewReports
  );
  const canServicePrices = Boolean(
    isOwner || adminRecord?.permissions?.manageJobCards || adminRecord?.permissions?.manageBilling
  );
  const canBilling = Boolean(
    isOwner ||
      adminRecord?.permissions?.manageBilling ||
      adminRecord?.permissions?.manageCustomers ||
      adminRecord?.permissions?.viewReports
  );
  const canReports = Boolean(
    isOwner || adminRecord?.permissions?.viewReports || adminRecord?.permissions?.manageBilling
  );

  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [repairJobs, setRepairJobs] = useState<RepairJobRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [modelGroups, setModelGroups] = useState<ModelGroupRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovementRecord[]>([]);
  const [servicePrices, setServicePrices] = useState<ServicePriceRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [advertisements, setAdvertisements] = useState<AdvertisementRecord[]>([]);
  const [repairEnquiries, setRepairEnquiries] = useState<RepairEnquiryRecord[]>([]);
  const [backups, setBackups] = useState<BackupHistoryRecord[]>([]);
  const [backupPolicy, setBackupPolicy] = useState<BackupPolicyRecord | null>(null);
  const [loadedFlags, setLoadedFlags] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!enabled) {
      setCustomers([]);
      setRepairJobs([]);
      setProducts([]);
      setModelGroups([]);
      setSuppliers([]);
      setPurchases([]);
      setStockMovements([]);
      setServicePrices([]);
      setInvoices([]);
      setExpenses([]);
      setAdvertisements([]);
      setRepairEnquiries([]);
      setBackups([]);
      setBackupPolicy(null);
      setLoadedFlags({});
      return;
    }

    const unsubs: (() => void)[] = [];
    const markLoaded = (key: string) =>
      setLoadedFlags((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

    if (canCustomers || canReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'customers'), orderBy('updatedAt', 'desc'), limit(250)),
          (snap) => {
            setCustomers(snap.docs.map((d) => d.data() as CustomerRecord));
            markLoaded('customers');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
        )
      );
    }

    if (canJobs || canReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'repairJobs'), orderBy('createdAt', 'desc'), limit(250)),
          (snap) => {
            setRepairJobs(snap.docs.map((d) => d.data() as RepairJobRecord));
            markLoaded('repairJobs');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'repairJobs')
        )
      );
    }

    if (canStock || canReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'products'), orderBy('name', 'asc'), limit(300)),
          (snap) => {
            setProducts(snap.docs.map((d) => d.data() as ProductRecord));
            markLoaded('products');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'products')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'modelGroups'), orderBy('groupName', 'asc'), limit(100)),
          (snap) => {
            setModelGroups(snap.docs.map((d) => d.data() as ModelGroupRecord));
            markLoaded('modelGroups');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'modelGroups')
        )
      );
    }

    if (canPurchases) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'suppliers'), orderBy('name', 'asc'), limit(200)),
          (snap) => {
            setSuppliers(snap.docs.map((d) => d.data() as SupplierRecord));
            markLoaded('suppliers');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'purchases'), orderBy('createdAt', 'desc'), limit(250)),
          (snap) => {
            setPurchases(snap.docs.map((d) => d.data() as PurchaseRecord));
            markLoaded('purchases');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'purchases')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'stockMovements'), orderBy('createdAt', 'desc'), limit(250)),
          (snap) => {
            setStockMovements(snap.docs.map((d) => d.data() as StockMovementRecord));
            markLoaded('stockMovements');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'stockMovements')
        )
      );
    }

    if (canServicePrices) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'servicePrices'), orderBy('brand', 'asc'), limit(250)),
          (snap) => {
            setServicePrices(snap.docs.map((d) => d.data() as ServicePriceRecord));
            markLoaded('servicePrices');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'servicePrices')
        )
      );
    }

    if (canBilling) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(300)),
          (snap) => {
            setInvoices(snap.docs.map((d) => d.data() as InvoiceRecord));
            markLoaded('invoices');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'invoices')
        )
      );
    }

    if (canReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'expenses'), orderBy('expenseDate', 'desc'), limit(300)),
          (snap) => {
            setExpenses(snap.docs.map((d) => d.data() as ExpenseRecord));
            markLoaded('expenses');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
        )
      );
    }

    // Owner and Approved Admins can manage advertisements and view customer enquiries
    unsubs.push(
      onSnapshot(
        query(collection(db, 'advertisements'), orderBy('updatedAt', 'desc'), limit(100)),
        (snap) => {
          setAdvertisements(snap.docs.map((d) => d.data() as AdvertisementRecord));
          markLoaded('advertisements');
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'advertisements')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'repairEnquiries'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => {
          setRepairEnquiries(snap.docs.map((d) => d.data() as RepairEnquiryRecord));
          markLoaded('repairEnquiries');
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'repairEnquiries')
      )
    );

    if (isOwner) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'backups'), orderBy('createdAt', 'desc'), limit(50)),
          (snap) => {
            setBackups(snap.docs.map((d) => d.data() as BackupHistoryRecord));
            markLoaded('backups');
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'backups')
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'system', 'backupPolicy'),
          (snap) => {
            setBackupPolicy(snap.exists() ? (snap.data() as BackupPolicyRecord) : null);
            markLoaded('backupPolicy');
          },
          (err) => handleFirestoreError(err, OperationType.GET, 'system/backupPolicy')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    enabled,
    isOwner,
    canCustomers,
    canJobs,
    canStock,
    canPurchases,
    canServicePrices,
    canBilling,
    canReports,
  ]);

  const loading =
    enabled && canStock && !loadedFlags.products && canCustomers && !loadedFlags.customers;

  return {
    loading,
    customers,
    repairJobs,
    products,
    modelGroups,
    suppliers,
    purchases,
    stockMovements,
    servicePrices,
    invoices,
    expenses,
    advertisements,
    repairEnquiries,
    backups,
    backupPolicy,
  };
}
