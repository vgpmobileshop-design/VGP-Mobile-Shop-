import {
  Building2,
  CheckCircle2,
  CloudUpload,
  Edit3,
  ExternalLink,
  MessageCircle,
  Plus,
  Save,
  Users,
  X,
} from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ensureDefaultBranches,
  saveBranch,
} from '../../services/posEnterpriseService';
import {
  type AdminRecord,
  ALL_BRANCHES_ID,
  type BranchRecord,
  DEFAULT_BRANCH_ID,
  type ExpenseRecord,
  type InvoiceRecord,
  type ProductRecord,
  type RepairJobRecord,
  SHOP_CALL_NUMBER,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
} from '../../types/pos';
import { buildWhatsAppUrl, formatCurrency } from '../../utils/invoiceUtils';

interface BranchesModuleProps {
  user: User;
  isOwner: boolean;
  branches: BranchRecord[];
  firestoreBranchIds: Set<string>;
  isAllDefaultsSynced: boolean;
  activeBranchId: string;
  onSelectActiveBranch: (branchId: string) => void;
  shopContact: ShopContactInfo;
  repairJobs: RepairJobRecord[];
  products: ProductRecord[];
  invoices: InvoiceRecord[];
  expenses: ExpenseRecord[];
  allAdmins: AdminRecord[];
}

