import type { User } from 'firebase/auth';
import {
  Building2,
  Edit3,
  IndianRupee,
  Plus,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  createSupplier,
  recordSupplierPayment,
  type SupplierInput,
  updateSupplier,
} from '../../services/posShopService';
import type { PurchaseRecord, SupplierRecord } from '../../types/pos';
import { formatCurrency } from '../../utils/invoiceUtils';

interface SuppliersModuleProps {
  user: User;
  suppliers: SupplierRecord[];
  purchases: PurchaseRecord[];
  canEdit: boolean;
}

const EMPTY_SUPPLIER: SupplierInput = {
  name: '',
  phone: '',
  whatsappNumber: '',
  address: '',
  notes: '',
};

export function SuppliersModule({
  user,
  suppliers,
  purchases,
  canEdit,
}: SuppliersModuleProps) {
  const [search, setSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingSupplier, setEditingSupplier] = useState<SupplierRecord | null>(null);
  const [form, setForm] = useState<SupplierInput>(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [payModalSupplier, setPayModalSupplier] = useState<SupplierRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === selectedId) ?? filteredSuppliers[0] ?? null,
    [suppliers, selectedId, filteredSuppliers]
  );

  const supplierPurchases = useMemo(() => {
    if (!selectedSupplier) return [];
    const list = purchases.filter((p) => p.supplierId === selectedSupplier.id);
    const pq = productSearch.trim().toLowerCase();
    if (!pq) return list;
    return list.filter((p) =>
      p.items.some(
        (item) =>
          item.productName.toLowerCase().includes(pq) ||
          item.brand.toLowerCase().includes(pq) ||
          item.model.toLowerCase().includes(pq)
      )
    );
  }, [purchases, selectedSupplier, productSearch]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      if (modalMode === 'create') {
        await createSupplier(user, form);
      } else if (modalMode === 'edit' && editingSupplier) {
        await updateSupplier(user, editingSupplier.id, form);
      }
      setModalMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalSupplier || paying) return;
    setPayError(null);
    setPaying(true);
    try {
      await recordSupplierPayment(user, payModalSupplier, Number(payAmount) || 0);
      setPayModalSupplier(null);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Supplier Management</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track multiple vendors, supplier-wise product rates, purchases, and pending payables.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_SUPPLIER);
              setEditingSupplier(null);
              setError(null);
              setModalMode('create');
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Supplier</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Supplier List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search supplier name or phone..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
              />
            </div>
          </div>

          {filteredSuppliers.length === 0 ? (
            <div className="p-8 text-center">
              <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">No suppliers found</p>
              <p className="text-xs text-slate-500 mt-1">
                Add suppliers to compare purchase rates and manage vendor balances.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {filteredSuppliers.map((s) => {
                const active = selectedSupplier?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    className={`w-full text-left p-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {s.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                        {s.phone}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {s.purchaseCount} purchases
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(s.totalPurchases)}
                      </p>
                      <p
                        className={`text-xs font-semibold tabular-nums ${
                          s.pendingPayment > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {s.pendingPayment > 0
                          ? `Due ${formatCurrency(s.pendingPayment)}`
                          : 'Paid'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Supplier Details & Supplier-wise Product Search */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          {!selectedSupplier ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select a supplier to inspect purchase history, pending balances, and product rates.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900 truncate">
                    {selectedSupplier.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="font-mono">
                      Phone: {selectedSupplier.phone}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      WhatsApp: {selectedSupplier.whatsappNumber}
                    </span>
                  </div>
                  {selectedSupplier.address && (
                    <p className="text-xs text-slate-500 mt-1.5">{selectedSupplier.address}</p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {selectedSupplier.pendingPayment > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayModalSupplier(selectedSupplier);
                          setPayAmount(String(selectedSupplier.pendingPayment));
                          setPayError(null);
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        <span>Record Payment</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setForm({
                          name: selectedSupplier.name,
                          phone: selectedSupplier.phone,
                          whatsappNumber: selectedSupplier.whatsappNumber,
                          address: selectedSupplier.address,
                          notes: selectedSupplier.notes,
                        });
                        setEditingSupplier(selectedSupplier);
                        setError(null);
                        setModalMode('edit');
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-4 pb-5 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Total Purchases</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(selectedSupplier.totalPurchases)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Pending Payment</p>
                  <p
                    className={`text-base font-bold tabular-nums mt-0.5 ${
                      selectedSupplier.pendingPayment > 0
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(selectedSupplier.pendingPayment)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Purchase Bills</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                    {selectedSupplier.purchaseCount}
                  </p>
                </div>
              </div>

              {/* Supplier-wise Product Search */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-slate-500" />
                    <span>Supplier Purchase History</span>
                  </h3>
                  <div className="relative w-full sm:w-60">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search supplier product..."
                      className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                    />
                  </div>
                </div>

                {supplierPurchases.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No matching purchases recorded for this supplier.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {supplierPurchases.map((p) => (
                      <div key={p.id} className="p-3.5 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {p.invoiceNumber} · {p.purchaseDate}
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatCurrency(p.totalAmount)} ({p.paymentStatus})
                          </span>
                        </div>
                        <div className="space-y-1 text-slate-600">
                          {p.items.map((item, idx) => (
                            <div
                              key={`${p.id}-${idx}`}
                              className="flex items-center justify-between gap-2"
                            >
                              <span>
                                {item.productName} ({item.brand} {item.model}) × {item.quantity}
                              </span>
                              <span className="font-mono text-slate-800 tabular-nums">
                                Rate: {formatCurrency(item.purchaseRate)}
                              </span>
                            </div>
                          ))}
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

      {/* Add/Edit Supplier Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {modalMode === 'create' ? 'Add Supplier' : 'Edit Supplier'}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Supplier Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Sri Murugan Mobile Spares"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number *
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
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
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
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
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
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Supplier Payment Modal */}
      {payModalSupplier && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRecordPayment}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Record Supplier Payment
              </h2>
              <button
                type="button"
                onClick={() => setPayModalSupplier(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                {payModalSupplier.name} · Pending:{' '}
                <strong className="text-amber-700 tabular-nums">
                  {formatCurrency(payModalSupplier.pendingPayment)}
                </strong>
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Amount (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
              </div>
              {payError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {payError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPayModalSupplier(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paying}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {paying ? 'Recording...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
