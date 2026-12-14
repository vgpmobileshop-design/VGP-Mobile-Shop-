import { Timestamp } from 'firebase/firestore';

export const SHOP_NAME = 'VGP MOBILE SHOP POS';
export const OWNER_EMAIL = 'vgpmobileshop@gmail.com';
export const SHOP_CALL_NUMBER = '7810099711';
export const SHOP_WHATSAPP_NUMBER = '9486738815';

export interface ShopContactInfo {
  callNumber: string;
  whatsappNumber: string;
}

export interface ShopSettingsRecord {
  id: string;
  shopName: string;
  callNumber: string;
  whatsappNumber: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export const ALL_BRANCHES_ID = 'all';
export const DEFAULT_BRANCH_ID = 'payur';

export interface BranchRecord {
  id: string;
  code: string;
  name: string;
  address: string;
  googleMapsUrl: string;
  callNumber: string;
  whatsappNumber: string;
  sortOrder: number;
  isActive: boolean;
  updatedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_BRANCHES: BranchRecord[] = [
  {
    id: 'payur',
    code: 'PAYUR',
    name: 'VGP MOBILE SHOP – PAYUR',
    address: 'Paiyur, Krishnagiri District, Tamil Nadu, India.',
    googleMapsUrl: 'https://maps.app.goo.gl/QvCoSa8LTA2tun3p8?g_st=ac',
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
    sortOrder: 1,
    isActive: true,
    updatedBy: '',
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'sappanipatti',
    code: 'SAPPANIPATTI',
    name: 'VGP MOBILE SHOP – SAPPANIPATTI',
    address:
      'Thandathi, Sappanipatti, Kaveripattinam, Krishnagiri District, Tamil Nadu, India.',
    googleMapsUrl: 'https://maps.app.goo.gl/ho4U1sr83fkRCthL9?g_st=ac',
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
    sortOrder: 2,
    isActive: true,
    updatedBy: '',
    createdAt: null,
    updatedAt: null,
  },
];

// Validation constants synchronized with firebase-blueprint.json
export const MAX_ID_LEN = 128;
export const MAX_EMAIL_LEN = 254;
export const MAX_DISPLAY_NAME_LEN = 100;
export const MAX_PHOTO_URL_LEN = 500;
export const MAX_SHOP_NAME_LEN = 100;
export const MAX_SUMMARY_LEN = 240;
export const MAX_IMAGE_DATA_LEN = 50000;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export type UserRole = 'owner' | 'admin' | 'staff';
export type ApprovalStatus = 'approved' | 'pending' | 'rejected' | 'revoked';
export type AdminStatus = 'approved' | 'revoked';

export type AuditAction =
  | 'OWNER_INITIALIZED'
  | 'ADMIN_APPROVED'
  | 'ADMIN_REJECTED'
  | 'ADMIN_REVOKED'
  | 'PERMISSIONS_UPDATED'
  | 'CUSTOMER_CREATED'
  | 'CUSTOMER_UPDATED'
  | 'JOB_CARD_CREATED'
  | 'JOB_CARD_UPDATED'
  | 'PRODUCT_CREATED'
  | 'PRODUCT_UPDATED'
  | 'STOCK_ADJUSTED'
  | 'SUPPLIER_CREATED'
  | 'SUPPLIER_UPDATED'
  | 'PURCHASE_RECORDED'
  | 'SERVICE_PRICE_SAVED'
  | 'INVOICE_CREATED'
  | 'INVOICE_PAYMENT_UPDATED'
  | 'EXPENSE_ADDED'
  | 'AD_SAVED'
  | 'ENQUIRY_UPDATED'
  | 'BACKUP_CREATED'
  | 'RESTORE_EXECUTED'
  | 'SHOP_SETTINGS_UPDATED'
  | 'BRANCH_SAVED';

export interface AdminPermissions {
  manageJobCards: boolean;
  manageStock: boolean;
  manageBilling: boolean;
  viewReports: boolean;
  manageCustomers: boolean;
}

export const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
  manageJobCards: true,
  manageStock: true,
  manageBilling: true,
  viewReports: false,
  manageCustomers: true,
};

export const PERMISSION_DEFINITIONS: {
  key: keyof AdminPermissions;
  label: string;
  description: string;
}[] = [
  {
    key: 'manageJobCards',
    label: 'Job Cards & Service Rates',
    description: 'Create and update repair job cards and private repair service rates.',
  },
  {
    key: 'manageStock',
    label: 'Stock, Suppliers & Purchases',
    description: 'Manage parts inventory, compatible model groups, suppliers, and purchases.',
  },
  {
    key: 'manageBilling',
    label: 'POS Billing & WhatsApp',
    description: 'Create invoices, generate PDFs, record payments, and share WhatsApp bills.',
  },
  {
    key: 'manageCustomers',
    label: 'Customer Directory',
    description: 'Add and edit customer profiles, view history, and settle balances.',
  },
  {
    key: 'viewReports',
    label: 'Shop Reports & Rates',
    description: 'View shop revenue totals, pending dues, and purchase cost summaries.',
  },
];

export interface SystemOwnerRecord {
  initialized: boolean;
  ownerUid: string;
  shopName: string;
  initializedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserAccountRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminRecord {
  uid: string;
  email: string;
  displayName: string;
  status: AdminStatus;
  permissions: AdminPermissions;
  branchId?: string;
  approvedBy: string;
  approvedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: AuditAction;
  targetUid: string;
  targetEmail: string;
  summary: string;
  createdAt?: Timestamp | null;
}

export type DashboardSection =
  | 'overview'
  | 'branches'
  | 'jobCards'
  | 'customers'
  | 'stock'
  | 'suppliers'
  | 'purchases'
  | 'servicePrices'
  | 'billing'
  | 'reports'
  | 'advertisements'
  | 'backup'
  | 'approvals'
  | 'security';

export type LanguageMode = 'en' | 'ta';

// ---------------------------------------------------------
// Phase 2 Types
// ---------------------------------------------------------
export const REPAIR_STATUSES = [
  'Received',
  'Checking',
  'Waiting for Parts',
  'Repairing',
  'Completed',
  'Delivered',
] as const;

export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  notes: string;
  totalSpent: number;
  pendingBalance: number;
  repairCount: number;
  billCount: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface RepairJobRecord {
  id: string;
  jobCardNumber: string;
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
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const PRODUCT_CATEGORIES = [
  'Mobile Displays',
  'Batteries',
  'Charging Ports',
  'Speakers',
  'Microphones',
  'Motherboards',
  'Charging Flex',
  'Cameras',
  'Back Panels',
  'Chargers',
  'Cables',
  'Earbuds',
  'Other Accessories',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface ProductRecord {
  id: string;
  name: string;
  category: ProductCategory;
  brand: string;
  model: string;
  compatibleModels: string[];
  compatibleModelsSearch: string;
  imageData: string;
  imageUrl: string;
  quantity: number;
  minStockAlert: number;
  sellingPrice: number;
  latestPurchaseRate: number;
  latestSupplierId: string;
  latestSupplierName: string;
  branchId?: string;
  branchName?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ModelGroupRecord {
  id: string;
  groupName: string;
  brand: string;
  models: string[];
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SupplierRecord {
  id: string;
  name: string;
  phone: string;
  whatsappNumber: string;
  address: string;
  notes: string;
  totalPurchases: number;
  pendingPayment: number;
  purchaseCount: number;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PurchaseLineItem {
  productId: string;
  productName: string;
  brand: string;
  model: string;
  quantity: number;
  purchaseRate: number;
  lineTotal: number;
}

export type PurchasePaymentStatus = 'Paid' | 'Pending' | 'Partial';

export interface PurchaseRecord {
  id: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseLineItem[];
  productIds: string[];
  purchaseDate: string;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: PurchasePaymentStatus;
  notes: string;
  branchId?: string;
  branchName?: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export type StockMovementType = 'IN' | 'OUT' | 'PURCHASE' | 'BILL_SALE';

export interface StockMovementRecord {
  id: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  quantityChange: number;
  previousQty: number;
  newQty: number;
  reason: string;
  referenceId: string;
  branchId?: string;
  branchName?: string;
  performedByUid: string;
  performedByName: string;
  createdAt?: Timestamp | null;
}

export interface ServicePriceRecord {
  id: string;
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
  updatedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface InvoiceLineItem {
  itemType: 'product' | 'service';
  refId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Credit';
export type InvoicePaymentStatus = 'Paid' | 'Pending';

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerWhatsapp: string;
  items: InvoiceLineItem[];
  subtotal: number;
  discount: number;
  finalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: InvoicePaymentStatus;
  notes: string;
  branchId?: string;
  branchName?: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

// ---------------------------------------------------------
// Phase 3 Types (Website, Ads, Reports, Expenses, Backup)
// ---------------------------------------------------------
export const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity',
  'Salaries',
  'Parts Purchase',
  'Tools & Consumables',
  'Marketing',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  notes: string;
  branchId?: string;
  branchName?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
}

export const AD_PLACEMENTS = [
  {
    id: 'hero_banner',
    label: '1. Hero Top Spotlight',
    description: 'Featured promotional banner right at the top of the Customer Website.',
  },
  {
    id: 'repair_promo',
    label: '2. Repair Services Offer',
    description: 'Displayed alongside Display, Battery, Charging & Motherboard services.',
  },
  {
    id: 'accessories_promo',
    label: '3. Accessories Highlight',
    description: 'Shown above the Mobile Accessories showcase section.',
  },
  {
    id: 'seasonal_offer',
    label: '4. Seasonal Festival Deal',
    description: 'Dedicated special discount card in the Promotions showcase.',
  },
  {
    id: 'warranty_spotlight',
    label: '5. Warranty & Trust Promo',
    description: 'Highlighted next to warranty and genuine spare quality guarantees.',
  },
  {
    id: 'footer_banner',
    label: '6. Walk-in Store Offer',
    description: 'Bottom callout card near WhatsApp Booking & shop contact details.',
  },
] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number]['id'];

export interface AdvertisementRecord {
  id: string;
  title: string;
  description: string;
  placement: AdPlacement;
  imageData: string;
  imageUrl: string;
  startDate: string;
  endDate: string;
  enabled: boolean;
  ctaLabel: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const ENQUIRY_STATUSES = [
  'New',
  'Contacted',
  'Converted',
  'Closed',
] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export interface RepairEnquiryRecord {
  id: string;
  customerName: string;
  customerPhone: string;
  phoneModel: string;
  serviceType: string;
  problemDescription: string;
  preferredDate: string;
  source: 'website_form' | 'whatsapp_booking';
  status: EnquiryStatus;
  branchId?: string;
  branchName?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BackupHistoryRecord {
  id: string;
  backupType: 'manual_export' | 'pre_restore_snapshot';
  format: 'json';
  recordCounts: Record<string, number>;
  totalRecords: number;
  notes: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt?: Timestamp | null;
}

export interface BackupPolicyRecord {
  scheduleFrequency: 'daily' | 'weekly' | 'manual_only';
  reminderDay: string;
  retentionNote: string;
  lastExportAt: string;
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface BackupSnapshotPayload {
  version: string;
  shopName: string;
  exportedAt: string;
  exportedByEmail: string;
  collections: {
    branches?: unknown[];
    customers: unknown[];
    repairJobs: unknown[];
    products: unknown[];
    modelGroups: unknown[];
    suppliers: unknown[];
    purchases: unknown[];
    stockMovements: unknown[];
    servicePrices: unknown[];
    invoices: unknown[];
    expenses: unknown[];
    advertisements: unknown[];
    repairEnquiries: unknown[];
  };
}