export function BranchesModule({
  user,
  isOwner,
  branches,
  firestoreBranchIds,
  isAllDefaultsSynced,
  activeBranchId,
  onSelectActiveBranch,
  shopContact,
  repairJobs,
  products,
  invoices,
  expenses,
  allAdmins,
}: BranchesModuleProps) {
  const [editingBranch, setEditingBranch] = useState<BranchRecord | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  const [branchIdInput, setBranchIdInput] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [callNumber, setCallNumber] = useState(
    shopContact.callNumber || SHOP_CALL_NUMBER
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER
  );
  const [sortOrder, setSortOrder] = useState('1');
  const [isActive, setIsActive] = useState(true);

  const [busy, setBusy] = useState(false);
  const [syncingDefaults, setSyncingDefaults] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const branchMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        activeJobs: number;
        totalJobs: number;
        stockSkus: number;
        stockUnits: number;
        revenue: number;
        expensesTotal: number;
        profitEstimate: number;
        staffCount: number;
      }
    >();

    for (const b of branches) {
      map.set(b.id, {
        activeJobs: 0,
        totalJobs: 0,
        stockSkus: 0,
        stockUnits: 0,
        revenue: 0,
        expensesTotal: 0,
        profitEstimate: 0,
        staffCount: 0,
      });
    }

    const resolveBucket = (rawBranchId?: string) => {
      const id = rawBranchId || DEFAULT_BRANCH_ID;
      return map.get(id);
    };

    for (const job of repairJobs) {
      const bucket = resolveBucket(job.branchId);
      if (!bucket) continue;
      bucket.totalJobs += 1;
      if (job.status !== 'Delivered') bucket.activeJobs += 1;
    }

    const costByProductId = new Map<string, number>();
    for (const prod of products) {
      costByProductId.set(prod.id, prod.latestPurchaseRate || 0);
      const bucket = resolveBucket(prod.branchId);
      if (!bucket) continue;
      bucket.stockSkus += 1;
      bucket.stockUnits += prod.quantity || 0;
    }

    for (const inv of invoices) {
      const bucket = resolveBucket(inv.branchId);
      if (!bucket) continue;
      bucket.revenue += inv.finalAmount || 0;
      let cogs = 0;
      for (const item of inv.items ?? []) {
        if (item.itemType === 'product') {
          cogs += (item.quantity || 0) * (costByProductId.get(item.refId) ?? 0);
        }
      }
      bucket.profitEstimate += (inv.finalAmount || 0) - cogs;
    }

    for (const exp of expenses) {
      if (!exp.branchId) continue;
      const bucket = map.get(exp.branchId);
      if (!bucket) continue;
      bucket.expensesTotal += exp.amount || 0;
      bucket.profitEstimate -= exp.amount || 0;
    }

    for (const admin of allAdmins) {
      if (admin.status !== 'approved') continue;
      if (!admin.branchId || admin.branchId === ALL_BRANCHES_ID) {
        for (const bucket of map.values()) {
          bucket.staffCount += 1;
        }
      } else {
        const bucket = map.get(admin.branchId);
        if (bucket) bucket.staffCount += 1;
      }
    }

    return map;
  }, [branches, repairJobs, products, invoices, expenses, allAdmins]);

  const openEditBranch = (branch: BranchRecord) => {
    setCreatingNew(false);
    setEditingBranch(branch);
    setBranchIdInput(branch.id);
    setCode(branch.code);
    setName(branch.name);
    setAddress(branch.address);
    setGoogleMapsUrl(branch.googleMapsUrl);
    setCallNumber(branch.callNumber || shopContact.callNumber || SHOP_CALL_NUMBER);
    setWhatsappNumber(
      branch.whatsappNumber || shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER
    );
    setSortOrder(String(branch.sortOrder ?? 1));
    setIsActive(branch.isActive !== false);
    setStatusMessage(null);
  };

  const openCreateBranch = () => {
    setEditingBranch(null);
    setCreatingNew(true);
    setBranchIdInput('');
    setCode('');
    setName('VGP MOBILE SHOP – ');
    setAddress('');
    setGoogleMapsUrl('https://maps.app.goo.gl/');
    setCallNumber(shopContact.callNumber || SHOP_CALL_NUMBER);
    setWhatsappNumber(shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER);
    setSortOrder(String(branches.length + 1));
    setIsActive(true);
    setStatusMessage(null);
  };

  const closeEditor = () => {
    setEditingBranch(null);
    setCreatingNew(false);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const targetId = creatingNew ? branchIdInput : editingBranch?.id || '';
      const exists = firestoreBranchIds.has(targetId.trim().toLowerCase());
      const saved = await saveBranch(
        user,
        targetId,
        {
          code,
          name,
          address,
          googleMapsUrl,
          callNumber,
          whatsappNumber,
          sortOrder: Number(sortOrder) || 1,
          isActive,
        },
        exists
      );
      setStatusMessage({
        type: 'success',
        text: `Saved branch "${saved.name}" to Firebase. Website & POS updated immediately.`,
      });
      closeEditor();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save branch record.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncDefaults = async () => {
    if (syncingDefaults) return;
    setSyncingDefaults(true);
    setStatusMessage(null);
    try {
      const added = await ensureDefaultBranches(user);
      setStatusMessage({
        type: 'success',
        text:
          added > 0
            ? `Synced ${added} branch location(s) to Firebase.`
            : 'All default branches are already saved in Firebase.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to sync default branches.',
      });
    } finally {
      setSyncingDefaults(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Multi-Branch Operations
            </p>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5">
              Shop Branches &amp; Locations
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Manage branch names, addresses, Google Maps links, and view branch-wise jobs,
              inventory, and revenue without mixing records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isAllDefaultsSynced && (
              <button
                type="button"
                onClick={() => void handleSyncDefaults()}
                disabled={syncingDefaults}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                <span>
                  {syncingDefaults ? 'Syncing...' : 'Sync Default Branches'}
                </span>
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={openCreateBranch}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Branch</span>
              </button>
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            role={statusMessage.type === 'error' ? 'alert' : 'status'}
            className={`mt-4 rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
              statusMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Branch Editor Modal / Panel */}
        {(editingBranch || creatingNew) && (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/40 p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-blue-700" />
                <h2 className="text-base font-bold text-slate-900">
                  {creatingNew
                    ? 'Add New Shop Branch'
                    : `Edit Branch · ${editingBranch?.code}`}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {creatingNew && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Branch ID (URL slug) *
                  </label>
                  <input
                    type="text"
                    required
                    value={branchIdInput}
                    onChange={(e) => setBranchIdInput(e.target.value)}
                    placeholder="e.g. krishnagiri"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Short Code *
                </label>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="PAYUR"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm uppercase font-semibold"
                />
              </div>

              <div className={creatingNew ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Branch Shop Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Branch Address *
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Google Maps Location Link (https://...) *
                </label>
                <input
                  type="url"
                  required
                  maxLength={500}
                  value={googleMapsUrl}
                  onChange={(e) => setGoogleMapsUrl(e.target.value)}
                  placeholder="https://maps.app.goo.gl/..."
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Call Number (tel:) *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={20}
                  value={callNumber}
                  onChange={(e) => setCallNumber(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  WhatsApp Number *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={20}
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Display Order
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                <span>Show this branch on Customer Website &amp; POS selectors</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{busy ? 'Saving...' : 'Save Branch'}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Branch Cards Grid */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {branches.map((branch) => {
            const stats = branchMetrics.get(branch.id) ?? {
              activeJobs: 0,
              totalJobs: 0,
              stockSkus: 0,
              stockUnits: 0,
              revenue: 0,
              expensesTotal: 0,
              profitEstimate: 0,
              staffCount: 0,
            };
            const isSelected = activeBranchId === branch.id;
            const isSynced = firestoreBranchIds.has(branch.id);
            const bCall = branch.callNumber || shopContact.callNumber || SHOP_CALL_NUMBER;
            const bWa =
              branch.whatsappNumber || shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER;

            return (
              <article
                key={branch.id}
                className={`rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors ${
                  isSelected
                    ? 'border-blue-500 bg-blue-50/20'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                            {branch.code}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                              branch.isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {branch.isActive ? 'Active' : 'Hidden'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {isSynced ? 'Synced in Firebase' : 'Default Preview'}
                          </span>
                        </div>
                        <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                          {branch.name}
                        </h2>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditBranch(branch)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
                    {branch.address}
                  </p>

                  {/* Branch-wise Live Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Active Jobs</p>
                      <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                        {stats.activeJobs}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          / {stats.totalJobs}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Branch Stock</p>
                      <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                        {stats.stockUnits}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({stats.stockSkus} SKUs)
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Branch Sales</p>
                      <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                        {formatCurrency(stats.revenue)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">Est. Profit</p>
                      <p
                        className={`text-base font-bold tabular-nums mt-0.5 ${
                          stats.profitEstimate >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {formatCurrency(stats.profitEstimate)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={branch.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Maps Link</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                    <a
                      href={buildWhatsAppUrl(bWa, `Hello ${branch.name}!`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp: {bWa}</span>
                    </a>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {stats.staffCount} staff
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectActiveBranch(isSelected ? ALL_BRANCHES_ID : branch.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-700 text-white'
                          : 'border border-slate-300 bg-white hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      {isSelected ? 'Filtered Active (Clear)' : `Filter POS to ${branch.code}`}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
