import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  ClipboardList,
  Edit3,
  Plus,
  Receipt,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  createCustomer,
  type CustomerInput,
  markInvoicePaid,
  updateCustomer,
} from '../../services/posShopService';
import type {
  CustomerRecord,
  InvoiceRecord,
  PaymentMethod,
  RepairJobRecord,
} from '../../types/pos';
import { formatCurrency, formatTimestamp } from '../../utils/invoiceUtils';

interface CustomersModuleProps {
  user: User;
  customers: CustomerRecord[];
  repairJobs: RepairJobRecord[];
  invoices: InvoiceRecord[];
  canEdit: boolean;
  canSettleBills: boolean;
}

const EMPTY_FORM: CustomerInput = {
  name: '',
  phone: '',
  whatsappNumber: '',
  address: '',
  notes: '',
};

export function CustomersModule({
  user,
  customers,
  repairJobs,
  invoices,
  canEdit,
  canSettleBills,
}: CustomersModuleProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [form, setForm] = useState<CustomerInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settlingInvoiceId, setSettlingInvoiceId] = useState<string | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('Cash');

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.whatsappNumber.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) ?? filteredCustomers[0] ?? null,
    [customers, selectedId, filteredCustomers]
  );

  const customerJobs = useMemo(
    () =>
      selectedCustomer
        ? repairJobs.filter((j) => j.customerId === selectedCustomer.id)
        : [],
    [repairJobs, selectedCustomer]
  );

  const customerInvoices = useMemo(
    () =>
      selectedCustomer
        ? invoices.filter((inv) => inv.customerId === selectedCustomer.id)
        : [],
    [invoices, selectedCustomer]
  );

  const pendingInvoices = useMemo(
    () => customerInvoices.filter((inv) => inv.paymentStatus === 'Pending'),
    [customerInvoices]
  );

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setEditingCustomer(null);
    setError(null);
    setModalMode('create');
  };

  const openEdit = (customer: CustomerRecord) => {
    setForm({
      name: customer.name,
      phone: customer.phone,
      whatsappNumber: customer.whatsappNumber,
      address: customer.address,
      notes: customer.notes,
    });
    setEditingCustomer(customer);
    setError(null);
    setModalMode('edit');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      if (modalMode === 'create') {
        const created = await createCustomer(user, form);
        setSelectedId(created.id);
      } else if (modalMode === 'edit' && editingCustomer) {
        await updateCustomer(user, editingCustomer.id, form);
      }
      setModalMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async (inv: InvoiceRecord) => {
    if (settlingInvoiceId) return;
    setSettlingInvoiceId(inv.id);
    try {
      await markInvoicePaid(user, inv, settleMethod);
    } finally {
      setSettlingInvoiceId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customer Directory</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage customer profiles, repair history, previous bills, and pending balances.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer name or phone..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">No customers found</p>
              <p className="text-xs text-slate-500 mt-1">
                Add your first customer to track repairs and billing.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {filteredCustomers.map((c) => {
                const active = selectedCustomer?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {c.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                        {c.phone}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {c.repairCount} repairs · {c.billCount} bills
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(c.totalSpent)}
                      </p>
                      {c.pendingBalance > 0 ? (
                        <p className="text-xs font-semibold text-amber-700 tabular-nums">
                          Due {formatCurrency(c.pendingBalance)}
                        </p>
                      ) : (
                        <p className="text-xs text-emerald-700">Settled</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail Panel */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          {!selectedCustomer ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select a customer to view repair history, bills, and pending payments.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900 truncate">
                    {selectedCustomer.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="font-mono">
                      Phone: {selectedCustomer.phone}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      WhatsApp: {selectedCustomer.whatsappNumber}
                    </span>
                  </div>
                  {selectedCustomer.address && (
                    <p className="text-xs text-slate-500 mt-1.5">
                      {selectedCustomer.address}
                    </p>
                  )}
                  {selectedCustomer.notes && (
                    <p className="text-xs text-slate-500 mt-1 italic">
                      {selectedCustomer.notes}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEdit(selectedCustomer)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Details</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Total Billed</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(selectedCustomer.totalSpent)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Pending Payment</p>
                  <p
                    className={`text-base font-bold tabular-nums mt-0.5 ${
                      selectedCustomer.pendingBalance > 0
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(selectedCustomer.pendingBalance)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Repair Jobs</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                    {customerJobs.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Invoices</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                    {customerInvoices.length}
                  </p>
                </div>
              </div>

              {/* Pending Payments */}
              {pendingInvoices.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-amber-900">
                      Pending Payments ({pendingInvoices.length})
                    </h3>
                    {canSettleBills && (
                      <select
                        value={settleMethod}
                        onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                        className="text-xs rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-slate-800"
                      >
                        <option value="Cash">Settle via Cash</option>
                        <option value="UPI">Settle via UPI</option>
                        <option value="Card">Settle via Card</option>
                        <option value="Bank Transfer">Settle via Bank Transfer</option>
                      </select>
                    )}
                  </div>
                  <div className="divide-y divide-amber-200/70">
                    {pendingInvoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-semibold text-slate-900 text-xs">
                            {inv.invoiceNumber}
                          </p>
                          <p className="text-xs text-slate-600 tabular-nums">
                            {formatTimestamp(inv.createdAt)} · {formatCurrency(inv.finalAmount)}
                          </p>
                        </div>
                        {canSettleBills && (
                          <button
                            type="button"
                            disabled={settlingInvoiceId === inv.id}
                            onClick={() => void handleMarkPaid(inv)}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {settlingInvoiceId === inv.id ? 'Updating...' : 'Mark Paid'}
                            </span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Repair History */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
                  <ClipboardList className="w-4 h-4 text-slate-500" />
                  <span>Repair History</span>
                </h3>
                {customerJobs.length === 0 ? (
                  <p className="text-xs text-slate-500">No repair job cards recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {customerJobs.map((job) => (
                      <div
                        key={job.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            <span className="font-mono">{job.jobCardNumber}</span> ·{' '}
                            {job.phoneBrand} {job.phoneModel}
                          </p>
                          <p className="text-slate-600 mt-0.5 truncate">{job.complaint}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-medium">
                            {job.status}
                          </span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(job.estimatedCost)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Purchase / Bill History */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
                  <Receipt className="w-4 h-4 text-slate-500" />
                  <span>Purchase &amp; Bill History</span>
                </h3>
                {customerInvoices.length === 0 ? (
                  <p className="text-xs text-slate-500">No invoices generated yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {customerInvoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            <span className="font-mono">{inv.invoiceNumber}</span> ·{' '}
                            {inv.items.map((i) => `${i.name} x${i.quantity}`).join(', ')}
                          </p>
                          <p className="text-slate-500 mt-0.5 tabular-nums">
                            {formatTimestamp(inv.createdAt)} · {inv.paymentMethod}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-md font-medium ${
                              inv.paymentStatus === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {inv.paymentStatus}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatCurrency(inv.finalAmount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Add/Edit Customer Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {modalMode === 'create' ? 'Add New Customer' : 'Edit Customer Details'}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Karthik Raj"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={form.phone}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        phone: e.target.value,
                        whatsappNumber:
                          f.whatsappNumber === f.phone || !f.whatsappNumber
                            ? e.target.value
                            : f.whatsappNumber,
                      }))
                    }
                    placeholder="10-digit mobile number"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    maxLength={20}
                    value={form.whatsappNumber}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, whatsappNumber: e.target.value }))
                    }
                    placeholder="Same as mobile if blank"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Street, area, or city"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional customer notes"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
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
                onClick={() => setModalMode(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Customer'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
