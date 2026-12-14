import type { User } from 'firebase/auth';
import { collection, doc } from 'firebase/firestore';
import {
  CheckCircle2,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../../lib/firebase';
import { recordPurchase } from '../../services/posShopService';
import {
  ALL_BRANCHES_ID,
  type BranchRecord,
  DEFAULT_BRANCH_ID,
  DEFAULT_BRANCHES,
  type ProductRecord,
  type PurchaseRecord,
  type SupplierRecord,
} from '../../types/pos';
import { formatCurrency } from '../../utils/invoiceUtils';

interface PurchasesModuleProps {
  user: User;
  actorName: string;
  suppliers: SupplierRecord[];
  products: ProductRecord[];
  purchases: PurchaseRecord[];
  canEdit: boolean;
  branches?: BranchRecord[];
  activeBranchId?: string;
  lockedBranchId?: string;
}

interface DraftPurchaseRow {
  rowId: string;
  productId: string;
  quantity: string;
  purchaseRate: string;
}

export function PurchasesModule({
  user,
  actorName,
  suppliers,
  products,
  purchases,
  canEdit,
  branches = DEFAULT_BRANCHES,
  activeBranchId = ALL_BRANCHES_ID,
  lockedBranchId,
}: PurchasesModuleProps) {
  const branchList = branches.length > 0 ? branches : DEFAULT_BRANCHES;
  const defaultBranchId =
    lockedBranchId ||
    (activeBranchId && activeBranchId !== ALL_BRANCHES_ID
      ? activeBranchId
      : branchList[0]?.id || DEFAULT_BRANCH_ID);

  const [formBranchId, setFormBranchId] = useState(defaultBranchId);
  const resolvedBranchId = lockedBranchId || formBranchId || defaultBranchId;
  const selectedBranch =
    branchList.find((b) => b.id === resolvedBranchId) ?? branchList[0];

  useEffect(() => {
    if (lockedBranchId) {
      setFormBranchId(lockedBranchId);
    } else if (activeBranchId && activeBranchId !== ALL_BRANCHES_ID) {
      setFormBranchId(activeBranchId);
    }
  }, [lockedBranchId, activeBranchId]);

  const branchProducts = useMemo(
    () =>
      products.filter(
        (p) => (p.branchId || DEFAULT_BRANCH_ID) === resolvedBranchId
      ),
    [products, resolvedBranchId]
  );

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<DraftPurchaseRow[]>([
    {
      rowId: 'row-1',
      productId: branchProducts[0]?.id ?? '',
      quantity: '1',
      purchaseRate: '',
    },
  ]);
  const [submissionKey, setSubmissionKey] = useState(
    () => doc(collection(db, 'purchases')).id
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [historySearch, setHistorySearch] = useState('');

  const productMap = useMemo(() => {
    const m = new Map<string, ProductRecord>();
    for (const p of branchProducts) m.set(p.id, p);
    return m;
  }, [branchProducts]);

  const totalAmount = useMemo(() => {
    return rows.reduce((acc, r) => {
      const q = Math.max(0, Math.trunc(Number(r.quantity) || 0));
      const rate = Math.max(0, Number(r.purchaseRate) || 0);
      return acc + q * rate;
    }, 0);
  }, [rows]);

  const handleBranchChange = (nextBranchId: string) => {
    setFormBranchId(nextBranchId);
    const nextProds = products.filter(
      (p) => (p.branchId || DEFAULT_BRANCH_ID) === nextBranchId
    );
    setRows([
      {
        rowId: `row-${Date.now()}`,
        productId: nextProds[0]?.id ?? '',
        quantity: '1',
        purchaseRate: '',
      },
    ]);
    setError(null);
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: `row-${Date.now()}-${prev.length}`,
        productId: branchProducts[0]?.id ?? '',
        quantity: '1',
        purchaseRate: '',
      },
    ]);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowId !== rowId) : prev));
  };

  const updateRow = (
    rowId: string,
    field: keyof Omit<DraftPurchaseRow, 'rowId'>,
    val: string
  ) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, [field]: val } : r))
    );
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const resolvedSupplierId = supplierId || suppliers[0]?.id || '';
      const validItems = rows.map((r) => {
        const resolvedProdId = r.productId || branchProducts[0]?.id || '';
        if (!resolvedProdId) {
          throw new Error('Select a product for every purchase row.');
        }
        return {
          productId: resolvedProdId,
          quantity: Math.max(1, Math.trunc(Number(r.quantity) || 0)),
          purchaseRate: Math.max(0, Number(r.purchaseRate) || 0),
        };
      });

      const resolvedPaid =
        paidAmount.trim() === '' ? totalAmount : Math.max(0, Number(paidAmount) || 0);

      await recordPurchase(
        user,
        actorName,
        {
          supplierId: resolvedSupplierId,
          invoiceNumber,
          purchaseDate,
          paidAmount: resolvedPaid,
          notes,
          branchId: selectedBranch?.id ?? resolvedBranchId,
          branchName: selectedBranch?.name,
          items: validItems,
        },
        submissionKey
      );

      setSuccessMsg(
        `Purchase recorded for ${selectedBranch?.name || resolvedBranchId}, supplier rate history saved, and stock quantities updated.`
      );
      setInvoiceNumber('');
      setPaidAmount('');
      setNotes('');
      setRows([
        {
          rowId: `row-${Date.now()}`,
          productId: branchProducts[0]?.id ?? '',
          quantity: '1',
          purchaseRate: '',
        },
      ]);
      setSubmissionKey(doc(collection(db, 'purchases')).id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save purchase.');
    } finally {
      setSaving(false);
    }
  };

  const filteredPurchases = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        p.supplierName.toLowerCase().includes(q) ||
        p.invoiceNumber.toLowerCase().includes(q) ||
        p.items.some(
          (i) =>
            i.productName.toLowerCase().includes(q) ||
            i.model.toLowerCase().includes(q)
        )
    );
  }, [purchases, historySearch]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Purchase &amp; Rate History</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Record single or multi-item supplier purchases, preserve supplier-wise purchase rates, and auto-update stock.
        </p>
      </div>

      {/* Purchase Entry Form */}
      {canEdit && (
        <form
          onSubmit={handleSavePurchase}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <ShoppingCart className="w-5 h-5 text-blue-700" />
              <h2 className="text-base font-bold text-slate-900">New Supplier Purchase</h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={resolvedBranchId}
                disabled={Boolean(lockedBranchId)}
                onChange={(e) => handleBranchChange(e.target.value)}
                aria-label="Purchase target branch"
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 disabled:bg-slate-100"
              >
                {branchList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                Total: {formatCurrency(totalAmount)}
              </span>
            </div>
          </div>

          {suppliers.length === 0 || branchProducts.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              Add at least one <strong>Supplier</strong> and one <strong>Product</strong> in{' '}
              <strong>{selectedBranch?.name || resolvedBranchId}</strong> Stock before recording a purchase for this branch.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Supplier *
                  </label>
                  <select
                    required
                    value={supplierId || suppliers[0]?.id || ''}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase Invoice #
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="Auto if blank"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Paid Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder={`Full (${totalAmount}) if blank`}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Line items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Purchased Products &amp; Supplier Rates
                  </span>
                  <button
                    type="button"
                    onClick={addRow}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Product Row</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {rows.map((row) => {
                    const selectedProd = productMap.get(row.productId || branchProducts[0]?.id || '');
                    const lineTotal =
                      Math.max(0, Math.trunc(Number(row.quantity) || 0)) *
                      Math.max(0, Number(row.purchaseRate) || 0);

                    return (
                      <div
                        key={row.rowId}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
                      >
                        <div className="sm:col-span-5">
                          <select
                            required
                            value={row.productId || branchProducts[0]?.id || ''}
                            onChange={(e) =>
                              updateRow(row.rowId, 'productId', e.target.value)
                            }
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                          >
                            {branchProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} · {p.brand} {p.model} (Stock: {p.quantity})
                              </option>
                            ))}
                          </select>
                          {selectedProd && selectedProd.latestPurchaseRate > 0 && (
                            <p className="text-[11px] text-slate-500 mt-1 px-1">
                              Last rate: {formatCurrency(selectedProd.latestPurchaseRate)} (
                              {selectedProd.latestSupplierName})
                            </p>
                          )}
                        </div>

                        <div className="sm:col-span-2">
                          <input
                            type="number"
                            min="1"
                            required
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(row.rowId, 'quantity', e.target.value)
                            }
                            placeholder="Qty"
                            aria-label="Quantity"
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm tabular-nums"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            value={row.purchaseRate}
                            onChange={(e) =>
                              updateRow(row.rowId, 'purchaseRate', e.target.value)
                            }
                            placeholder="Purchase Rate (₹)"
                            aria-label="Purchase Rate"
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm tabular-nums"
                          />
                        </div>

                        <div className="sm:col-span-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 tabular-nums">
                            {formatCurrency(lineTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeRow(row.rowId)}
                            disabled={rows.length === 1}
                            aria-label="Remove product row"
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional purchase notes..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
                >
                  {saving ? 'Saving & Updating Stock...' : 'Save Purchase & Update Stock'}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* Immutable Purchase History */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Immutable Purchase History ({purchases.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every supplier rate is preserved permanently for rate comparisons.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search supplier or product..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
            />
          </div>
        </div>

        {filteredPurchases.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No purchase records found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredPurchases.map((p) => (
              <div key={p.id} className="p-4 sm:px-6 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">
                        {p.supplierName}{' '}
                        <span className="font-mono text-xs font-medium text-blue-700 ml-1">
                          {p.invoiceNumber}
                        </span>
                      </p>
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                        {branchList.find((b) => b.id === (p.branchId || DEFAULT_BRANCH_ID))
                          ?.code || 'PAYUR'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Date: {p.purchaseDate} · Paid {formatCurrency(p.paidAmount)} /{' '}
                      {formatCurrency(p.totalAmount)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                        p.paymentStatus === 'Paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : p.paymentStatus === 'Partial'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {p.paymentStatus}
                    </span>
                    <p className="text-sm font-bold text-slate-900 tabular-nums mt-1">
                      {formatCurrency(p.totalAmount)}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 divide-y divide-slate-200/60 text-xs">
                  {p.items.map((item, idx) => (
                    <div
                      key={`${p.id}-${idx}`}
                      className="py-1.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-medium text-slate-800">
                        {item.productName} ({item.brand} {item.model}) × {item.quantity}
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {formatCurrency(item.purchaseRate)}/unit · Line:{' '}
                        {formatCurrency(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
