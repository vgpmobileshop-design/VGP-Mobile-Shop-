import type { User } from 'firebase/auth';
import { Edit3, Lock, Plus, Search, Wrench, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  saveServicePrice,
  type ServicePriceInput,
} from '../../services/posShopService';
import type { ServicePriceRecord } from '../../types/pos';
import { formatCurrency } from '../../utils/invoiceUtils';

interface ServicePricesModuleProps {
  user: User;
  servicePrices: ServicePriceRecord[];
  canEdit: boolean;
}

const EMPTY_RATE: ServicePriceInput = {
  brand: '',
  model: '',
  displayGrade: 'Original / OEM',
  displayPrice: 0,
  batteryPrice: 0,
  chargingPortPrice: 0,
  speakerPrice: 0,
  motherboardPrice: 0,
  warrantyPeriod: '3 Months',
  labourCharge: 0,
  notes: '',
};

export function ServicePricesModule({
  user,
  servicePrices,
  canEdit,
}: ServicePricesModuleProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServicePriceRecord | null>(null);
  const [form, setForm] = useState<ServicePriceInput>(EMPTY_RATE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return servicePrices;
    return servicePrices.filter(
      (s) =>
        s.brand.toLowerCase().includes(q) ||
        s.model.toLowerCase().includes(q) ||
        s.displayGrade.toLowerCase().includes(q)
    );
  }, [servicePrices, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_RATE);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (rec: ServicePriceRecord) => {
    setEditing(rec);
    setForm({
      brand: rec.brand,
      model: rec.model,
      displayGrade: rec.displayGrade,
      displayPrice: rec.displayPrice,
      batteryPrice: rec.batteryPrice,
      chargingPortPrice: rec.chargingPortPrice,
      speakerPrice: rec.speakerPrice,
      motherboardPrice: rec.motherboardPrice,
      warrantyPeriod: rec.warrantyPeriod,
      labourCharge: rec.labourCharge,
      notes: rec.notes,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      await saveServicePrice(user, form, editing ?? undefined);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save service rate.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Private Service Price Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Internal repair rate cards by brand, model, and display grade. Strictly private to Owner &amp; approved Admins.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Service Rate</span>
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex items-center gap-2.5 text-xs text-slate-600">
        <Lock className="w-4 h-4 text-slate-500 shrink-0" />
        <span>
          Internal rates and labour charges are protected by Firestore Security Rules and are never
          exposed to public customer pages.
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brand, model, or display grade..."
            className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <Wrench className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-900">
            No service rate cards added yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Add brand &amp; model repair pricing for displays, batteries, charging ports, speakers, and motherboards.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((rec) => (
            <article
              key={rec.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">
                    {rec.displayGrade} · Warranty: {rec.warrantyPeriod}
                  </p>
                  <h2 className="text-base font-bold text-slate-900 mt-0.5">
                    {rec.brand} {rec.model}
                  </h2>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEdit(rec)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Display</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(rec.displayPrice)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Battery</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(rec.batteryPrice)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Charging Port</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(rec.chargingPortPrice)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Speaker</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(rec.speakerPrice)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Motherboard</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(rec.motherboardPrice)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Labour Charge</p>
                  <p className="font-bold text-blue-700 tabular-nums mt-0.5">
                    {formatCurrency(rec.labourCharge)}
                  </p>
                </div>
              </div>

              {rec.notes && (
                <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                  {rec.notes}
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? `Edit Rates · ${editing.brand} ${editing.model}` : 'New Private Service Rate'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.brand}
                    onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                    placeholder="e.g. Vivo"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Model *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={form.model}
                    onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                    placeholder="e.g. Y20 / Y20s"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Grade *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={form.displayGrade}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, displayGrade: e.target.value }))
                    }
                    placeholder="e.g. OG / Incell / AMOLED"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Display Rate (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.displayPrice}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, displayPrice: Number(e.target.value) || 0 }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Battery Rate (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.batteryPrice}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, batteryPrice: Number(e.target.value) || 0 }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Charging Port (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.chargingPortPrice}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        chargingPortPrice: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Speaker (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.speakerPrice}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, speakerPrice: Number(e.target.value) || 0 }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Motherboard (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.motherboardPrice}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        motherboardPrice: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Labour Charge (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.labourCharge}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, labourCharge: Number(e.target.value) || 0 }))
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Warranty Period *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.warrantyPeriod}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, warrantyPeriod: e.target.value }))
                    }
                    placeholder="e.g. 3 Months / 6 Months"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Notes
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Optional internal notes"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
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
                {saving ? 'Saving...' : 'Save Service Rates'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
