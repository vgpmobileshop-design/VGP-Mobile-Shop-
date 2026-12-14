import type { User } from 'firebase/auth';
import { doc, collection } from 'firebase/firestore';
import {
  ClipboardList,
  Edit3,
  Plus,
  Search,
  Smartphone,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { db } from '../../lib/firebase';
import {
  createCustomer,
  createRepairJob,
  updateRepairJob,
} from '../../services/posShopService';
import {
  ALL_BRANCHES_ID,
  type BranchRecord,
  type CustomerRecord,
  DEFAULT_BRANCH_ID,
  DEFAULT_BRANCHES,
  REPAIR_STATUSES,
  type RepairJobRecord,
  type RepairStatus,
} from '../../types/pos';
import { formatCurrency, formatTimestamp } from '../../utils/invoiceUtils';

interface JobCardsModuleProps {
  user: User;
  repairJobs: RepairJobRecord[];
  customers: CustomerRecord[];
  canEdit: boolean;
  branches?: BranchRecord[];
  activeBranchId?: string;
  lockedBranchId?: string;
}

const STATUS_STYLE: Record<RepairStatus, string> = {
  Received: 'bg-slate-100 text-slate-800 border-slate-200',
  Checking: 'bg-blue-50 text-blue-800 border-blue-200',
  'Waiting for Parts': 'bg-amber-50 text-amber-800 border-amber-200',
  Repairing: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Delivered: 'bg-slate-900 text-white border-slate-900',
};

export function JobCardsModule({
  user,
  repairJobs,
  customers,
  canEdit,
  branches = DEFAULT_BRANCHES,
  activeBranchId = ALL_BRANCHES_ID,
  lockedBranchId,
}: JobCardsModuleProps) {
  const branchList = branches.length > 0 ? branches : DEFAULT_BRANCHES;
  const defaultBranchId =
    lockedBranchId ||
    (activeBranchId && activeBranchId !== ALL_BRANCHES_ID
      ? activeBranchId
      : branchList[0]?.id || DEFAULT_BRANCH_ID);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | RepairStatus>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<RepairJobRecord | null>(null);
  const [submissionKey, setSubmissionKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline quick customer creation inside job card modal
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');

  const [branchId, setBranchId] = useState(defaultBranchId);
  const [customerId, setCustomerId] = useState('');
  const [phoneBrand, setPhoneBrand] = useState('');
  const [phoneModel, setPhoneModel] = useState('');
  const [imei, setImei] = useState('');
  const [complaint, setComplaint] = useState('');
  const [phoneCondition, setPhoneCondition] = useState('Normal physical condition');
  const [repairDescription, setRepairDescription] = useState('');
  const [assignedTechnician, setAssignedTechnician] = useState('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('0');
  const [status, setStatus] = useState<RepairStatus>('Received');

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return repairJobs.filter((job) => {
      if (statusFilter !== 'All' && job.status !== statusFilter) return false;
      if (!q) return true;
      return (
        job.jobCardNumber.toLowerCase().includes(q) ||
        job.customerPhone.toLowerCase().includes(q) ||
        job.customerName.toLowerCase().includes(q) ||
        job.phoneModel.toLowerCase().includes(q) ||
        job.phoneBrand.toLowerCase().includes(q) ||
        (job.branchName || '').toLowerCase().includes(q)
      );
    });
  }, [repairJobs, search, statusFilter]);

  const openCreateModal = () => {
    setEditingJob(null);
    setSubmissionKey(doc(collection(db, 'repairJobs')).id);
    setBranchId(defaultBranchId);
    setCustomerId(customers[0]?.id ?? '');
    setPhoneBrand('');
    setPhoneModel('');
    setImei('');
    setComplaint('');
    setPhoneCondition('Normal physical condition');
    setRepairDescription('');
    setAssignedTechnician('');
    setExpectedDeliveryDate('');
    setEstimatedCost('0');
    setStatus('Received');
    setQuickCustomerOpen(customers.length === 0);
    setQuickCustName('');
    setQuickCustPhone('');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (job: RepairJobRecord) => {
    setEditingJob(job);
    setBranchId(lockedBranchId || job.branchId || defaultBranchId);
    setCustomerId(job.customerId);
    setPhoneBrand(job.phoneBrand);
    setPhoneModel(job.phoneModel);
    setImei(job.imei);
    setComplaint(job.complaint);
    setPhoneCondition(job.phoneCondition);
    setRepairDescription(job.repairDescription);
    setAssignedTechnician(job.assignedTechnician);
    setExpectedDeliveryDate(job.expectedDeliveryDate);
    setEstimatedCost(String(job.estimatedCost));
    setStatus(job.status);
    setQuickCustomerOpen(false);
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);

    const targetBranchId = lockedBranchId || branchId || defaultBranchId;
    const selectedBranch =
      branchList.find((b) => b.id === targetBranchId) ?? branchList[0];

    try {
      if (editingJob) {
        await updateRepairJob(user, editingJob, {
          phoneBrand,
          phoneModel,
          imei,
          complaint,
          phoneCondition,
          repairDescription,
          assignedTechnician,
          expectedDeliveryDate,
          estimatedCost: Number(estimatedCost) || 0,
          status,
          branchId: selectedBranch?.id ?? targetBranchId,
          branchName: selectedBranch?.name,
        });
      } else {
        let resolvedCustomer = customers.find((c) => c.id === customerId);
        if (quickCustomerOpen) {
          resolvedCustomer = await createCustomer(user, {
            name: quickCustName,
            phone: quickCustPhone,
            whatsappNumber: quickCustPhone,
            address: '',
            notes: '',
          });
        }
        if (!resolvedCustomer) {
          throw new Error('Please select or create a customer first.');
        }

        await createRepairJob(
          user,
          {
            customerId: resolvedCustomer.id,
            customerName: resolvedCustomer.name,
            customerPhone: resolvedCustomer.phone,
            phoneBrand,
            phoneModel,
            imei,
            complaint,
            phoneCondition,
            repairDescription,
            assignedTechnician,
            expectedDeliveryDate,
            estimatedCost: Number(estimatedCost) || 0,
            status,
            branchId: selectedBranch?.id ?? targetBranchId,
            branchName: selectedBranch?.name,
          },
          submissionKey
        );
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Job Card.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (job: RepairJobRecord, nextStatus: RepairStatus) => {
    if (job.status === nextStatus) return;
    await updateRepairJob(user, job, { status: nextStatus });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Mobile Repair Job Cards</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track device intake, diagnostics, assigned technicians, and repair completion.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Job Card</span>
          </button>
        )}
      </div>

      {/* Filters & Search */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mobile number, model, or job card #..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            Showing {filteredJobs.length} of {repairJobs.length} jobs
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['All', ...REPAIR_STATUSES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </section>

      {/* Job Cards List */}
      {filteredJobs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <ClipboardList className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-900">No repair job cards found</p>
          <p className="text-xs text-slate-500 mt-1">
            Create a new job card when a customer drops off a mobile phone for repair.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredJobs.map((job) => (
            <article
              key={job.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-semibold text-blue-700">
                        {job.jobCardNumber}
                      </p>
                      <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                        {branchList.find((b) => b.id === (job.branchId || DEFAULT_BRANCH_ID))
                          ?.code ||
                          job.branchName ||
                          'PAYUR'}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900 truncate mt-0.5">
                      {job.phoneBrand} {job.phoneModel}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {job.customerName} · <span className="font-mono">{job.customerPhone}</span>
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 ${
                      STATUS_STYLE[job.status]
                    }`}
                  >
                    {job.status}
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1.5 border-t border-slate-100 pt-3">
                  <p>
                    <span className="font-semibold text-slate-800">Complaint:</span>{' '}
                    {job.complaint}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">Condition:</span>{' '}
                    {job.phoneCondition}
                  </p>
                  {job.repairDescription && (
                    <p>
                      <span className="font-semibold text-slate-800">Repair Plan:</span>{' '}
                      {job.repairDescription}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5" />
                      {job.assignedTechnician}
                    </span>
                    {job.imei && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">IMEI: {job.imei}</span>
                      </>
                    )}
                    {job.expectedDeliveryDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Due: {job.expectedDeliveryDate}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-slate-500">Est. Cost: </span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {formatCurrency(job.estimatedCost)}
                  </span>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatTimestamp(job.createdAt)}
                  </p>
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Update status for ${job.jobCardNumber}`}
                      value={job.status}
                      onChange={(e) =>
                        void handleQuickStatusChange(job, e.target.value as RepairStatus)
                      }
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                    >
                      {REPAIR_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => openEditModal(job)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create/Edit Job Card Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-blue-700" />
                <h2 className="text-base font-bold text-slate-900">
                  {editingJob
                    ? `Edit Job Card · ${editingJob.jobCardNumber}`
                    : 'New Mobile Repair Job Card'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shop Branch *
                </label>
                <select
                  value={lockedBranchId || branchId}
                  disabled={Boolean(lockedBranchId)}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm disabled:bg-slate-100 disabled:text-slate-600"
                >
                  {branchList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              {!editingJob && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Customer Details *
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickCustomerOpen((v) => !v)}
                      className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>
                        {quickCustomerOpen ? 'Select Existing Customer' : 'Quick Add New Customer'}
                      </span>
                    </button>
                  </div>

                  {quickCustomerOpen ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={quickCustName}
                        onChange={(e) => setQuickCustName(e.target.value)}
                        placeholder="Customer Name *"
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                      />
                      <input
                        type="tel"
                        required
                        maxLength={20}
                        value={quickCustPhone}
                        onChange={(e) => setQuickCustPhone(e.target.value)}
                        placeholder="Customer Mobile Number *"
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                      />
                    </div>
                  ) : (
                    <select
                      required
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    >
                      <option value="">Select a customer...</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Brand *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={phoneBrand}
                    onChange={(e) => setPhoneBrand(e.target.value)}
                    placeholder="e.g. Vivo"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Model *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={phoneModel}
                    onChange={(e) => setPhoneModel(e.target.value)}
                    placeholder="e.g. Y20"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    IMEI (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={imei}
                    onChange={(e) => setImei(e.target.value)}
                    placeholder="15-digit IMEI"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer Complaint *
                </label>
                <input
                  type="text"
                  required
                  maxLength={400}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="e.g. Display broken / Not charging"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Condition *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={240}
                    value={phoneCondition}
                    onChange={(e) => setPhoneCondition(e.target.value)}
                    placeholder="e.g. Scratches on back, SIM tray missing"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Technician *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={assignedTechnician}
                    onChange={(e) => setAssignedTechnician(e.target.value)}
                    placeholder="Technician name"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Repair Description
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={repairDescription}
                  onChange={(e) => setRepairDescription(e.target.value)}
                  placeholder="Diagnostics or parts replacement notes"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expected Delivery Date
                  </label>
                  <input
                    type="date"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Estimated Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Repair Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as RepairStatus)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {REPAIR_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {error}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {saving
                  ? 'Saving Job Card...'
                  : editingJob
                    ? 'Update Job Card'
                    : 'Create Job Card'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
