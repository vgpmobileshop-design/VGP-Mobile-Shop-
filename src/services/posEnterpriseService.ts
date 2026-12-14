import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type AdPlacement,
  type AdvertisementRecord,
  type AuditAction,
  type BackupPolicyRecord,
  type BackupSnapshotPayload,
  type BranchRecord,
  type CustomerRecord,
  DEFAULT_BRANCH_ID,
  DEFAULT_BRANCHES,
  type EnquiryStatus,
  type ExpenseCategory,
  type ExpenseRecord,
  type InvoiceRecord,
  MAX_IMAGE_DATA_LEN,
  MAX_SUMMARY_LEN,
  type ModelGroupRecord,
  OWNER_EMAIL,
  type ProductRecord,
  type PurchaseRecord,
  type RepairEnquiryRecord,
  type RepairJobRecord,
  type ServicePriceRecord,
  SHOP_CALL_NUMBER,
  SHOP_NAME,
  SHOP_WHATSAPP_NUMBER,
  type ShopSettingsRecord,
  type StockMovementRecord,
  type SupplierRecord,
  VALID_ID_REGEX,
} from '../types/pos';

function clamp(val: string | null | undefined, maxLen: number, fallback = ''): string {
  const s = (val ?? '').trim();
  return (s.length > 0 ? s : fallback).slice(0, maxLen);
}

