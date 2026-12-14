import {
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  DatabaseBackup,
  Globe,
  KeyRound,
  Languages,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Package,
  Receipt,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Store,
  UserCheck,
  UserMinus,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { type BranchesState, useBranches } from '../hooks/useBranches';
import type { PosAuthState } from '../hooks/usePosAuth';
import { useShopData } from '../hooks/useShopData';
import type { ShopSettingsState } from '../hooks/useShopSettings';
import {
  approveAdminAccount,
  rejectAdminAccount,
  revokeAdminAccount,
  signOutUser,
  updateAdminPermissions,
} from '../services/posAuthService';
import {
  ensureDefaultBranches,
  saveShopSettings,
} from '../services/posEnterpriseService';
import {
  type AdminPermissions,
  type AdminRecord,
  ALL_BRANCHES_ID,
  type DashboardSection,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_BRANCH_ID,
  type LanguageMode,
  PERMISSION_DEFINITIONS,
  SHOP_CALL_NUMBER,
  SHOP_NAME,
  SHOP_WHATSAPP_NUMBER,
  type UserAccountRecord,
} from '../types/pos';
import { NAV_LABELS, tShort, UI_LABELS } from '../utils/i18n';
import {
  buildTelUrl,
  buildWhatsAppUrl,
  formatCurrency,
} from '../utils/invoiceUtils';
import { PermissionsModal } from './PermissionsModal';
import { AdvertisementsModule } from './modules/AdvertisementsModule';
import { BackupRestoreModule } from './modules/BackupRestoreModule';
import { BillingModule } from './modules/BillingModule';
import { BranchesModule } from './modules/BranchesModule';
import { CustomersModule } from './modules/CustomersModule';
import { JobCardsModule } from './modules/JobCardsModule';
import { PurchasesModule } from './modules/PurchasesModule';
import { ReportsModule } from './modules/ReportsModule';
import { ServicePricesModule } from './modules/ServicePricesModule';
import { StockModule } from './modules/StockModule';
import { SuppliersModule } from './modules/SuppliersModule';

type ApprovalFilter = 'all' | 'pending' | 'approved' | 'inactive';

function formatTimestamp(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function StatusLabel({
  status,
}: {
  status: 'owner' | 'approved' | 'pending' | 'rejected' | 'revoked';
}) {
  const styles = {
    owner: {
      icon: ShieldCheck,
      text: 'Owner Active',
      cls: 'text-blue-700 bg-blue-50 border-blue-200',
    },
    approved: {
      icon: CheckCircle2,
      text: 'Approved',
      cls: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    pending: {
      icon: Clock,
      text: 'Pending',
      cls: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    rejected: {
      icon: XCircle,
      text: 'Rejected',
      cls: 'text-red-700 bg-red-50 border-red-200',
    },
    revoked: {
      icon: ShieldAlert,
      text: 'Revoked',
      cls: 'text-red-700 bg-red-50 border-red-200',
    },
  }[status];

  const Icon = styles.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 ${styles.cls}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{styles.text}</span>
    </span>
  );
}

export function AdminDashboard({
  authState,
  shopSettingsState,
  branchesState,
  onOpenCustomerSite,
  lang,
  onToggleLang,
}: {
  authState: PosAuthState;
  shopSettingsState?: ShopSettingsState;
  branchesState?: BranchesState;
  onOpenCustomerSite: () => void;
  lang: LanguageMode;
  onToggleLang: () => void;
}) {
  const {
    firebaseUser,
    systemOwner,
    userProfile,
    adminRecord,
    allUsers,
    allAdmins,
    auditLogs,
    isOwner,
    isOwnerInitialized,
  } = authState;

  const shopData = useShopData(authState);

  const [section, setSection] = useState<DashboardSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(ALL_BRANCHES_ID);
  const defaultBranchesSeededRef = useRef(false);

  // Phase 1 Admin Approvals state
  const [filter, setFilter] = useState<ApprovalFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionBusyUid, setActionBusyUid] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    uid: string;
    type: 'reject' | 'revoke';
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalTarget, setModalTarget] = useState<
    | { mode: 'approve'; user: UserAccountRecord; existingAdmin?: AdminRecord }
    | { mode: 'edit'; admin: AdminRecord }
    | null
  >(null);

  const shopTitle =
    shopSettingsState?.shopSettings.shopName || systemOwner?.shopName || SHOP_NAME;
  const shopContact = useMemo(
    () => ({
      callNumber: shopSettingsState?.shopContact.callNumber || SHOP_CALL_NUMBER,
      whatsappNumber:
        shopSettingsState?.shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER,
    }),
    [
      shopSettingsState?.shopContact.callNumber,
      shopSettingsState?.shopContact.whatsappNumber,
    ]
  );
  const fallbackBranchesState = useBranches(true, shopContact);
  const effectiveBranchesState = branchesState ?? fallbackBranchesState;
  const branches = effectiveBranchesState.branches;

  // Determine if logged-in staff/admin is assigned to a specific branch
  const lockedBranchId =
    !isOwner &&
    adminRecord?.branchId &&
    adminRecord.branchId !== ALL_BRANCHES_ID
      ? adminRecord.branchId
      : undefined;
  const effectiveBranchId = lockedBranchId ?? selectedBranchId;

  const branchNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.name);
    return map;
  }, [branches]);

  useEffect(() => {
    if (
      !defaultBranchesSeededRef.current &&
      isOwner &&
      isOwnerInitialized &&
      firebaseUser &&
      effectiveBranchesState.loaded &&
      !effectiveBranchesState.isAllDefaultsSynced
    ) {
      defaultBranchesSeededRef.current = true;
      void ensureDefaultBranches(firebaseUser).catch(() => {
        defaultBranchesSeededRef.current = false;
      });
    }
  }, [
    isOwner,
    isOwnerInitialized,
    firebaseUser,
    effectiveBranchesState.loaded,
    effectiveBranchesState.isAllDefaultsSynced,
  ]);

  const whatsappHref = buildWhatsAppUrl(
    shopContact.whatsappNumber,
    `Hello ${shopTitle}, `
  );

  // Centralized Owner-editable Shop Contact form state
  const [contactShopName, setContactShopName] = useState(shopTitle);
  const [contactCallNumber, setContactCallNumber] = useState(shopContact.callNumber);
  const [contactWhatsappNumber, setContactWhatsappNumber] = useState(
    shopContact.whatsappNumber
  );
  const [savingContact, setSavingContact] = useState(false);
  const [contactStatus, setContactStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setContactShopName(shopTitle);
    setContactCallNumber(shopContact.callNumber);
    setContactWhatsappNumber(shopContact.whatsappNumber);
  }, [shopTitle, shopContact.callNumber, shopContact.whatsappNumber]);

  const handleSaveShopContact = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !isOwner || savingContact) return;
    setSavingContact(true);
    setContactStatus(null);
    try {
      await saveShopSettings(
        firebaseUser,
        {
          shopName: contactShopName,
          callNumber: contactCallNumber,
          whatsappNumber: contactWhatsappNumber,
        },
        Boolean(shopSettingsState?.isSyncedFromFirebase)
      );
      setContactStatus({
        type: 'success',
        text: 'Shop contact details updated across Website, Booking, Ads, and Bill Footer.',
      });
    } catch (err) {
      setContactStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to save shop contact settings.',
      });
    } finally {
      setSavingContact(false);
    }
  };

  const actorName =
    userProfile?.displayName || firebaseUser?.displayName || (isOwner ? 'Owner' : 'Admin');
  const roleLabel = isOwner ? 'Owner' : 'Admin';
  const approvalLabel = isOwner
    ? 'Owner Active'
    : adminRecord?.status === 'approved'
      ? 'Approved (Permanent until revoked)'
      : 'Pending';

  const activePermissions: AdminPermissions = isOwner
    ? {
        manageJobCards: true,
        manageStock: true,
        manageBilling: true,
        viewReports: true,
        manageCustomers: true,
      }
    : adminRecord?.permissions ?? DEFAULT_ADMIN_PERMISSIONS;

  const adminByUid = useMemo(() => {
    const map = new Map<string, AdminRecord>();
    for (const admin of allAdmins) {
      map.set(admin.uid, admin);
    }
    return map;
  }, [allAdmins]);

  const nonOwnerUsers = useMemo(
    () => allUsers.filter((u) => u.uid !== firebaseUser?.uid && u.role !== 'owner'),
    [allUsers, firebaseUser?.uid]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let inactive = 0;
    for (const u of nonOwnerUsers) {
      if (u.approvalStatus === 'pending') pending += 1;
      else if (u.approvalStatus === 'approved') approved += 1;
      else inactive += 1;
    }
    return { total: nonOwnerUsers.length, pending, approved, inactive };
  }, [nonOwnerUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nonOwnerUsers.filter((u) => {
      if (filter === 'pending' && u.approvalStatus !== 'pending') return false;
      if (filter === 'approved' && u.approvalStatus !== 'approved') return false;
      if (
        filter === 'inactive' &&
        u.approvalStatus !== 'revoked' &&
        u.approvalStatus !== 'rejected'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [nonOwnerUsers, filter, searchQuery]);

  // Multi-Branch scoped records (all branches if ALL_BRANCHES_ID, otherwise strictly matched branch)
  const branchScoped = useMemo(() => {
    const match = (recordBranchId?: string) => {
      if (effectiveBranchId === ALL_BRANCHES_ID) return true;
      return (recordBranchId || DEFAULT_BRANCH_ID) === effectiveBranchId;
    };
    return {
      repairJobs: shopData.repairJobs.filter((j) => match(j.branchId)),
      products: shopData.products.filter((p) => match(p.branchId)),
      purchases: shopData.purchases.filter((p) => match(p.branchId)),
      stockMovements: shopData.stockMovements.filter((m) => match(m.branchId)),
      invoices: shopData.invoices.filter((inv) => match(inv.branchId)),
      expenses: shopData.expenses.filter((exp) =>
        effectiveBranchId === ALL_BRANCHES_ID
          ? true
          : !exp.branchId || exp.branchId === effectiveBranchId
      ),
    };
  }, [shopData, effectiveBranchId]);

  // Phase 2 + Multi-Branch Live Summary Metrics
  const shopMetrics = useMemo(() => {
    const activeJobs = branchScoped.repairJobs.filter(
      (j) => j.status !== 'Delivered'
    ).length;
    const lowStock = branchScoped.products.filter(
      (p) => p.quantity <= p.minStockAlert
    ).length;
    const pendingCustomerDues = shopData.customers.reduce(
      (sum, c) => sum + (c.pendingBalance || 0),
      0
    );
    const pendingSupplierDues = shopData.suppliers.reduce(
      (sum, s) => sum + (s.pendingPayment || 0),
      0
    );
    const totalRevenue = branchScoped.invoices.reduce(
      (sum, inv) => sum + (inv.finalAmount || 0),
      0
    );
    return {
      activeJobs,
      lowStock,
      pendingCustomerDues,
      pendingSupplierDues,
      totalRevenue,
    };
  }, [branchScoped, shopData.customers, shopData.suppliers]);

  const handleConfirmRejectOrRevoke = async (
    targetUser: UserAccountRecord,
    type: 'reject' | 'revoke'
  ) => {
    if (!firebaseUser) return;
    setActionError(null);
    setActionBusyUid(targetUser.uid);
    try {
      if (type === 'reject') {
        await rejectAdminAccount(firebaseUser, targetUser);
      } else {
        await revokeAdminAccount(
          firebaseUser,
          targetUser,
          adminByUid.has(targetUser.uid)
        );
      }
      setConfirmAction(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to complete action.'
      );
    } finally {
      setActionBusyUid(null);
    }
  };

  const newEnquiriesCount = useMemo(
    () => shopData.repairEnquiries.filter((e) => e.status === 'New').length,
    [shopData.repairEnquiries]
  );

  const navItems: {
    id: DashboardSection;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    enabled: boolean;
  }[] = [
    {
      id: 'overview',
      label: tShort(lang, NAV_LABELS.overview),
      icon: LayoutDashboard,
      enabled: true,
    },
    {
      id: 'branches',
      label: tShort(lang, NAV_LABELS.branches),
      icon: Store,
      badge: branches.length,
      enabled: isOwner || !lockedBranchId,
    },
    {
      id: 'jobCards',
      label: tShort(lang, NAV_LABELS.jobCards),
      icon: ClipboardList,
      badge: shopMetrics.activeJobs > 0 ? shopMetrics.activeJobs : undefined,
      enabled: activePermissions.manageJobCards,
    },
    {
      id: 'customers',
      label: tShort(lang, NAV_LABELS.customers),
      icon: Users,
      enabled:
        activePermissions.manageCustomers ||
        activePermissions.manageJobCards ||
        activePermissions.manageBilling,
    },
    {
      id: 'stock',
      label: tShort(lang, NAV_LABELS.stock),
      icon: Package,
      badge: shopMetrics.lowStock > 0 ? shopMetrics.lowStock : undefined,
      enabled: activePermissions.manageStock || activePermissions.manageBilling,
    },
    {
      id: 'suppliers',
      label: tShort(lang, NAV_LABELS.suppliers),
      icon: Building2,
      enabled: activePermissions.manageStock,
    },
    {
      id: 'purchases',
      label: tShort(lang, NAV_LABELS.purchases),
      icon: ShoppingCart,
      enabled: activePermissions.manageStock,
    },
    {
      id: 'servicePrices',
      label: tShort(lang, NAV_LABELS.servicePrices),
      icon: Wrench,
      enabled: activePermissions.manageJobCards || activePermissions.manageBilling,
    },
    {
      id: 'billing',
      label: tShort(lang, NAV_LABELS.billing),
      icon: Receipt,
      enabled: activePermissions.manageBilling || activePermissions.manageCustomers,
    },
    {
      id: 'reports',
      label: tShort(lang, NAV_LABELS.reports),
      icon: BarChart3,
      enabled: isOwner || activePermissions.viewReports,
    },
    {
      id: 'advertisements',
      label: tShort(lang, NAV_LABELS.advertisements),
      icon: Megaphone,
      badge: newEnquiriesCount > 0 ? newEnquiriesCount : undefined,
      enabled: true,
    },
    {
      id: 'backup',
      label: tShort(lang, NAV_LABELS.backup),
      icon: DatabaseBackup,
      enabled: isOwner,
    },
    {
      id: 'approvals',
      label: isOwner ? tShort(lang, NAV_LABELS.approvals) : 'Access & Role',
      icon: ShieldCheck,
      badge: isOwner && counts.pending > 0 ? counts.pending : undefined,
      enabled: true,
    },
    {
      id: 'security',
      label: tShort(lang, NAV_LABELS.security),
      icon: Shield,
      enabled: true,
    },
  ];

  const selectSection = (id: DashboardSection) => {
    setSection(id);
    setMobileMenuOpen(false);
  };

  const renderPermissionRestricted = (moduleName: string) => (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {moduleName} Access Restricted
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Your Admin account does not currently have permission for {moduleName}. Ask the
            Shop Owner to enable this permission in Admin Approvals.
          </p>
        </div>
      </div>
    </section>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30 no-print">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-sm tracking-tight text-slate-900 truncate">
            {shopTitle}
          </span>
        </div>

        <nav
          className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
          aria-label="Dashboard navigation"
        >
          {navItems
            .filter((item) => item.enabled)
            .map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`tabular-nums text-xs font-semibold px-2 py-0.5 rounded-md ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {actorName}
            </p>
            <p className="text-xs text-slate-500 truncate font-mono">
              {firebaseUser?.email}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              Role: <span className="font-semibold text-slate-900">{roleLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="whitespace-nowrap">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Bar */}
        <header className="h-14 lg:h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 lg:sticky lg:top-0 lg:z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm lg:text-base font-bold text-slate-900 truncate">
                <span className="lg:hidden">{shopTitle}</span>
                <span className="hidden lg:inline">
                  {navItems.find((n) => n.id === section)?.label}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              aria-label="Toggle English or Tamil labels"
            >
              <Languages className="w-4 h-4 text-blue-700" />
              <span>{lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenCustomerSite}
              className="hidden sm:inline-flex min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 items-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-700" />
              <span>{tShort(lang, UI_LABELS.customerWebsite)}</span>
            </button>
            <StatusLabel status={isOwner ? 'owner' : 'approved'} />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Open all modules menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Active Branch Filter Bar */}
        <div className="bg-slate-100/80 border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-2.5 no-print">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Store className="w-4 h-4 text-blue-700 shrink-0" />
              <span>
                {lockedBranchId
                  ? `Assigned Branch: ${branchNameById.get(lockedBranchId) || lockedBranchId}`
                  : 'Active POS Branch View:'}
              </span>
            </div>

            {!lockedBranchId && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedBranchId(ALL_BRANCHES_ID)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    effectiveBranchId === ALL_BRANCHES_ID
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  All Branches
                </button>
                {branches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBranchId(b.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      effectiveBranchId === b.id
                        ? 'bg-blue-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {b.code}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 space-y-6">
          {/* SECTION: OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* Primary Identity & Status Summary (Phase 1 Preserved) */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-medium text-blue-700 mb-1">
                      Enterprise POS · All Operations, Analytics &amp; Customer Portal Active
                    </p>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                      {shopTitle}
                    </h1>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp: {shopContact.whatsappNumber}</span>
                    </a>
                  </div>
                </div>

                <div className="pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Assigned Role</p>
                    <p className="text-base font-bold text-slate-900">{roleLabel}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {isOwner ? 'Full Owner Authority' : 'Approved Shop Admin'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 mb-1">Login Status</p>
                    <p className="text-base font-bold text-emerald-700">Signed In</p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
                      {firebaseUser?.email}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 mb-1">Admin Approval Status</p>
                    <p className="text-base font-bold text-slate-900">
                      {isOwner ? 'Owner Active' : 'Approved'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isOwner
                        ? 'Initialized & authoritative'
                        : 'Permanent until revoked by Owner'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500 mb-1">Active Operations</p>
                    <p className="text-base font-bold text-slate-900 tabular-nums">
                      {branchScoped.invoices.length} Bills · {branchScoped.repairJobs.length} Jobs
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {effectiveBranchId === ALL_BRANCHES_ID
                        ? `All ${branches.length} Branches`
                        : branchNameById.get(effectiveBranchId) || effectiveBranchId}
                    </p>
                  </div>
                </div>
              </section>

              {/* Branch-Wise Comparison Cards */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {branches.map((b) => {
                  const bJobs = shopData.repairJobs.filter(
                    (j) => (j.branchId || DEFAULT_BRANCH_ID) === b.id
                  );
                  const bActiveJobs = bJobs.filter((j) => j.status !== 'Delivered').length;
                  const bProds = shopData.products.filter(
                    (p) => (p.branchId || DEFAULT_BRANCH_ID) === b.id
                  );
                  const bInvoices = shopData.invoices.filter(
                    (inv) => (inv.branchId || DEFAULT_BRANCH_ID) === b.id
                  );
                  const bRevenue = bInvoices.reduce((s, inv) => s + (inv.finalAmount || 0), 0);
                  const isCurrentFilter = effectiveBranchId === b.id;

                  return (
                    <div
                      key={b.id}
                      className={`rounded-2xl border p-5 bg-white transition-colors ${
                        isCurrentFilter ? 'border-blue-500 ring-1 ring-blue-200' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                            <Store className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{b.name}</p>
                            <p className="text-xs text-slate-500 truncate">Code: {b.code}</p>
                          </div>
                        </div>
                        {!lockedBranchId && (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedBranchId(isCurrentFilter ? ALL_BRANCHES_ID : b.id)
                            }
                            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                              isCurrentFilter
                                ? 'bg-blue-700 text-white'
                                : 'border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                            }`}
                          >
                            {isCurrentFilter ? 'Active' : `Switch to ${b.code}`}
                          </button>
                        )}
                      </div>
                      <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                          <span className="text-slate-500 block">Active Jobs</span>
                          <span className="text-sm font-bold text-slate-900 tabular-nums">
                            {bActiveJobs} / {bJobs.length}
                          </span>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                          <span className="text-slate-500 block">Stock SKUs</span>
                          <span className="text-sm font-bold text-slate-900 tabular-nums">
                            {bProds.length}
                          </span>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                          <span className="text-slate-500 block">Sales</span>
                          <span className="text-sm font-bold text-emerald-700 tabular-nums">
                            {formatCurrency(bRevenue)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </section>

              {/* Live Shop KPIs */}
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => selectSection('jobCards')}
                  className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-500 mb-1">Active Repair Jobs</p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {shopMetrics.activeJobs}
                  </p>
                  <p className="text-xs text-blue-700 font-medium mt-1">
                    Open Job Cards →
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => selectSection('stock')}
                  className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-500 mb-1">Low Stock Alerts</p>
                  <p
                    className={`text-2xl font-bold tabular-nums ${
                      shopMetrics.lowStock > 0 ? 'text-amber-700' : 'text-slate-900'
                    }`}
                  >
                    {shopMetrics.lowStock}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {branchScoped.products.length} branch SKUs
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => selectSection('billing')}
                  className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-500 mb-1">
                    {activePermissions.viewReports || isOwner
                      ? 'Total Billed Revenue'
                      : 'Customer Pending Dues'}
                  </p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {activePermissions.viewReports || isOwner
                      ? formatCurrency(shopMetrics.totalRevenue)
                      : formatCurrency(shopMetrics.pendingCustomerDues)}
                  </p>
                  <p className="text-xs text-amber-700 mt-1 tabular-nums">
                    Due: {formatCurrency(shopMetrics.pendingCustomerDues)}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    selectSection(isOwner ? 'approvals' : 'customers')
                  }
                  className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-slate-500 mb-1">
                    {isOwner ? 'Pending Admin Approvals' : 'Registered Customers'}
                  </p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums">
                    {isOwner ? counts.pending : shopData.customers.length}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {isOwner
                      ? `${counts.approved} approved admins`
                      : 'View customer directory →'}
                  </p>
                </button>
              </section>

              {/* Quick Shop Navigation Grid */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="pb-4 border-b border-slate-100">
                  <h2 className="text-base font-bold text-slate-900">
                    Shop Management Modules
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Jump directly into repairs, inventory, suppliers, billing, and customer records.
                  </p>
                </div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {navItems
                    .filter((i) => i.id !== 'overview' && i.enabled)
                    .map((mod) => {
                      const Icon = mod.icon;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => selectSection(mod.id)}
                          className="text-left p-4 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex items-center justify-between gap-3 cursor-pointer min-h-[64px]"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {mod.label}
                            </span>
                          </div>
                          {mod.badge !== undefined && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-bold tabular-nums">
                              {mod.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </section>

              {/* Centralized Shop Contact Settings (Owner-Editable, Synced Across Entire App) */}
              {isOwner && (
                <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Official Shop Contact Settings
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Centralized Firebase record synced across Customer Website, Home Page,
                        Contact Us, Repair Booking, Advertisements, and Bill Footers.
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      {shopSettingsState?.isSyncedFromFirebase
                        ? 'Synced with Firebase'
                        : 'Using default official numbers'}
                    </span>
                  </div>

                  <form
                    onSubmit={handleSaveShopContact}
                    className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Shop Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={contactShopName}
                        onChange={(e) => setContactShopName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Call Number (tel: link)
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={20}
                        value={contactCallNumber}
                        onChange={(e) => setContactCallNumber(e.target.value)}
                        placeholder={SHOP_CALL_NUMBER}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 font-mono"
                      />
                      <p className="text-[11px] text-slate-500 mt-1 font-mono">
                        Link: {buildTelUrl(contactCallNumber || SHOP_CALL_NUMBER)}
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        WhatsApp Number (Booking &amp; Enquiries)
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={20}
                        value={contactWhatsappNumber}
                        onChange={(e) => setContactWhatsappNumber(e.target.value)}
                        placeholder={SHOP_WHATSAPP_NUMBER}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 font-mono"
                      />
                      <p className="text-[11px] text-emerald-700 mt-1 font-mono">
                        Official WhatsApp: {contactWhatsappNumber || SHOP_WHATSAPP_NUMBER}
                      </p>
                    </div>

                    <div className="md:col-span-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                      <p className="text-xs text-slate-500">
                        Keep Call (<span className="font-mono font-semibold text-slate-700">{SHOP_CALL_NUMBER}</span>) and WhatsApp (<span className="font-mono font-semibold text-emerald-700">{SHOP_WHATSAPP_NUMBER}</span>) separate so customers reach the right line.
                      </p>
                      <button
                        type="submit"
                        disabled={savingContact}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shrink-0"
                      >
                        <Save className="w-4 h-4" />
                        <span>
                          {savingContact ? 'Saving...' : 'Save Shop Contact Settings'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {contactStatus && (
                    <div
                      role={contactStatus.type === 'error' ? 'alert' : 'status'}
                      className={`mt-4 rounded-xl border px-4 py-3 text-xs font-medium ${
                        contactStatus.type === 'success'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {contactStatus.text}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* SECTION: MULTI-BRANCH MANAGEMENT */}
          {section === 'branches' &&
            firebaseUser &&
            (isOwner || !lockedBranchId ? (
              <BranchesModule
                user={firebaseUser}
                isOwner={isOwner}
                branches={branches}
                firestoreBranchIds={effectiveBranchesState.firestoreBranchIds}
                isAllDefaultsSynced={effectiveBranchesState.isAllDefaultsSynced}
                activeBranchId={effectiveBranchId}
                onSelectActiveBranch={(id) => setSelectedBranchId(id)}
                shopContact={shopContact}
                repairJobs={shopData.repairJobs}
                products={shopData.products}
                invoices={shopData.invoices}
                expenses={shopData.expenses}
                allAdmins={allAdmins}
              />
            ) : (
              renderPermissionRestricted('Branch Management')
            ))}

          {/* SECTION: REPAIR JOB CARDS */}
          {section === 'jobCards' &&
            firebaseUser &&
            (activePermissions.manageJobCards ? (
              <JobCardsModule
                user={firebaseUser}
                repairJobs={branchScoped.repairJobs}
                customers={shopData.customers}
                canEdit={activePermissions.manageJobCards}
                branches={branches}
                activeBranchId={effectiveBranchId}
                lockedBranchId={lockedBranchId}
              />
            ) : (
              renderPermissionRestricted('Repair Job Cards')
            ))}

          {/* SECTION: CUSTOMERS */}
          {section === 'customers' &&
            firebaseUser &&
            (activePermissions.manageCustomers ||
            activePermissions.manageJobCards ||
            activePermissions.manageBilling ? (
              <CustomersModule
                user={firebaseUser}
                customers={shopData.customers}
                repairJobs={branchScoped.repairJobs}
                invoices={branchScoped.invoices}
                canEdit={activePermissions.manageCustomers}
                canSettleBills={activePermissions.manageBilling}
              />
            ) : (
              renderPermissionRestricted('Customer Directory')
            ))}

          {/* SECTION: STOCK */}
          {section === 'stock' &&
            firebaseUser &&
            (activePermissions.manageStock || activePermissions.manageBilling ? (
              <StockModule
                user={firebaseUser}
                actorName={actorName}
                products={branchScoped.products}
                modelGroups={shopData.modelGroups}
                stockMovements={branchScoped.stockMovements}
                purchases={branchScoped.purchases}
                canEdit={activePermissions.manageStock}
                canViewRates={isOwner || activePermissions.manageStock || activePermissions.viewReports}
                branches={branches}
                activeBranchId={effectiveBranchId}
                lockedBranchId={lockedBranchId}
              />
            ) : (
              renderPermissionRestricted('Stock Management')
            ))}

          {/* SECTION: SUPPLIERS */}
          {section === 'suppliers' &&
            firebaseUser &&
            (activePermissions.manageStock ? (
              <SuppliersModule
                user={firebaseUser}
                suppliers={shopData.suppliers}
                purchases={branchScoped.purchases}
                canEdit={activePermissions.manageStock}
              />
            ) : (
              renderPermissionRestricted('Supplier Management')
            ))}

          {/* SECTION: PURCHASES */}
          {section === 'purchases' &&
            firebaseUser &&
            (activePermissions.manageStock ? (
              <PurchasesModule
                user={firebaseUser}
                actorName={actorName}
                suppliers={shopData.suppliers}
                products={shopData.products}
                purchases={branchScoped.purchases}
                canEdit={activePermissions.manageStock}
                branches={branches}
                activeBranchId={effectiveBranchId}
                lockedBranchId={lockedBranchId}
              />
            ) : (
              renderPermissionRestricted('Purchase Management')
            ))}

          {/* SECTION: PRIVATE SERVICE RATES */}
          {section === 'servicePrices' &&
            firebaseUser &&
            (activePermissions.manageJobCards || activePermissions.manageBilling ? (
              <ServicePricesModule
                user={firebaseUser}
                servicePrices={shopData.servicePrices}
                canEdit={
                  activePermissions.manageJobCards || activePermissions.manageBilling
                }
              />
            ) : (
              renderPermissionRestricted('Private Service Rates')
            ))}

          {/* SECTION: BILLING & WHATSAPP */}
          {section === 'billing' &&
            firebaseUser &&
            (activePermissions.manageBilling || activePermissions.manageCustomers ? (
              <BillingModule
                user={firebaseUser}
                actorName={actorName}
                shopName={shopTitle}
                shopContact={shopContact}
                customers={shopData.customers}
                products={shopData.products}
                servicePrices={shopData.servicePrices}
                invoices={branchScoped.invoices}
                canEdit={activePermissions.manageBilling}
                canSaveToInventory={isOwner || activePermissions.manageStock}
                canAllowNegativeStock={isOwner || activePermissions.manageStock}
                branches={branches}
                activeBranchId={effectiveBranchId}
                lockedBranchId={lockedBranchId}
              />
            ) : (
              renderPermissionRestricted('POS Billing')
            ))}

          {/* SECTION: REPORTS & ANALYTICS */}
          {section === 'reports' &&
            firebaseUser &&
            (isOwner || activePermissions.viewReports ? (
              <ReportsModule
                user={firebaseUser}
                actorName={actorName}
                shopName={shopTitle}
                invoices={shopData.invoices}
                expenses={shopData.expenses}
                products={shopData.products}
                purchases={shopData.purchases}
                suppliers={shopData.suppliers}
                customers={shopData.customers}
                repairJobs={shopData.repairJobs}
                canAddExpense={isOwner || activePermissions.viewReports || activePermissions.manageBilling}
                lang={lang}
                branches={branches}
                activeBranchId={effectiveBranchId}
                lockedBranchId={lockedBranchId}
              />
            ) : (
              renderPermissionRestricted('Reports & Analytics')
            ))}

          {/* SECTION: ADVERTISEMENTS & WEBSITE ENQUIRIES */}
          {section === 'advertisements' && firebaseUser && (
            <AdvertisementsModule
              user={firebaseUser}
              advertisements={shopData.advertisements}
              repairEnquiries={shopData.repairEnquiries}
              shopContact={shopContact}
              lang={lang}
            />
          )}

          {/* SECTION: OWNER BACKUP & RESTORE */}
          {section === 'backup' && firebaseUser && (
            <BackupRestoreModule
              user={firebaseUser}
              isOwner={isOwner}
              shopName={shopTitle}
              backups={shopData.backups}
              backupPolicy={shopData.backupPolicy}
              lang={lang}
            />
          )}

          {/* SECTION: ADMIN APPROVALS (Phase 1 Preserved) */}
          {section === 'approvals' && (
            <div className="space-y-6">
              {!isOwner ? (
                <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <h1 className="text-lg font-bold text-slate-900">
                        Owner-Only Admin Management
                      </h1>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed max-w-2xl">
                        Approving, rejecting, revoking, and modifying Admin permissions is
                        strictly enforced by Firestore Security Rules for the Shop Owner only.
                        Your Admin approval status is{' '}
                        <span className="font-semibold text-emerald-700">
                          {approvalLabel}
                        </span>
                        .
                      </p>
                      <div className="mt-5 divide-y divide-slate-100 border border-slate-200 rounded-xl">
                        {PERMISSION_DEFINITIONS.map((perm) => (
                          <div
                            key={perm.key}
                            className="p-3.5 flex items-center justify-between gap-4 text-xs"
                          >
                            <span className="font-semibold text-slate-800">
                              {perm.label}
                            </span>
                            <span
                              className={
                                activePermissions[perm.key]
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-slate-400'
                              }
                            >
                              {activePermissions[perm.key] ? 'Enabled' : 'Restricted'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                          Admin Approvals &amp; Permissions
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                          Approve Google-authenticated staff as permanent Admins or revoke access anytime.
                        </p>
                      </div>
                      <span className="text-xs font-medium text-slate-600 tabular-nums">
                        {counts.total} {counts.total === 1 ? 'account' : 'accounts'} registered
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
                        {(
                          [
                            { id: 'all', label: `All (${counts.total})` },
                            { id: 'pending', label: `Pending (${counts.pending})` },
                            { id: 'approved', label: `Approved (${counts.approved})` },
                            { id: 'inactive', label: `Revoked (${counts.inactive})` },
                          ] as { id: ApprovalFilter; label: string }[]
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setFilter(tab.id)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors tabular-nums cursor-pointer ${
                              filter === tab.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full sm:w-64">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search name or email..."
                          className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900"
                        />
                      </div>
                    </div>

                    {actionError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                      >
                        {actionError}
                      </div>
                    )}
                  </div>

                  {filteredUsers.length === 0 ? (
                    <div className="p-10 text-center">
                      <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                      <p className="text-sm font-semibold text-slate-900">
                        No matching accounts in this view
                      </p>
                      <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                        When another staff member signs in with Google, their account automatically
                        appears here under Pending for your approval.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {filteredUsers.map((account) => {
                        const adminRec = adminByUid.get(account.uid);
                        const isBusy = actionBusyUid === account.uid;
                        const isConfirming = confirmAction?.uid === account.uid;

                        return (
                          <div
                            key={account.uid}
                            className="p-4 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                          >
                            <div className="flex items-start gap-3.5 min-w-0">
                              <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 font-semibold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                                {account.photoURL ? (
                                  <img
                                    src={account.photoURL}
                                    alt={account.displayName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  account.displayName.charAt(0).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {account.displayName}
                                  </p>
                                  <StatusLabel status={account.approvalStatus} />
                                  {adminRec && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-blue-200 bg-blue-50 text-blue-700 text-[11px] font-semibold">
                                      <Store className="w-3 h-3" />
                                      <span>
                                        {!adminRec.branchId || adminRec.branchId === ALL_BRANCHES_ID
                                          ? 'All Branches'
                                          : branchNameById.get(adminRec.branchId) || adminRec.branchId}
                                      </span>
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                  <span className="font-mono text-slate-700 truncate">
                                    {account.email}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="capitalize">Role: {account.role}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    Updated {formatTimestamp(account.updatedAt)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {isConfirming ? (
                                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl p-1.5">
                                  <span className="text-xs font-medium text-red-800 px-2">
                                    Confirm {confirmAction.type}?
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleConfirmRejectOrRevoke(
                                        account,
                                        confirmAction.type
                                      )
                                    }
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                                  >
                                    {isBusy ? 'Processing...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmAction(null)}
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <>
                                  {account.approvalStatus !== 'approved' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setModalTarget({
                                          mode: 'approve',
                                          user: account,
                                          existingAdmin: adminRec,
                                        })
                                      }
                                      className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                    >
                                      <UserCheck className="w-4 h-4" />
                                      <span>
                                        {account.approvalStatus === 'revoked' ||
                                        account.approvalStatus === 'rejected'
                                          ? 'Re-Approve Admin'
                                          : 'Approve Admin'}
                                      </span>
                                    </button>
                                  )}

                                  {account.approvalStatus === 'pending' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setConfirmAction({
                                          uid: account.uid,
                                          type: 'reject',
                                        })
                                      }
                                      className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                    >
                                      <XCircle className="w-4 h-4" />
                                      <span>Reject</span>
                                    </button>
                                  )}

                                  {account.approvalStatus === 'approved' && adminRec && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setModalTarget({
                                            mode: 'edit',
                                            admin: adminRec,
                                          })
                                        }
                                        className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                      >
                                        <SlidersHorizontal className="w-4 h-4" />
                                        <span>Permissions</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setConfirmAction({
                                            uid: account.uid,
                                            type: 'revoke',
                                          })
                                        }
                                        className="min-h-[44px] px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                                      >
                                        <UserMinus className="w-4 h-4" />
                                        <span>Revoke</span>
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* SECTION: SECURITY & AUDIT LOG */}
          {section === 'security' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <h1 className="text-lg font-bold text-slate-900">
                      Session &amp; Security Architecture
                    </h1>
                    <p className="text-xs text-slate-500">
                      Firebase Authentication + Server-Side Firestore Security Rules
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Authentication Provider</p>
                    <p className="font-semibold text-slate-900">
                      Google Sign-In (Verified)
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">User Identifier</p>
                    <p className="font-mono text-xs text-slate-900 truncate">
                      {firebaseUser?.uid}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Owner Initialization</p>
                    <p className="font-semibold text-slate-900">
                      {systemOwner?.initialized ? 'Initialized' : 'Pending'}
                    </p>
                  </div>
                </div>
              </section>

              {isOwner && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Shop &amp; Role Audit Log
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Immutable Firestore record of role approvals, stock changes, purchases, and invoices.
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      Last {auditLogs.length} events
                    </span>
                  </div>

                  {auditLogs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      No audit events recorded yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {auditLogs.map((log) => (
                        <div
                          key={log.id}
                          className="px-5 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">{log.summary}</p>
                            <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
                              {log.action} · {log.actorEmail}
                            </p>
                          </div>
                          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                            {formatTimestamp(log.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (56px, strictly < 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 no-print"
      >
        {(
          [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'jobCards', label: 'Jobs', icon: ClipboardList },
            { id: 'stock', label: 'Stock', icon: Package },
            { id: 'billing', label: 'Billing', icon: Receipt },
          ] as { id: DashboardSection; label: string; icon: typeof LayoutDashboard }[]
        ).map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSection(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Mobile All-Modules Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-72 bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display font-bold text-sm text-slate-900">
                All Modules
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems
                .filter((i) => i.enabled)
                .map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSection(item.id)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between gap-2 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-bold tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
            <div className="p-4 border-t border-slate-200 space-y-2.5">
              <p className="text-xs text-slate-600 truncate font-mono">
                {firebaseUser?.email}
              </p>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCustomerSite();
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Globe className="w-4 h-4 text-emerald-700" />
                <span>{tShort(lang, UI_LABELS.customerWebsite)}</span>
              </button>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{tShort(lang, UI_LABELS.signOut)}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permissions Modal for Approve / Edit */}
      {modalTarget && firebaseUser && (
        <PermissionsModal
          title={
            modalTarget.mode === 'approve'
              ? `Approve ${modalTarget.user.displayName}`
              : `Permissions · ${modalTarget.admin.displayName}`
          }
          subtitle={
            modalTarget.mode === 'approve'
              ? modalTarget.user.email
              : modalTarget.admin.email
          }
          confirmLabel={
            modalTarget.mode === 'approve'
              ? 'Approve Admin Access'
              : 'Save Permissions'
          }
          initialPermissions={
            modalTarget.mode === 'approve'
              ? modalTarget.existingAdmin?.permissions ?? DEFAULT_ADMIN_PERMISSIONS
              : modalTarget.admin.permissions
          }
          initialBranchId={
            modalTarget.mode === 'approve'
              ? modalTarget.existingAdmin?.branchId ?? ALL_BRANCHES_ID
              : modalTarget.admin.branchId ?? ALL_BRANCHES_ID
          }
          branches={branches}
          onConfirm={async (perms, assignedBranchId) => {
            if (modalTarget.mode === 'approve') {
              await approveAdminAccount(
                firebaseUser,
                modalTarget.user,
                perms,
                Boolean(modalTarget.existingAdmin),
                assignedBranchId
              );
            } else {
              await updateAdminPermissions(
                firebaseUser,
                modalTarget.admin,
                perms,
                assignedBranchId
              );
            }
          }}
          onClose={() => setModalTarget(null)}
        />
      )}
    </div>
  );
}
