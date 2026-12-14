import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type AuditAction,
  type CustomerRecord,
  DEFAULT_BRANCH_ID,
  DEFAULT_BRANCHES,
  type InvoiceLineItem,
  type InvoicePaymentStatus,
  type InvoiceRecord,
  MAX_IMAGE_DATA_LEN,
  MAX_SUMMARY_LEN,
  type ModelGroupRecord,
  OWNER_EMAIL,
  type PaymentMethod,
  type ProductCategory,
  type ProductRecord,
  type PurchaseLineItem,
  type PurchasePaymentStatus,
  type RepairJobRecord,
  type RepairStatus,
  type ServicePriceRecord,
  type SupplierRecord,
  VALID_ID_REGEX,
} from '../types/pos';

function clamp(val: string | null | undefined, maxLen: number, fallback = ''): string {
  const s = (val ?? '').trim();
  return (s.length > 0 ? s : fallback).slice(0, maxLen);
}

function toInt(val: number): number {
  const n = Math.trunc(Number(val));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function toMoney(val: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function resolveBranch(
  branchId?: string,
  branchName?: string
): { branchId: string; branchName: string } {
  const rawId = (branchId ?? '').trim();
  const resolvedId =
    rawId && rawId !== 'all' && VALID_ID_REGEX.test(rawId)
      ? rawId.slice(0, 128)
      : DEFAULT_BRANCH_ID;
  const matchedDefault = DEFAULT_BRANCHES.find((b) => b.id === resolvedId);
  const resolvedName = clamp(
    branchName,
    120,
    matchedDefault?.name ?? DEFAULT_BRANCHES[0].name
  );
  return { branchId: resolvedId, branchName: resolvedName };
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

export async function compressProductImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file selected.'));
      img.onload = () => {
        const maxDim = 280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable for image compression.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.75;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_IMAGE_DATA_LEN && quality > 0.25) {
          quality -= 0.15;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > MAX_IMAGE_DATA_LEN) {
          reject(new Error('Image is still too large after compression. Please pick a smaller image.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------
// Customers
// ---------------------------------------------------------
export interface CustomerInput {
  name: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  notes: string;
}

export async function createCustomer(actor: User, input: CustomerInput): Promise<CustomerRecord> {
  const name = clamp(input.name, 100);
  const phone = clamp(input.phone, 20);
  const whatsappNumber = clamp(input.whatsappNumber || input.phone, 20);
  if (!name) throw new Error('Customer name is required.');
  if (phone.length < 7) throw new Error('Valid customer mobile number is required.');

  const ref = doc(collection(db, 'customers'));
  const logRef = doc(collection(db, 'auditLogs'));
  const payload = {
    id: ref.id,
    name,
    phone,
    whatsappNumber: whatsappNumber.length >= 7 ? whatsappNumber : phone,
    address: clamp(input.address, 240),
    notes: clamp(input.notes, 300),
    totalSpent: 0,
    pendingBalance: 0,
    repairCount: 0,
    billCount: 0,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(ref, payload);
  batch.set(
    logRef,
    buildAuditDoc(actor, 'CUSTOMER_CREATED', ref.id, phone, `Added customer ${name} (${phone}).`)
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `customers/${ref.id}`);
  }

  return {
    ...payload,
    createdAt: null,
    updatedAt: null,
  };
}

export async function updateCustomer(
  actor: User,
  customerId: string,
  input: CustomerInput
): Promise<void> {
  const name = clamp(input.name, 100);
  const phone = clamp(input.phone, 20);
  const whatsappNumber = clamp(input.whatsappNumber || input.phone, 20);
  if (!name) throw new Error('Customer name is required.');
  if (phone.length < 7) throw new Error('Valid customer mobile number is required.');

  const ref = doc(db, 'customers', customerId);
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.update(ref, {
    name,
    phone,
    whatsappNumber: whatsappNumber.length >= 7 ? whatsappNumber : phone,
    address: clamp(input.address, 240),
    notes: clamp(input.notes, 300),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    logRef,
    buildAuditDoc(actor, 'CUSTOMER_UPDATED', customerId, phone, `Updated customer ${name} (${phone}).`)
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
  }
}

// ---------------------------------------------------------
// Repair Job Cards
// ---------------------------------------------------------
export interface RepairJobInput {
  customerId: string;
  customerName: string;
  customerPhone: string;
  phoneBrand: string;
  phoneModel: string;
  imei: string;
  complaint: string;
  phoneCondition: string;
  repairDescription: string;
  assignedTechnician: string;
  expectedDeliveryDate: string;
  estimatedCost: number;
  status: RepairStatus;
  branchId?: string;
  branchName?: string;
}

export async function createRepairJob(
  actor: User,
  input: RepairJobInput,
  submissionKey: string
): Promise<string> {
  const phoneBrand = clamp(input.phoneBrand, 60);
  const phoneModel = clamp(input.phoneModel, 80);
  const complaint = clamp(input.complaint, 400);
  const phoneCondition = clamp(input.phoneCondition, 240, 'Standard wear');
  const assignedTechnician = clamp(input.assignedTechnician, 100, 'Shop Technician');

  if (!input.customerId) throw new Error('Please select or create a customer.');
  if (!phoneBrand || !phoneModel) throw new Error('Phone brand and model are required.');
  if (!complaint) throw new Error('Customer complaint is required.');

  const jobRef = doc(db, 'repairJobs', submissionKey);
  const counterRef = doc(db, 'counters', 'repairJobs');
  const customerRef = doc(db, 'customers', input.customerId);
  const logRef = doc(collection(db, 'auditLogs'));

  try {
    const jobCardNumber = await runTransaction(db, async (tx) => {
      const existingJobSnap = await tx.get(jobRef);
      if (existingJobSnap.exists()) {
        return (existingJobSnap.data() as RepairJobRecord).jobCardNumber;
      }

      const counterSnap = await tx.get(counterRef);
      const customerSnap = await tx.get(customerRef);
      if (!customerSnap.exists()) {
        throw new Error('Selected customer record does not exist.');
      }

      const nextSeq = counterSnap.exists()
        ? Math.trunc(Number(counterSnap.data().seq || 0)) + 1
        : 1;
      const year = new Date().getFullYear();
      const generatedNumber = `VGP-JC-${year}-${String(nextSeq).padStart(4, '0')}`;

      if (counterSnap.exists()) {
        tx.update(counterRef, { seq: nextSeq, updatedAt: serverTimestamp() });
      } else {
        tx.set(counterRef, { seq: 1, updatedAt: serverTimestamp() });
      }

      const currentRepairs = toInt((customerSnap.data() as CustomerRecord).repairCount || 0);
      tx.update(customerRef, {
        repairCount: currentRepairs + 1,
        updatedAt: serverTimestamp(),
      });

      const branch = resolveBranch(input.branchId, input.branchName);

      tx.set(jobRef, {
        id: jobRef.id,
        jobCardNumber: generatedNumber,
        customerId: input.customerId,
        customerName: clamp(input.customerName, 100),
        customerPhone: clamp(input.customerPhone, 20),
        phoneBrand,
        phoneModel,
        imei: clamp(input.imei, 30),
        complaint,
        phoneCondition,
        repairDescription: clamp(input.repairDescription, 400),
        assignedTechnician,
        expectedDeliveryDate: clamp(input.expectedDeliveryDate, 20),
        estimatedCost: toMoney(input.estimatedCost),
        status: input.status,
        branchId: branch.branchId,
        branchName: branch.branchName,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(
        logRef,
        buildAuditDoc(
          actor,
          'JOB_CARD_CREATED',
          jobRef.id,
          input.customerPhone,
          `Created Job Card ${generatedNumber} (${branch.branchName}) for ${phoneBrand} ${phoneModel}.`
        )
      );

      return generatedNumber;
    });

    return jobCardNumber;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `repairJobs/${submissionKey}`);
  }
}

export async function updateRepairJob(
  actor: User,
  job: RepairJobRecord,
  updates: Partial<Omit<RepairJobInput, 'customerId' | 'customerName' | 'customerPhone'>>
): Promise<void> {
  const jobRef = doc(db, 'repairJobs', job.id);
  const logRef = doc(collection(db, 'auditLogs'));
  const nextStatus = updates.status ?? job.status;
  const batch = writeBatch(db);

  const nextBranch = resolveBranch(updates.branchId ?? job.branchId, updates.branchName ?? job.branchName);

  batch.update(jobRef, {
    customerName: job.customerName,
    customerPhone: job.customerPhone,
    phoneBrand: clamp(updates.phoneBrand ?? job.phoneBrand, 60),
    phoneModel: clamp(updates.phoneModel ?? job.phoneModel, 80),
    imei: clamp(updates.imei ?? job.imei, 30),
    complaint: clamp(updates.complaint ?? job.complaint, 400),
    phoneCondition: clamp(updates.phoneCondition ?? job.phoneCondition, 240),
    repairDescription: clamp(updates.repairDescription ?? job.repairDescription, 400),
    assignedTechnician: clamp(updates.assignedTechnician ?? job.assignedTechnician, 100),
    expectedDeliveryDate: clamp(updates.expectedDeliveryDate ?? job.expectedDeliveryDate, 20),
    estimatedCost: toMoney(updates.estimatedCost ?? job.estimatedCost),
    status: nextStatus,
    branchId: nextBranch.branchId,
    branchName: nextBranch.branchName,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'JOB_CARD_UPDATED',
      job.id,
      job.customerPhone,
      `Updated ${job.jobCardNumber} status to ${nextStatus}.`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `repairJobs/${job.id}`);
  }
}

// ---------------------------------------------------------
// Products, Stock & Compatible Model Groups
// ---------------------------------------------------------
export interface ProductInput {
  name: string;
  category: ProductCategory;
  brand: string;
  model: string;
  compatibleModels: string[];
  imageData: string;
  imageUrl: string;
  quantity: number;
  minStockAlert: number;
  sellingPrice: number;
  branchId?: string;
  branchName?: string;
}

function buildCompatibleSearchString(
  brand: string,
  model: string,
  compatibleModels: string[],
  name: string
): string {
  const tokens = [name, brand, model, ...compatibleModels]
    .map((t) => t.trim())
    .filter(Boolean);
  return tokens.join(' | ').toLowerCase().slice(0, 800);
}

export async function createProduct(
  actor: User,
  actorName: string,
  input: ProductInput,
  customDocId?: string
): Promise<ProductRecord> {
  const name = clamp(input.name, 120);
  const brand = clamp(input.brand, 60);
  const model = clamp(input.model, 80);
  if (!name || !brand || !model) {
    throw new Error('Product name, brand, and model are required.');
  }

  const compatibleModels = input.compatibleModels
    .map((m) => m.trim())
    .filter(Boolean)
    .slice(0, 30);
  const initialQty = toInt(input.quantity);
  const prodRef = customDocId
    ? doc(db, 'products', customDocId)
    : doc(collection(db, 'products'));
  const logRef = doc(collection(db, 'auditLogs'));
  const branch = resolveBranch(input.branchId, input.branchName);
  const payload = {
    id: prodRef.id,
    name,
    category: input.category,
    brand,
    model,
    compatibleModels,
    compatibleModelsSearch: buildCompatibleSearchString(brand, model, compatibleModels, name),
    imageData: (input.imageData ?? '').slice(0, MAX_IMAGE_DATA_LEN),
    imageUrl: clamp(input.imageUrl, 500),
    quantity: initialQty,
    minStockAlert: toInt(input.minStockAlert),
    sellingPrice: toMoney(input.sellingPrice),
    latestPurchaseRate: 0,
    latestSupplierId: '',
    latestSupplierName: '',
    branchId: branch.branchId,
    branchName: branch.branchName,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(prodRef, payload);

  if (initialQty > 0) {
    const movRef = doc(collection(db, 'stockMovements'));
    batch.set(movRef, {
      id: movRef.id,
      productId: prodRef.id,
      productName: name,
      type: 'IN',
      quantityChange: initialQty,
      previousQty: 0,
      newQty: initialQty,
      reason: 'Opening stock added on product creation',
      referenceId: prodRef.id,
      branchId: branch.branchId,
      branchName: branch.branchName,
      performedByUid: actor.uid,
      performedByName: clamp(actorName, 100, 'Admin'),
      createdAt: serverTimestamp(),
    });
  }

  batch.set(
    logRef,
    buildAuditDoc(actor, 'PRODUCT_CREATED', prodRef.id, name, `Added product ${name} (Qty: ${initialQty}).`)
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `products/${prodRef.id}`);
  }

  return { ...payload, createdAt: null, updatedAt: null };
}

export async function updateProduct(
  actor: User,
  product: ProductRecord,
  input: Omit<ProductInput, 'quantity'>
): Promise<void> {
  const name = clamp(input.name, 120);
  const brand = clamp(input.brand, 60);
  const model = clamp(input.model, 80);
  if (!name || !brand || !model) {
    throw new Error('Product name, brand, and model are required.');
  }

  const compatibleModels = input.compatibleModels
    .map((m) => m.trim())
    .filter(Boolean)
    .slice(0, 30);
  const prodRef = doc(db, 'products', product.id);
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  const nextBranch = resolveBranch(
    input.branchId ?? product.branchId,
    input.branchName ?? product.branchName
  );

  batch.update(prodRef, {
    name,
    category: input.category,
    brand,
    model,
    compatibleModels,
    compatibleModelsSearch: buildCompatibleSearchString(brand, model, compatibleModels, name),
    imageData: (input.imageData ?? '').slice(0, MAX_IMAGE_DATA_LEN),
    imageUrl: clamp(input.imageUrl, 500),
    minStockAlert: toInt(input.minStockAlert),
    sellingPrice: toMoney(input.sellingPrice),
    branchId: nextBranch.branchId,
    branchName: nextBranch.branchName,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    buildAuditDoc(actor, 'PRODUCT_UPDATED', product.id, name, `Updated product ${name}.`)
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
  }
}

export async function adjustProductStock(
  actor: User,
  actorName: string,
  productId: string,
  direction: 'IN' | 'OUT',
  amount: number,
  reason: string
): Promise<void> {
  const qtyDelta = toInt(amount);
  if (qtyDelta <= 0) throw new Error('Adjustment quantity must be greater than zero.');
  const cleanReason = clamp(reason, 200, direction === 'IN' ? 'Manual Stock-In' : 'Manual Stock-Out');

  const prodRef = doc(db, 'products', productId);
  const movRef = doc(collection(db, 'stockMovements'));
  const logRef = doc(collection(db, 'auditLogs'));

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(prodRef);
      if (!snap.exists()) throw new Error('Product not found.');
      const prod = snap.data() as ProductRecord;
      const prevQty = toInt(prod.quantity);
      const signedDelta = direction === 'IN' ? qtyDelta : -qtyDelta;
      const nextQty = prevQty + signedDelta;

      if (nextQty < 0) {
        throw new Error(`Insufficient stock for ${prod.name}. Available: ${prevQty}.`);
      }

      const prodBranch = resolveBranch(prod.branchId, prod.branchName);

      tx.update(prodRef, {
        quantity: nextQty,
        updatedAt: serverTimestamp(),
      });

      tx.set(movRef, {
        id: movRef.id,
        productId,
        productName: prod.name,
        type: direction,
        quantityChange: signedDelta,
        previousQty: prevQty,
        newQty: nextQty,
        reason: cleanReason,
        referenceId: '',
        branchId: prodBranch.branchId,
        branchName: prodBranch.branchName,
        performedByUid: actor.uid,
        performedByName: clamp(actorName, 100, 'Admin'),
        createdAt: serverTimestamp(),
      });

      tx.set(
        logRef,
        buildAuditDoc(
          actor,
          'STOCK_ADJUSTED',
          productId,
          prod.name,
          `Stock ${direction} (${signedDelta > 0 ? `+${signedDelta}` : signedDelta}) for ${prod.name}: ${prevQty} -> ${nextQty}.`
        )
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function saveModelGroup(
  actor: User,
  groupName: string,
  brand: string,
  models: string[],
  existingGroup?: ModelGroupRecord
): Promise<void> {
  const cleanName = clamp(groupName, 100);
  const cleanBrand = clamp(brand, 60);
  const cleanModels = models.map((m) => m.trim()).filter(Boolean).slice(0, 30);
  if (!cleanName || !cleanBrand || cleanModels.length === 0) {
    throw new Error('Group name, brand, and at least one compatible model are required.');
  }

  try {
    if (existingGroup) {
      await updateDoc(doc(db, 'modelGroups', existingGroup.id), {
        groupName: cleanName,
        brand: cleanBrand,
        models: cleanModels,
        updatedAt: serverTimestamp(),
      });
    } else {
      const ref = doc(collection(db, 'modelGroups'));
      const batch = writeBatch(db);
      batch.set(ref, {
        id: ref.id,
        groupName: cleanName,
        brand: cleanBrand,
        models: cleanModels,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'modelGroups');
  }
}

// ---------------------------------------------------------
// Suppliers & Purchases
// ---------------------------------------------------------
export interface SupplierInput {
  name: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  notes: string;
}

export async function createSupplier(actor: User, input: SupplierInput): Promise<void> {
  const name = clamp(input.name, 120);
  const phone = clamp(input.phone, 20);
  const whatsappNumber = clamp(input.whatsappNumber || input.phone, 20);
  if (!name || phone.length < 7) {
    throw new Error('Supplier name and valid phone number are required.');
  }

  const ref = doc(collection(db, 'suppliers'));
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.set(ref, {
    id: ref.id,
    name,
    phone,
    whatsappNumber: whatsappNumber.length >= 7 ? whatsappNumber : phone,
    address: clamp(input.address, 240),
    notes: clamp(input.notes, 300),
    totalPurchases: 0,
    pendingPayment: 0,
    purchaseCount: 0,
    createdBy: actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    buildAuditDoc(actor, 'SUPPLIER_CREATED', ref.id, phone, `Added supplier ${name}.`)
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `suppliers/${ref.id}`);
  }
}

export async function updateSupplier(
  actor: User,
  supplierId: string,
  input: SupplierInput
): Promise<void> {
  const name = clamp(input.name, 120);
  const phone = clamp(input.phone, 20);
  const whatsappNumber = clamp(input.whatsappNumber || input.phone, 20);
  if (!name || phone.length < 7) {
    throw new Error('Supplier name and valid phone number are required.');
  }

  const ref = doc(db, 'suppliers', supplierId);
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.update(ref, {
    name,
    phone,
    whatsappNumber: whatsappNumber.length >= 7 ? whatsappNumber : phone,
    address: clamp(input.address, 240),
    notes: clamp(input.notes, 300),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    logRef,
    buildAuditDoc(actor, 'SUPPLIER_UPDATED', supplierId, phone, `Updated supplier ${name}.`)
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `suppliers/${supplierId}`);
  }
}

export async function recordSupplierPayment(
  actor: User,
  supplier: SupplierRecord,
  paymentAmount: number
): Promise<void> {
  const paid = toMoney(paymentAmount);
  if (paid <= 0) throw new Error('Payment amount must be greater than zero.');
  const ref = doc(db, 'suppliers', supplier.id);
  const logRef = doc(collection(db, 'auditLogs'));

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Supplier not found.');
      const currentPending = toMoney((snap.data() as SupplierRecord).pendingPayment);
      const nextPending = Math.max(0, toMoney(currentPending - paid));

      tx.update(ref, {
        pendingPayment: nextPending,
        updatedAt: serverTimestamp(),
      });
      tx.set(
        logRef,
        buildAuditDoc(
          actor,
          'SUPPLIER_UPDATED',
          supplier.id,
          supplier.phone,
          `Recorded ₹${paid} supplier payment for ${supplier.name}. Pending: ₹${nextPending}.`
        )
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `suppliers/${supplier.id}`);
  }
}

export interface PurchaseInput {
  supplierId: string;
  invoiceNumber: string;
  purchaseDate: string;
  paidAmount: number;
  notes: string;
  branchId?: string;
  branchName?: string;
  items: {
    productId: string;
    quantity: number;
    purchaseRate: number;
  }[];
}

export async function recordPurchase(
  actor: User,
  actorName: string,
  input: PurchaseInput,
  submissionKey: string
): Promise<void> {
  if (!input.supplierId) throw new Error('Please select a supplier.');
  if (input.items.length === 0) throw new Error('Add at least one product to the purchase.');
  if (input.items.length > 30) throw new Error('Maximum 30 products allowed per purchase.');

  const branch = resolveBranch(input.branchId, input.branchName);

  const purchaseRef = doc(db, 'purchases', submissionKey);
  const supplierRef = doc(db, 'suppliers', input.supplierId);
  const logRef = doc(collection(db, 'auditLogs'));

  try {
    await runTransaction(db, async (tx) => {
      const existingPurchase = await tx.get(purchaseRef);
      if (existingPurchase.exists()) {
        return; // Idempotent guard against double submit
      }

      const supplierSnap = await tx.get(supplierRef);
      if (!supplierSnap.exists()) throw new Error('Selected supplier not found.');
      const supplier = supplierSnap.data() as SupplierRecord;

      // Read ALL products before any writes
      const productSnaps = await Promise.all(
        input.items.map((item) => tx.get(doc(db, 'products', item.productId)))
      );

      const lineItems: PurchaseLineItem[] = [];
      const productIds: string[] = [];
      let totalAmount = 0;

      // Aggregate quantities if same product appears multiple times
      const qtyAccum = new Map<string, number>();
      const latestRateByProd = new Map<string, number>();

      for (let i = 0; i < input.items.length; i += 1) {
        const rawItem = input.items[i];
        const snap = productSnaps[i];
        if (!snap.exists()) {
          throw new Error('One of the selected products does not exist.');
        }
        const prod = snap.data() as ProductRecord;
        if (prod.branchId && prod.branchId !== branch.branchId) {
          throw new Error(
            `"${prod.name}" belongs to ${prod.branchName || prod.branchId} and cannot be mixed into ${branch.branchName} purchase.`
          );
        }
        const qty = toInt(rawItem.quantity);
        const rate = toMoney(rawItem.purchaseRate);
        if (qty <= 0) throw new Error(`Quantity for ${prod.name} must be greater than zero.`);

        const lineTotal = toMoney(qty * rate);
        totalAmount = toMoney(totalAmount + lineTotal);

        lineItems.push({
          productId: prod.id,
          productName: prod.name,
          brand: prod.brand,
          model: prod.model,
          quantity: qty,
          purchaseRate: rate,
          lineTotal,
        });

        if (!productIds.includes(prod.id)) {
          productIds.push(prod.id);
        }
        qtyAccum.set(prod.id, (qtyAccum.get(prod.id) ?? 0) + qty);
        latestRateByProd.set(prod.id, rate);
      }

      const paidAmount = Math.min(totalAmount, toMoney(input.paidAmount));
      const unpaid = toMoney(Math.max(0, totalAmount - paidAmount));
      const paymentStatus: PurchasePaymentStatus =
        unpaid === 0 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Pending';

      const invNo = clamp(
        input.invoiceNumber,
        60,
        `PUR-${new Date().getFullYear()}-${submissionKey.slice(0, 6).toUpperCase()}`
      );

      // Update each unique product and create stock movement
      const handled = new Set<string>();
      for (let i = 0; i < input.items.length; i += 1) {
        const snap = productSnaps[i];
        const prod = snap.data() as ProductRecord;
        if (handled.has(prod.id)) continue;
        handled.add(prod.id);

        const addedQty = qtyAccum.get(prod.id) ?? 0;
        const prevQty = toInt(prod.quantity);
        const nextQty = prevQty + addedQty;
        const latestRate = latestRateByProd.get(prod.id) ?? prod.latestPurchaseRate;

        tx.update(doc(db, 'products', prod.id), {
          quantity: nextQty,
          latestPurchaseRate: latestRate,
          latestSupplierId: supplier.id,
          latestSupplierName: supplier.name,
          ...(prod.branchId ? {} : { branchId: branch.branchId, branchName: branch.branchName }),
          updatedAt: serverTimestamp(),
        });

        const movRef = doc(collection(db, 'stockMovements'));
        tx.set(movRef, {
          id: movRef.id,
          productId: prod.id,
          productName: prod.name,
          type: 'PURCHASE',
          quantityChange: addedQty,
          previousQty: prevQty,
          newQty: nextQty,
          reason: `Purchase ${invNo} from ${supplier.name} @ ₹${latestRate}`,
          referenceId: purchaseRef.id,
          branchId: branch.branchId,
          branchName: branch.branchName,
          performedByUid: actor.uid,
          performedByName: clamp(actorName, 100, 'Admin'),
          createdAt: serverTimestamp(),
        });
      }

      // Update supplier totals
      tx.update(supplierRef, {
        totalPurchases: toMoney((supplier.totalPurchases || 0) + totalAmount),
        pendingPayment: toMoney((supplier.pendingPayment || 0) + unpaid),
        purchaseCount: toInt(supplier.purchaseCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      // Write immutable purchase record
      tx.set(purchaseRef, {
        id: purchaseRef.id,
        invoiceNumber: invNo,
        supplierId: supplier.id,
        supplierName: supplier.name,
        items: lineItems,
        productIds,
        purchaseDate: clamp(input.purchaseDate, 20, new Date().toISOString().slice(0, 10)),
        totalAmount,
        paidAmount,
        paymentStatus,
        notes: clamp(input.notes, 300),
        branchId: branch.branchId,
        branchName: branch.branchName,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
      });

      tx.set(
        logRef,
        buildAuditDoc(
          actor,
          'PURCHASE_RECORDED',
          purchaseRef.id,
          supplier.name,
          `Recorded ${branch.branchName} purchase ${invNo} from ${supplier.name} (Total: ₹${totalAmount}).`
        )
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `purchases/${submissionKey}`);
  }
}

// ---------------------------------------------------------
// Private Service Price Management
// ---------------------------------------------------------
export interface ServicePriceInput {
  brand: string;
  model: string;
  displayGrade: string;
  displayPrice: number;
  batteryPrice: number;
  chargingPortPrice: number;
  speakerPrice: number;
  motherboardPrice: number;
  warrantyPeriod: string;
  labourCharge: number;
  notes: string;
}

export async function saveServicePrice(
  actor: User,
  input: ServicePriceInput,
  existing?: ServicePriceRecord
): Promise<void> {
  const brand = clamp(input.brand, 60);
  const model = clamp(input.model, 80);
  const displayGrade = clamp(input.displayGrade, 80, 'Original / OEM');
  const warrantyPeriod = clamp(input.warrantyPeriod, 60, '3 Months');
  if (!brand || !model) {
    throw new Error('Phone brand and model are required.');
  }

  const ref = existing
    ? doc(db, 'servicePrices', existing.id)
    : doc(collection(db, 'servicePrices'));
  const logRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  if (existing) {
    batch.update(ref, {
      brand,
      model,
      displayGrade,
      displayPrice: toMoney(input.displayPrice),
      batteryPrice: toMoney(input.batteryPrice),
      chargingPortPrice: toMoney(input.chargingPortPrice),
      speakerPrice: toMoney(input.speakerPrice),
      motherboardPrice: toMoney(input.motherboardPrice),
      warrantyPeriod,
      labourCharge: toMoney(input.labourCharge),
      notes: clamp(input.notes, 240),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(ref, {
      id: ref.id,
      brand,
      model,
      displayGrade,
      displayPrice: toMoney(input.displayPrice),
      batteryPrice: toMoney(input.batteryPrice),
      chargingPortPrice: toMoney(input.chargingPortPrice),
      speakerPrice: toMoney(input.speakerPrice),
      motherboardPrice: toMoney(input.motherboardPrice),
      warrantyPeriod,
      labourCharge: toMoney(input.labourCharge),
      notes: clamp(input.notes, 240),
      updatedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    logRef,
    buildAuditDoc(
      actor,
      'SERVICE_PRICE_SAVED',
      ref.id,
      `${brand} ${model}`,
      `Saved private service rates for ${brand} ${model} (${displayGrade}).`
    )
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `servicePrices/${ref.id}`);
  }
}

// ---------------------------------------------------------
// POS Billing & Invoices (Idempotent Transaction)
// ---------------------------------------------------------
export interface CreateInvoiceInput {
  customerId: string;
  items: InvoiceLineItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: InvoicePaymentStatus;
  notes: string;
  branchId?: string;
  branchName?: string;
  allowNegativeStockProductIds?: string[];
}

export async function createInvoice(
  actor: User,
  actorName: string,
  input: CreateInvoiceInput,
  submissionKey: string
): Promise<InvoiceRecord> {
  if (!input.customerId) throw new Error('Please select or create a customer.');
  if (input.items.length === 0) throw new Error('Add at least one item or service to the bill.');
  if (input.items.length > 40) throw new Error('Maximum 40 line items per invoice.');

  const branch = resolveBranch(input.branchId, input.branchName);

  const invoiceRef = doc(db, 'invoices', submissionKey);
  const counterRef = doc(db, 'counters', 'invoices');
  const customerRef = doc(db, 'customers', input.customerId);
  const logRef = doc(collection(db, 'auditLogs'));

  try {
    const savedInvoice = await runTransaction(db, async (tx) => {
      // Idempotency check: prevent duplicate bills on double-click/retry
      const existingSnap = await tx.get(invoiceRef);
      if (existingSnap.exists()) {
        return existingSnap.data() as InvoiceRecord;
      }

      const counterSnap = await tx.get(counterRef);
      const customerSnap = await tx.get(customerRef);
      if (!customerSnap.exists()) {
        throw new Error('Selected customer record does not exist.');
      }
      const customer = customerSnap.data() as CustomerRecord;

      const productLineMap = new Map<string, number>();
      const normalizedItems: InvoiceLineItem[] = [];
      let subtotal = 0;

      for (const item of input.items) {
        const qty = toInt(item.quantity);
        const unitPrice = toMoney(item.unitPrice);
        if (qty <= 0) throw new Error(`Quantity for ${item.name} must be at least 1.`);
        const lineTotal = toMoney(qty * unitPrice);
        subtotal = toMoney(subtotal + lineTotal);

        normalizedItems.push({
          itemType: item.itemType,
          refId: clamp(item.refId, 128, 'custom'),
          name: clamp(item.name, 120, 'Item'),
          quantity: qty,
          unitPrice,
          lineTotal,
        });

        if (item.itemType === 'product' && item.refId && item.refId !== 'custom') {
          productLineMap.set(item.refId, (productLineMap.get(item.refId) ?? 0) + qty);
        }
      }

      // Read all referenced product docs before writing
      const uniqueProdIds = Array.from(productLineMap.keys());
      const prodSnaps = await Promise.all(
        uniqueProdIds.map((id) => tx.get(doc(db, 'products', id)))
      );

      const allowNegSet = new Set(input.allowNegativeStockProductIds ?? []);

      for (let i = 0; i < uniqueProdIds.length; i += 1) {
        const snap = prodSnaps[i];
        const prodId = uniqueProdIds[i];
        if (!snap.exists()) {
          throw new Error('A billed stock product no longer exists.');
        }
        const prod = snap.data() as ProductRecord;
        if (prod.branchId && prod.branchId !== branch.branchId) {
          throw new Error(
            `"${prod.name}" belongs to ${prod.branchName || prod.branchId} stock and cannot be billed under ${branch.branchName}.`
          );
        }
        const needed = productLineMap.get(prodId) ?? 0;
        const currentQty = Math.trunc(Number(prod.quantity || 0));
        if (currentQty < needed && !allowNegSet.has(prodId)) {
          throw new Error(
            `Insufficient stock for ${prod.name}. Available: ${currentQty}, Requested: ${needed}.`
          );
        }
      }

      const discount = Math.min(subtotal, toMoney(input.discount));
      const finalAmount = toMoney(Math.max(0, subtotal - discount));

      const nextSeq = counterSnap.exists()
        ? Math.trunc(Number(counterSnap.data().seq || 0)) + 1
        : 1;
      const year = new Date().getFullYear();
      const invoiceNumber = `VGP-INV-${year}-${String(nextSeq).padStart(4, '0')}`;

      if (counterSnap.exists()) {
        tx.update(counterRef, { seq: nextSeq, updatedAt: serverTimestamp() });
      } else {
        tx.set(counterRef, { seq: 1, updatedAt: serverTimestamp() });
      }

      // Deduct product stock and record stock movements
      for (let i = 0; i < uniqueProdIds.length; i += 1) {
        const snap = prodSnaps[i];
        const prod = snap.data() as ProductRecord;
        const deducted = productLineMap.get(prod.id) ?? 0;
        const prevQty = Math.trunc(Number(prod.quantity || 0));
        const nextQty = prevQty - deducted;

        tx.update(doc(db, 'products', prod.id), {
          quantity: nextQty,
          updatedAt: serverTimestamp(),
        });

        const movRef = doc(collection(db, 'stockMovements'));
        tx.set(movRef, {
          id: movRef.id,
          productId: prod.id,
          productName: prod.name,
          type: 'BILL_SALE',
          quantityChange: -deducted,
          previousQty: prevQty,
          newQty: nextQty,
          reason: `Billed on Invoice ${invoiceNumber}`,
          referenceId: invoiceRef.id,
          branchId: branch.branchId,
          branchName: branch.branchName,
          performedByUid: actor.uid,
          performedByName: clamp(actorName, 100, 'Admin'),
          createdAt: serverTimestamp(),
        });
      }

      // Update customer totals
      const addedPending = input.paymentStatus === 'Pending' ? finalAmount : 0;
      tx.update(customerRef, {
        totalSpent: toMoney((customer.totalSpent || 0) + finalAmount),
        pendingBalance: toMoney((customer.pendingBalance || 0) + addedPending),
        billCount: toInt(customer.billCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      const invoicePayload = {
        id: invoiceRef.id,
        invoiceNumber,
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        customerWhatsapp: customer.whatsappNumber || customer.phone,
        items: normalizedItems,
        subtotal,
        discount,
        finalAmount,
        paymentMethod: input.paymentMethod,
        paymentStatus: input.paymentStatus,
        notes: clamp(input.notes, 300),
        branchId: branch.branchId,
        branchName: branch.branchName,
        createdByUid: actor.uid,
        createdByName: clamp(actorName, 100, 'Admin'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(invoiceRef, invoicePayload);

      tx.set(
        logRef,
        buildAuditDoc(
          actor,
          'INVOICE_CREATED',
          invoiceRef.id,
          customer.phone,
          `Created ${branch.branchName} Invoice ${invoiceNumber} for ${customer.name} (₹${finalAmount} · ${input.paymentStatus}).`
        )
      );

      return {
        ...invoicePayload,
        createdAt: null,
        updatedAt: null,
      } as InvoiceRecord;
    });

    return savedInvoice;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `invoices/${submissionKey}`);
  }
}

export async function markInvoicePaid(
  actor: User,
  invoice: InvoiceRecord,
  paymentMethod: PaymentMethod
): Promise<void> {
  if (invoice.paymentStatus === 'Paid') return;

  const invRef = doc(db, 'invoices', invoice.id);
  const custRef = doc(db, 'customers', invoice.customerId);
  const logRef = doc(collection(db, 'auditLogs'));

  try {
    await runTransaction(db, async (tx) => {
      const invSnap = await tx.get(invRef);
      const custSnap = await tx.get(custRef);
      if (!invSnap.exists()) throw new Error('Invoice not found.');
      const inv = invSnap.data() as InvoiceRecord;
      if (inv.paymentStatus === 'Paid') return;

      tx.update(invRef, {
        paymentStatus: 'Paid',
        paymentMethod,
        updatedAt: serverTimestamp(),
      });

      if (custSnap.exists()) {
        const cust = custSnap.data() as CustomerRecord;
        const nextPending = Math.max(0, toMoney((cust.pendingBalance || 0) - inv.finalAmount));
        tx.update(custRef, {
          pendingBalance: nextPending,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(
        logRef,
        buildAuditDoc(
          actor,
          'INVOICE_PAYMENT_UPDATED',
          invoice.id,
          invoice.customerPhone,
          `Marked Invoice ${invoice.invoiceNumber} as Paid via ${paymentMethod}.`
        )
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}