function toMoney(val: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function toInt(val: number): number {
  const n = Math.trunc(Number(val));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function buildAuditDoc(
  actor: User,
  action: AuditAction,
  targetUid: string,
  targetLabel: string,
  summary: string
) {
  return {
    actorUid: actor.uid,
    actorEmail: clamp(actor.email, 254, OWNER_EMAIL),
    action,
    targetUid,
    targetEmail: clamp(targetLabel, 254, targetUid),
    summary: clamp(summary, MAX_SUMMARY_LEN, action),
    createdAt: serverTimestamp(),
  };
}

// ---------------------------------------------------------
// Expenses (Phase 3 Analytics)
// ---------------------------------------------------------
export interface ExpenseInput {
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  notes: string;
  branchId?: string;
  branchName?: string;
}

function resolveOptionalBranch(branchId?: string, branchName?: string): {
  branchId: string;
  branchName: string;
} {
  const raw = (branchId ?? '').trim();
  const validId = raw && raw !== 'all' && VALID_ID_REGEX.test(raw) ? raw.slice(0, 128) : '';
  const def = DEFAULT_BRANCHES.find((b) => b.id === validId);
  return {
    branchId: validId,
    branchName: clamp(branchName, 120, def?.name ?? ''),
  };
}

export async function addExpense(
  actor: User,
  actorName: string,
  input: ExpenseInput
): Promise<ExpenseRecord> {
  const title = clamp(input.title, 120);
  const amount = toMoney(input.amount);
  const expenseDate = clamp(input.expenseDate, 20, new Date().toISOString().slice(0, 10));
  if (!title) throw new Error('Expense title is required.');
  if (amount <= 0) throw new Error('Expense amount must be greater than zero.');

  const ref = doc(collection(db, 'expenses'));
  const logRef = doc(collection(db, 'auditLogs'));
  const branch = resolveOptionalBranch(input.branchId, input.branchName);
  const payload = {
    id: ref.id,
    title,
    category: input.category,
    amount,
    expenseDate,
    notes: clamp(input.notes, 300),
    ...(branch.branchId ? { branchId: branch.branchId, branchName: branch.branchName } : {}),
    createdBy: actor.uid,
    createdByName: clamp(actorName, 100, 'Staff'),
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(ref, payload);
  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'EXPENSE_ADDED',
      ref.id,
      input.category,
      `Recorded expense "${title}" (${input.category}) of ₹${amount} on ${expenseDate}.`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `expenses/${ref.id}`);
  }

  return { ...payload, createdAt: null };
}

// ---------------------------------------------------------
// Advertisements (Owner / Admin Controlled)
// ---------------------------------------------------------
export interface AdvertisementInput {
  title: string;
  description: string;
  placement: AdPlacement;
  imageData: string;
  imageUrl: string;
  startDate: string;
  endDate: string;
  enabled: boolean;
  ctaLabel: string;
}

export async function saveAdvertisement(
  actor: User,
  input: AdvertisementInput,
  existing?: AdvertisementRecord
): Promise<void> {
  const title = clamp(input.title, 100);
  const description = clamp(input.description, 400);
  if (!title || !description) {
    throw new Error('Advertisement offer title and description are required.');
  }

  const ref = existing
    ? doc(db, 'advertisements', existing.id)
    : doc(collection(db, 'advertisements'));
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  const imageData = (input.imageData ?? '').slice(0, MAX_IMAGE_DATA_LEN);
  const imageUrl = clamp(input.imageUrl, 500);
  const startDate = clamp(input.startDate, 20);
  const endDate = clamp(input.endDate, 20);
  const ctaLabel = clamp(input.ctaLabel, 60, 'Enquire on WhatsApp');

  if (existing) {
    batch.update(ref, {
      title,
      description,
      placement: input.placement,
      imageData,
      imageUrl,
      startDate,
      endDate,
      enabled: Boolean(input.enabled),
      ctaLabel,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(ref, {
      id: ref.id,
      title,
      description,
      placement: input.placement,
      imageData,
      imageUrl,
      startDate,
      endDate,
      enabled: Boolean(input.enabled),
      ctaLabel,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'AD_SAVED',
      ref.id,
      input.placement,
      `${existing ? 'Updated' : 'Published'} ad "${title}" (${input.enabled ? 'Enabled' : 'Disabled'}).`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `advertisements/${ref.id}`);
  }
}

export async function toggleAdvertisementStatus(
  actor: User,
  ad: AdvertisementRecord,
  enabled: boolean
): Promise<void> {
  const ref = doc(db, 'advertisements', ad.id);
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.update(ref, {
    enabled,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'AD_SAVED',
      ad.id,
      ad.placement,
      `${enabled ? 'Enabled' : 'Disabled'} promotion "${ad.title}".`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `advertisements/${ad.id}`);
  }
}

// ---------------------------------------------------------
// Customer Website Enquiries (Public Write -> Staff Read)
// ---------------------------------------------------------
export interface RepairEnquiryInput {
  customerName: string;
  customerPhone: string;
  phoneModel: string;
  serviceType: string;
  problemDescription: string;
  preferredDate: string;
  source: 'website_form' | 'whatsapp_booking';
  branchId?: string;
  branchName?: string;
}

export async function submitPublicRepairEnquiry(
  input: RepairEnquiryInput
): Promise<string> {
  const customerName = clamp(input.customerName, 100);
  const customerPhone = clamp(input.customerPhone, 20);
  const phoneModel = clamp(input.phoneModel, 80);
  const serviceType = clamp(input.serviceType, 80, 'General Repair');
  const problemDescription = clamp(input.problemDescription, 500);

  if (!customerName) throw new Error('Please enter your name.');
  if (customerPhone.replace(/\D/g, '').length < 7) {
    throw new Error('Please enter a valid mobile number.');
  }
  if (!phoneModel) throw new Error('Please enter your phone brand and model.');
  if (!problemDescription) throw new Error('Please describe the issue with your phone.');

  const ref = doc(collection(db, 'repairEnquiries'));
  const branch = resolveOptionalBranch(input.branchId, input.branchName);
  try {
    await setDoc(ref, {
      id: ref.id,
      customerName,
      customerPhone,
      phoneModel,
      serviceType,
      problemDescription,
      preferredDate: clamp(input.preferredDate, 20),
      source: input.source,
      status: 'New',
      ...(branch.branchId ? { branchId: branch.branchId, branchName: branch.branchName } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `repairEnquiries/${ref.id}`);
  }
}

export async function updateRepairEnquiryStatus(
  actor: User,
  enquiry: RepairEnquiryRecord,
  status: EnquiryStatus
): Promise<void> {
  const ref = doc(db, 'repairEnquiries', enquiry.id);
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.update(ref, {
    status,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'ENQUIRY_UPDATED',
      enquiry.id,
      enquiry.customerPhone,
      `Marked website enquiry from ${enquiry.customerName} (${enquiry.phoneModel}) as ${status}.`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `repairEnquiries/${enquiry.id}`);
  }
}

// ---------------------------------------------------------
// Owner-Only Backup & Restore (Firebase Client-Safe JSON)
// ---------------------------------------------------------
function serializeDocForExport(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (
      v &&
      typeof v === 'object' &&
      'toDate' in v &&
      typeof (v as { toDate?: () => Date }).toDate === 'function'
    ) {
      out[k] = (v as { toDate: () => Date }).toDate().toISOString();
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function saveBackupPolicy(
  actor: User,
  policy: Omit<BackupPolicyRecord, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'system', 'backupPolicy');
  try {
    await setDoc(ref, {
      scheduleFrequency: policy.scheduleFrequency,
      reminderDay: clamp(policy.reminderDay, 30),
      retentionNote: clamp(policy.retentionNote, 240),
      lastExportAt: clamp(policy.lastExportAt, 40),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system/backupPolicy');
  }
}

export async function createManualDatabaseBackup(
  actor: User,
  shopName: string = SHOP_NAME,
  notes = 'Manual Owner JSON backup export'
): Promise<BackupSnapshotPayload> {
  const collectionNames = [
    'branches',
    'customers',
    'repairJobs',
    'products',
    'modelGroups',
    'suppliers',
    'purchases',
    'stockMovements',
    'servicePrices',
    'invoices',
    'expenses',
    'advertisements',
    'repairEnquiries',
  ] as const;

  const results: Record<string, unknown[]> = {};
  const recordCounts: Record<string, number> = {};
  let totalRecords = 0;

  try {
    const snapshots = await Promise.all(
      collectionNames.map((name) => getDocs(query(collection(db, name), limit(1000))))
    );

    collectionNames.forEach((name, idx) => {
      const docs = snapshots[idx].docs.map((d) =>
        serializeDocForExport(d.data() as Record<string, unknown>)
      );
      results[name] = docs;
      recordCounts[name] = docs.length;
      totalRecords += docs.length;
    });

    const exportedAt = new Date().toISOString();
    const backupRef = doc(collection(db, 'backups'));
    const policyRef = doc(db, 'system', 'backupPolicy');
    const logRef = doc(collection(db, 'auditLogs'));
    const batch = writeBatch(db);

    batch.set(backupRef, {
      id: backupRef.id,
      backupType: 'manual_export',
      format: 'json',
      recordCounts,
      totalRecords,
      notes: clamp(notes, 240, 'Manual Owner JSON backup export'),
      createdByUid: actor.uid,
      createdByEmail: clamp(actor.email, 254, OWNER_EMAIL),
      createdAt: serverTimestamp(),
    });

    batch.set(
      policyRef,
      {
        scheduleFrequency: 'daily',
        reminderDay: 'End of Business Day',
        retentionNote: 'Keep weekly copies in Google Drive / offline USB.',
        lastExportAt: exportedAt,
        updatedBy: actor.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    batch.set(
      logRef,
      buildAuditDoc(
        actor,
        'BACKUP_CREATED',
        backupRef.id,
        clamp(actor.email, 254, OWNER_EMAIL),
        `Exported JSON backup covering ${totalRecords} records across ${collectionNames.length} collections.`
      )
    );

    await batch.commit();

    return {
      version: '3.1',
      shopName,
      exportedAt,
      exportedByEmail: clamp(actor.email, 254, OWNER_EMAIL),
      collections: results as BackupSnapshotPayload['collections'],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'backups');
  }
}

export async function restoreFromBackupSnapshot(
  actor: User,
  payload: BackupSnapshotPayload
): Promise<{ createdCount: number; updatedCount: number; skippedImmutable: number }> {
  if (!payload || typeof payload !== 'object' || !payload.collections) {
    throw new Error('Invalid backup file format. Missing collections object.');
  }

  let createdCount = 0;
  let updatedCount = 0;
  let skippedImmutable = 0;

  const commitInChunks = async (ops: ((batch: ReturnType<typeof writeBatch>) => void)[]) => {
    const chunkSize = 350;
    for (let i = 0; i < ops.length; i += chunkSize) {
      const chunk = ops.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((fn) => fn(batch));
      await batch.commit();
    }
  };

  try {
    // Load existing IDs for safe, rule-compliant restore without overwriting immutable ledgers
    const [
      existingBranchSnap,
      existingCustSnap,
      existingSupSnap,
      existingProdSnap,
      existingGroupSnap,
      existingServiceSnap,
      existingAdSnap,
      existingJobSnap,
      existingInvSnap,
      existingPurSnap,
      existingExpSnap,
      existingMovSnap,
      existingEnqSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'branches'), limit(50))),
      getDocs(query(collection(db, 'customers'), limit(1000))),
      getDocs(query(collection(db, 'suppliers'), limit(1000))),
      getDocs(query(collection(db, 'products'), limit(1000))),
      getDocs(query(collection(db, 'modelGroups'), limit(1000))),
      getDocs(query(collection(db, 'servicePrices'), limit(1000))),
      getDocs(query(collection(db, 'advertisements'), limit(1000))),
      getDocs(query(collection(db, 'repairJobs'), limit(1000))),
      getDocs(query(collection(db, 'invoices'), limit(1000))),
      getDocs(query(collection(db, 'purchases'), limit(1000))),
      getDocs(query(collection(db, 'expenses'), limit(1000))),
      getDocs(query(collection(db, 'stockMovements'), limit(1000))),
      getDocs(query(collection(db, 'repairEnquiries'), limit(1000))),
    ]);

    const existingIds = {
      branches: new Set(existingBranchSnap.docs.map((d) => d.id)),
      customers: new Set(existingCustSnap.docs.map((d) => d.id)),
      suppliers: new Set(existingSupSnap.docs.map((d) => d.id)),
      products: new Set(existingProdSnap.docs.map((d) => d.id)),
      modelGroups: new Set(existingGroupSnap.docs.map((d) => d.id)),
      servicePrices: new Set(existingServiceSnap.docs.map((d) => d.id)),
      advertisements: new Set(existingAdSnap.docs.map((d) => d.id)),
      repairJobs: new Set(existingJobSnap.docs.map((d) => d.id)),
      invoices: new Set(existingInvSnap.docs.map((d) => d.id)),
      purchases: new Set(existingPurSnap.docs.map((d) => d.id)),
      expenses: new Set(existingExpSnap.docs.map((d) => d.id)),
      stockMovements: new Set(existingMovSnap.docs.map((d) => d.id)),
      repairEnquiries: new Set(existingEnqSnap.docs.map((d) => d.id)),
    };

    // Pass 1: Root entities (branches, customers, suppliers, products, modelGroups, servicePrices, advertisements, expenses, repairEnquiries)
    const pass1Ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];

    for (const raw of (payload.collections.branches ?? []) as BranchRecord[]) {
      if (!raw?.id || !VALID_ID_REGEX.test(raw.id) || !raw?.name) continue;
      const mapsUrl = clamp(raw.googleMapsUrl, 500);
      if (!/^https:\/\//i.test(mapsUrl)) continue;
      const callNum = clamp(raw.callNumber, 20, SHOP_CALL_NUMBER);
      const waNum = clamp(raw.whatsappNumber, 20, SHOP_WHATSAPP_NUMBER);
      if (existingIds.branches.has(raw.id)) {
        pass1Ops.push((b) =>
          b.update(doc(db, 'branches', raw.id), {
            code: clamp(raw.code, 20, raw.id.toUpperCase()),
            name: clamp(raw.name, 120),
            address: clamp(raw.address, 300, 'Tamil Nadu, India'),
            googleMapsUrl: mapsUrl,
            callNumber: callNum,
            whatsappNumber: waNum,
            sortOrder: Math.min(100, toInt(raw.sortOrder)),
            isActive: raw.isActive !== false,
            updatedBy: actor.uid,
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass1Ops.push((b) =>
          b.set(doc(db, 'branches', raw.id), {
            id: raw.id,
            code: clamp(raw.code, 20, raw.id.toUpperCase()),
            name: clamp(raw.name, 120),
            address: clamp(raw.address, 300, 'Tamil Nadu, India'),
            googleMapsUrl: mapsUrl,
            callNumber: callNum,
            whatsappNumber: waNum,
            sortOrder: Math.min(100, toInt(raw.sortOrder)),
            isActive: raw.isActive !== false,
            updatedBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.customers ?? []) as CustomerRecord[]) {
      if (!raw?.id || !raw?.name) continue;
      if (existingIds.customers.has(raw.id)) {
        pass1Ops.push((b) =>
          b.update(doc(db, 'customers', raw.id), {
            name: clamp(raw.name, 100),
            phone: clamp(raw.phone, 20, '0000000'),
            whatsappNumber: clamp(raw.whatsappNumber || raw.phone, 20, '0000000'),
            address: clamp(raw.address, 240),
            notes: clamp(raw.notes, 300),
            pendingBalance: toMoney(raw.pendingBalance),
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass1Ops.push((b) =>
          b.set(doc(db, 'customers', raw.id), {
            id: raw.id,
            name: clamp(raw.name, 100),
            phone: clamp(raw.phone, 20, '0000000'),
            whatsappNumber: clamp(raw.whatsappNumber || raw.phone, 20, '0000000'),
            address: clamp(raw.address, 240),
            notes: clamp(raw.notes, 300),
            totalSpent: toMoney(raw.totalSpent),
            pendingBalance: toMoney(raw.pendingBalance),
            repairCount: toInt(raw.repairCount),
            billCount: toInt(raw.billCount),
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.suppliers ?? []) as SupplierRecord[]) {
      if (!raw?.id || !raw?.name) continue;
      if (existingIds.suppliers.has(raw.id)) {
        pass1Ops.push((b) =>
          b.update(doc(db, 'suppliers', raw.id), {
            name: clamp(raw.name, 120),
            phone: clamp(raw.phone, 20, '0000000'),
            whatsappNumber: clamp(raw.whatsappNumber || raw.phone, 20, '0000000'),
            address: clamp(raw.address, 240),
            notes: clamp(raw.notes, 300),
            totalPurchases: toMoney(raw.totalPurchases),
            pendingPayment: toMoney(raw.pendingPayment),
            purchaseCount: toInt(raw.purchaseCount),
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass1Ops.push((b) =>
          b.set(doc(db, 'suppliers', raw.id), {
            id: raw.id,
            name: clamp(raw.name, 120),
            phone: clamp(raw.phone, 20, '0000000'),
            whatsappNumber: clamp(raw.whatsappNumber || raw.phone, 20, '0000000'),
            address: clamp(raw.address, 240),
            notes: clamp(raw.notes, 300),
            totalPurchases: toMoney(raw.totalPurchases),
            pendingPayment: toMoney(raw.pendingPayment),
            purchaseCount: toInt(raw.purchaseCount),
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.products ?? []) as ProductRecord[]) {
      if (!raw?.id || !raw?.name) continue;
      const models = Array.isArray(raw.compatibleModels) ? raw.compatibleModels.slice(0, 30) : [];
      if (existingIds.products.has(raw.id)) {
        pass1Ops.push((b) =>
          b.update(doc(db, 'products', raw.id), {
            name: clamp(raw.name, 120),
            category: raw.category,
            brand: clamp(raw.brand, 60, 'Generic'),
            model: clamp(raw.model, 80, 'Standard'),
            compatibleModels: models,
            compatibleModelsSearch: clamp(
              raw.compatibleModelsSearch,
              800,
              `${raw.brand} ${raw.model}`.toLowerCase()
            ),
            imageData: (raw.imageData ?? '').slice(0, MAX_IMAGE_DATA_LEN),
            imageUrl: clamp(raw.imageUrl, 500),
            quantity: toInt(raw.quantity),
            minStockAlert: toInt(raw.minStockAlert),
            sellingPrice: toMoney(raw.sellingPrice),
            latestPurchaseRate: toMoney(raw.latestPurchaseRate),
            latestSupplierId: clamp(raw.latestSupplierId, 128),
            latestSupplierName: clamp(raw.latestSupplierName, 120),
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass1Ops.push((b) =>
          b.set(doc(db, 'products', raw.id), {
            id: raw.id,
            name: clamp(raw.name, 120),
            category: raw.category,
            brand: clamp(raw.brand, 60, 'Generic'),
            model: clamp(raw.model, 80, 'Standard'),
            compatibleModels: models,
            compatibleModelsSearch: clamp(
              raw.compatibleModelsSearch,
              800,
              `${raw.brand} ${raw.model}`.toLowerCase()
            ),
            imageData: (raw.imageData ?? '').slice(0, MAX_IMAGE_DATA_LEN),
            imageUrl: clamp(raw.imageUrl, 500),
            quantity: toInt(raw.quantity),
            minStockAlert: toInt(raw.minStockAlert),
            sellingPrice: toMoney(raw.sellingPrice),
            latestPurchaseRate: toMoney(raw.latestPurchaseRate),
            latestSupplierId: clamp(raw.latestSupplierId, 128),
            latestSupplierName: clamp(raw.latestSupplierName, 120),
            branchId: clamp(raw.branchId, 128, DEFAULT_BRANCH_ID),
            branchName: clamp(raw.branchName, 120, DEFAULT_BRANCHES[0].name),
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.modelGroups ?? []) as ModelGroupRecord[]) {
      if (!raw?.id || !raw?.groupName || !Array.isArray(raw.models) || raw.models.length === 0)
        continue;
      if (existingIds.modelGroups.has(raw.id)) {
        pass1Ops.push((b) =>
          b.update(doc(db, 'modelGroups', raw.id), {
            groupName: clamp(raw.groupName, 100),
            brand: clamp(raw.brand, 60),
            models: raw.models.slice(0, 30),
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass1Ops.push((b) =>
          b.set(doc(db, 'modelGroups', raw.id), {
            id: raw.id,
            groupName: clamp(raw.groupName, 100),
            brand: clamp(raw.brand, 60),
            models: raw.models.slice(0, 30),
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.servicePrices ?? []) as ServicePriceRecord[]) {
      if (!raw?.id || !raw?.brand || !raw?.model) continue;
      if (existingIds.servicePrices.has(raw.id)) {
        pass1Ops.push((b) =>
          b.update(doc(db, 'servicePrices', raw.id), {
            brand: clamp(raw.brand, 60),
            model: clamp(raw.model, 80),
            displayGrade: clamp(raw.displayGrade, 80, 'Original'),
            displayPrice: toMoney(raw.displayPrice),
            batteryPrice: toMoney(raw.batteryPrice),
            chargingPortPrice: toMoney(raw.chargingPortPrice),
            speakerPrice: toMoney(raw.speakerPrice),
            motherboardPrice: toMoney(raw.motherboardPrice),
            warrantyPeriod: clamp(raw.warrantyPeriod, 60, '3 Months'),
            labourCharge: toMoney(raw.labourCharge),
            notes: clamp(raw.notes, 240),
            updatedBy: actor.uid,
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass1Ops.push((b) =>
          b.set(doc(db, 'servicePrices', raw.id), {
            id: raw.id,
            brand: clamp(raw.brand, 60),
            model: clamp(raw.model, 80),
            displayGrade: clamp(raw.displayGrade, 80, 'Original'),
            displayPrice: toMoney(raw.displayPrice),
            batteryPrice: toMoney(raw.batteryPrice),
            chargingPortPrice: toMoney(raw.chargingPortPrice),
            speakerPrice: toMoney(raw.speakerPrice),
            motherboardPrice: toMoney(raw.motherboardPrice),
            warrantyPeriod: clamp(raw.warrantyPeriod, 60, '3 Months'),
            labourCharge: toMoney(raw.labourCharge),
            notes: clamp(raw.notes, 240),
            updatedBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.advertisements ?? []) as AdvertisementRecord[]) {
      if (!raw?.id || !raw?.title) continue;
      if (existingIds.advertisements.has(raw.id)) {
        pass1Ops.push((b) =>
          b.update(doc(db, 'advertisements', raw.id), {
            title: clamp(raw.title, 100),
            description: clamp(raw.description, 400, raw.title),
            placement: raw.placement,
            imageData: (raw.imageData ?? '').slice(0, MAX_IMAGE_DATA_LEN),
            imageUrl: clamp(raw.imageUrl, 500),
            startDate: clamp(raw.startDate, 20),
            endDate: clamp(raw.endDate, 20),
            enabled: Boolean(raw.enabled),
            ctaLabel: clamp(raw.ctaLabel, 60, 'Book Now'),
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass1Ops.push((b) =>
          b.set(doc(db, 'advertisements', raw.id), {
            id: raw.id,
            title: clamp(raw.title, 100),
            description: clamp(raw.description, 400, raw.title),
            placement: raw.placement,
            imageData: (raw.imageData ?? '').slice(0, MAX_IMAGE_DATA_LEN),
            imageUrl: clamp(raw.imageUrl, 500),
            startDate: clamp(raw.startDate, 20),
            endDate: clamp(raw.endDate, 20),
            enabled: Boolean(raw.enabled),
            ctaLabel: clamp(raw.ctaLabel, 60, 'Book Now'),
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.expenses ?? []) as ExpenseRecord[]) {
      if (!raw?.id || !raw?.title) continue;
      if (existingIds.expenses.has(raw.id)) {
        skippedImmutable += 1;
        continue;
      }
      pass1Ops.push((b) =>
        b.set(doc(db, 'expenses', raw.id), {
          id: raw.id,
          title: clamp(raw.title, 120),
          category: raw.category,
          amount: toMoney(raw.amount),
          expenseDate: clamp(raw.expenseDate, 20, new Date().toISOString().slice(0, 10)),
          notes: clamp(raw.notes, 300),
          createdBy: actor.uid,
          createdByName: clamp(raw.createdByName, 100, 'Owner'),
          createdAt: serverTimestamp(),
        })
      );
      createdCount += 1;
    }

    for (const raw of (payload.collections.repairEnquiries ?? []) as RepairEnquiryRecord[]) {
      if (!raw?.id || !raw?.customerName) continue;
      if (existingIds.repairEnquiries.has(raw.id)) {
        skippedImmutable += 1;
        continue;
      }
      pass1Ops.push((b) =>
        b.set(doc(db, 'repairEnquiries', raw.id), {
          id: raw.id,
          customerName: clamp(raw.customerName, 100),
          customerPhone: clamp(raw.customerPhone, 20, '0000000'),
          phoneModel: clamp(raw.phoneModel, 80, 'Phone'),
          serviceType: clamp(raw.serviceType, 80, 'Repair'),
          problemDescription: clamp(raw.problemDescription, 500, 'Repair enquiry'),
          preferredDate: clamp(raw.preferredDate, 20),
          source: raw.source || 'website_form',
          status: 'New',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      createdCount += 1;
    }

    await commitInChunks(pass1Ops);

    // Pass 2: Dependent records (repairJobs, purchases, invoices, stockMovements) + restore audit log
    const pass2Ops: ((batch: ReturnType<typeof writeBatch>) => void)[] = [];

    for (const raw of (payload.collections.repairJobs ?? []) as RepairJobRecord[]) {
      if (!raw?.id || !raw?.jobCardNumber) continue;
      if (existingIds.repairJobs.has(raw.id)) {
        pass2Ops.push((b) =>
          b.update(doc(db, 'repairJobs', raw.id), {
            customerName: clamp(raw.customerName, 100),
            customerPhone: clamp(raw.customerPhone, 20, '0000000'),
            phoneBrand: clamp(raw.phoneBrand, 60, 'Mobile'),
            phoneModel: clamp(raw.phoneModel, 80, 'Device'),
            imei: clamp(raw.imei, 30),
            complaint: clamp(raw.complaint, 400, 'Repair'),
            phoneCondition: clamp(raw.phoneCondition, 240, 'Standard'),
            repairDescription: clamp(raw.repairDescription, 400),
            assignedTechnician: clamp(raw.assignedTechnician, 100, 'Technician'),
            expectedDeliveryDate: clamp(raw.expectedDeliveryDate, 20),
            estimatedCost: toMoney(raw.estimatedCost),
            status: raw.status,
            updatedAt: serverTimestamp(),
          })
        );
        updatedCount += 1;
      } else {
        pass2Ops.push((b) =>
          b.set(doc(db, 'repairJobs', raw.id), {
            id: raw.id,
            jobCardNumber: clamp(raw.jobCardNumber, 40),
            customerId: raw.customerId,
            customerName: clamp(raw.customerName, 100),
            customerPhone: clamp(raw.customerPhone, 20, '0000000'),
            phoneBrand: clamp(raw.phoneBrand, 60, 'Mobile'),
            phoneModel: clamp(raw.phoneModel, 80, 'Device'),
            imei: clamp(raw.imei, 30),
            complaint: clamp(raw.complaint, 400, 'Repair'),
            phoneCondition: clamp(raw.phoneCondition, 240, 'Standard'),
            repairDescription: clamp(raw.repairDescription, 400),
            assignedTechnician: clamp(raw.assignedTechnician, 100, 'Technician'),
            expectedDeliveryDate: clamp(raw.expectedDeliveryDate, 20),
            estimatedCost: toMoney(raw.estimatedCost),
            status: raw.status,
            branchId: clamp(raw.branchId, 128, DEFAULT_BRANCH_ID),
            branchName: clamp(raw.branchName, 120, DEFAULT_BRANCHES[0].name),
            createdBy: actor.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        createdCount += 1;
      }
    }

    for (const raw of (payload.collections.purchases ?? []) as PurchaseRecord[]) {
      if (!raw?.id || !raw?.supplierId) continue;
      if (existingIds.purchases.has(raw.id)) {
        skippedImmutable += 1;
        continue;
      }
      pass2Ops.push((b) =>
        b.set(doc(db, 'purchases', raw.id), {
          id: raw.id,
          invoiceNumber: clamp(raw.invoiceNumber, 60, 'PUR-RESTORED'),
          supplierId: raw.supplierId,
          supplierName: clamp(raw.supplierName, 120, 'Supplier'),
          items: Array.isArray(raw.items) ? raw.items.slice(0, 30) : [],
          productIds: Array.isArray(raw.productIds) ? raw.productIds.slice(0, 30) : [],
          purchaseDate: clamp(raw.purchaseDate, 20, new Date().toISOString().slice(0, 10)),
          totalAmount: toMoney(raw.totalAmount),
          paidAmount: toMoney(raw.paidAmount),
          paymentStatus: raw.paymentStatus,
          notes: clamp(raw.notes, 300),
          branchId: clamp(raw.branchId, 128, DEFAULT_BRANCH_ID),
          branchName: clamp(raw.branchName, 120, DEFAULT_BRANCHES[0].name),
          createdBy: actor.uid,
          createdAt: serverTimestamp(),
        })
      );
      createdCount += 1;
    }

    for (const raw of (payload.collections.invoices ?? []) as InvoiceRecord[]) {
      if (!raw?.id || !raw?.customerId) continue;
      if (existingIds.invoices.has(raw.id)) {
        skippedImmutable += 1;
        continue;
      }
      pass2Ops.push((b) =>
        b.set(doc(db, 'invoices', raw.id), {
          id: raw.id,
          invoiceNumber: clamp(raw.invoiceNumber, 40),
          customerId: raw.customerId,
          customerName: clamp(raw.customerName, 100),
          customerPhone: clamp(raw.customerPhone, 20, '0000000'),
          customerWhatsapp: clamp(raw.customerWhatsapp || raw.customerPhone, 20, '0000000'),
          items: Array.isArray(raw.items) ? raw.items.slice(0, 40) : [],
          subtotal: toMoney(raw.subtotal),
          discount: toMoney(raw.discount),
          finalAmount: toMoney(raw.finalAmount),
          paymentMethod: raw.paymentMethod,
          paymentStatus: raw.paymentStatus,
          notes: clamp(raw.notes, 300),
          branchId: clamp(raw.branchId, 128, DEFAULT_BRANCH_ID),
          branchName: clamp(raw.branchName, 120, DEFAULT_BRANCHES[0].name),
          createdByUid: actor.uid,
          createdByName: clamp(raw.createdByName, 100, 'Owner'),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      createdCount += 1;
    }

    for (const raw of (payload.collections.stockMovements ?? []) as StockMovementRecord[]) {
      if (!raw?.id || !raw?.productId) continue;
      if (existingIds.stockMovements.has(raw.id)) {
        skippedImmutable += 1;
        continue;
      }
      pass2Ops.push((b) =>
        b.set(doc(db, 'stockMovements', raw.id), {
          id: raw.id,
          productId: raw.productId,
          productName: clamp(raw.productName, 120, 'Part'),
          type: raw.type,
          quantityChange: Math.trunc(Number(raw.quantityChange || 0)),
          previousQty: toInt(raw.previousQty),
          newQty: toInt(raw.newQty),
          reason: clamp(raw.reason, 200, 'Restored movement'),
          referenceId: clamp(raw.referenceId, 128),
          branchId: clamp(raw.branchId, 128, DEFAULT_BRANCH_ID),
          branchName: clamp(raw.branchName, 120, DEFAULT_BRANCHES[0].name),
          performedByUid: actor.uid,
          performedByName: clamp(raw.performedByName, 100, 'Owner'),
          createdAt: serverTimestamp(),
        })
      );
      createdCount += 1;
    }

    const logRef = doc(collection(db, 'auditLogs'));
    pass2Ops.push((b) =>
      b.set(
        logRef,
        buildAuditDoc(
          actor,
          'RESTORE_EXECUTED',
          actor.uid,
          clamp(actor.email, 254, OWNER_EMAIL),
          `Restored JSON backup: ${createdCount} created, ${updatedCount} updated, ${skippedImmutable} existing immutable preserved.`
        )
      )
    );

    await commitInChunks(pass2Ops);

    return { createdCount, updatedCount, skippedImmutable };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'restore');
  }
}

export async function clearAllShopDataPlaceholderNotice(): Promise<void> {
  return Promise.resolve();
}

export async function markCustomerEnquiryContacted(
  actor: User,
  enquiry: RepairEnquiryRecord
): Promise<void> {
  await updateDoc(doc(db, 'repairEnquiries', enquiry.id), {
    status: 'Contacted',
    updatedAt: serverTimestamp(),
  });
  await setDoc(
    doc(collection(db, 'auditLogs')),
    buildAuditDoc(
      actor,
      'ENQUIRY_UPDATED',
      enquiry.id,
      enquiry.customerPhone,
      `Contacted website enquiry from ${enquiry.customerName}.`
    )
  );
}

// ---------------------------------------------------------
// Centralized Shop Contact Settings (Owner-Only Write)
// ---------------------------------------------------------
export interface ShopSettingsInput {
  shopName: string;
  callNumber: string;
  whatsappNumber: string;
}

export async function saveShopSettings(
  actor: User,
  input: ShopSettingsInput,
  existsInFirestore: boolean
): Promise<ShopSettingsRecord> {
  const shopName = clamp(input.shopName, 100, SHOP_NAME);
  const callNumber = clamp(input.callNumber, 20, SHOP_CALL_NUMBER);
  const whatsappNumber = clamp(input.whatsappNumber, 20, SHOP_WHATSAPP_NUMBER);

  const phonePattern = /^[0-9+\-\s()]+$/;
  if (callNumber.replace(/\D/g, '').length < 7 || !phonePattern.test(callNumber)) {
    throw new Error('Enter a valid Call number (at least 7 digits).');
  }
  if (
    whatsappNumber.replace(/\D/g, '').length < 7 ||
    !phonePattern.test(whatsappNumber)
  ) {
    throw new Error('Enter a valid WhatsApp number (at least 7 digits).');
  }

  const ref = doc(db, 'shopSettings', 'default');
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  const payload = {
    id: 'default',
    shopName,
    callNumber,
    whatsappNumber,
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  };

  if (existsInFirestore) {
    batch.update(ref, {
      shopName,
      callNumber,
      whatsappNumber,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(ref, payload);
  }

  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'SHOP_SETTINGS_UPDATED',
      'default',
      clamp(actor.email, 254, OWNER_EMAIL),
      `Updated shop contact settings: Call ${callNumber}, WhatsApp ${whatsappNumber}.`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'shopSettings/default');
  }

  return { ...payload, updatedAt: null };
}

// ---------------------------------------------------------
// Multi-Branch Management (Owner / Approved Admins)
// ---------------------------------------------------------
export interface BranchInput {
  code: string;
  name: string;
  address: string;
  googleMapsUrl: string;
  callNumber: string;
  whatsappNumber: string;
  sortOrder: number;
  isActive: boolean;
}

export async function saveBranch(
  actor: User,
  branchId: string,
  input: BranchInput,
  existsInFirestore: boolean
): Promise<BranchRecord> {
  const cleanId = clamp(branchId, 128).toLowerCase();
  if (!cleanId || !VALID_ID_REGEX.test(cleanId)) {
    throw new Error('Branch ID can only contain letters, numbers, hyphens, and underscores.');
  }

  const code = clamp(input.code, 20, cleanId.toUpperCase()).toUpperCase();
  const name = clamp(input.name, 120);
  const address = clamp(input.address, 300);
  const googleMapsUrl = clamp(input.googleMapsUrl, 500);
  const callNumber = clamp(input.callNumber, 20, SHOP_CALL_NUMBER);
  const whatsappNumber = clamp(input.whatsappNumber, 20, SHOP_WHATSAPP_NUMBER);

  if (code.length < 2) throw new Error('Branch code must be at least 2 characters.');
  if (!name) throw new Error('Branch shop name is required.');
  if (!address) throw new Error('Branch full address is required.');
  if (!/^https:\/\/.+/i.test(googleMapsUrl)) {
    throw new Error('Google Maps link must start with https://');
  }

  const phonePattern = /^[0-9+\-\s()]+$/;
  if (callNumber.replace(/\D/g, '').length < 7 || !phonePattern.test(callNumber)) {
    throw new Error('Enter a valid Call number (at least 7 digits).');
  }
  if (
    whatsappNumber.replace(/\D/g, '').length < 7 ||
    !phonePattern.test(whatsappNumber)
  ) {
    throw new Error('Enter a valid WhatsApp number (at least 7 digits).');
  }

  const sortOrder = Math.min(100, toInt(input.sortOrder));
  const isActive = Boolean(input.isActive);

  const ref = doc(db, 'branches', cleanId);
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  if (existsInFirestore) {
    batch.update(ref, {
      code,
      name,
      address,
      googleMapsUrl,
      callNumber,
      whatsappNumber,
      sortOrder,
      isActive,
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(ref, {
      id: cleanId,
      code,
      name,
      address,
      googleMapsUrl,
      callNumber,
      whatsappNumber,
      sortOrder,
      isActive,
      updatedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'BRANCH_SAVED',
      cleanId,
      name,
      `${existsInFirestore ? 'Updated' : 'Created'} branch "${name}" (${code}).`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `branches/${cleanId}`);
  }

  return {
    id: cleanId,
    code,
    name,
    address,
    googleMapsUrl,
    callNumber,
    whatsappNumber,
    sortOrder,
    isActive,
    updatedBy: actor.uid,
    createdAt: null,
    updatedAt: null,
  };
}

export async function ensureDefaultBranches(actor: User): Promise<number> {
  try {
    const snaps = await Promise.all(
      DEFAULT_BRANCHES.map((b) => getDoc(doc(db, 'branches', b.id)))
    );
    const missing = DEFAULT_BRANCHES.filter((_, idx) => !snaps[idx].exists());
    if (missing.length === 0) return 0;

    const batch = writeBatch(db);
    missing.forEach((b) => {
      batch.set(doc(db, 'branches', b.id), {
        id: b.id,
        code: b.code,
        name: b.name,
        address: b.address,
        googleMapsUrl: b.googleMapsUrl,
        callNumber: b.callNumber,
        whatsappNumber: b.whatsappNumber,
        sortOrder: b.sortOrder,
        isActive: b.isActive,
        updatedBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const logRef = doc(collection(db, 'auditLogs'));
    batch.set(
      logRef,
      buildAuditDoc(
        actor,
        'BRANCH_SAVED',
        'payur',
        clamp(actor.email, 254, OWNER_EMAIL),
        `Synced ${missing.length} default branch location(s) (${missing.map((m) => m.code).join(', ')}) to Firebase.`
      )
    );

    await batch.commit();
    return missing.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'branches');
  }
}
