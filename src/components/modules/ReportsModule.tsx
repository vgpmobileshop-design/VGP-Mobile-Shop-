import type { User } from 'firebase/auth';
import {
  BarChart3,
  Building2,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { addExpense } from '../../services/posEnterpriseService';
import {
  ALL_BRANCHES_ID,
  type BranchRecord,
  type CustomerRecord,
  DEFAULT_BRANCH_ID,
  DEFAULT_BRANCHES,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseRecord,
  type InvoiceRecord,
  type LanguageMode,
  type ProductRecord,
  type PurchaseRecord,
  type RepairJobRecord,
  type SupplierRecord,
} from '../../types/pos';
import { formatCurrency } from '../../utils/invoiceUtils';
import {
  computeAnalyticsReports,
  exportReportsToExcel,
  exportReportsToPdf,
} from '../../utils/reportExportUtils';

interface ReportsModuleProps {
  user: User;
  actorName: string;
  shopName: string;
  invoices: InvoiceRecord[];
  expenses: ExpenseRecord[];
  products: ProductRecord[];
  purchases: PurchaseRecord[];
  suppliers: SupplierRecord[];
  customers: CustomerRecord[];
  repairJobs: RepairJobRecord[];
  canAddExpense: boolean;
  lang: LanguageMode;
  branches?: BranchRecord[];
  activeBranchId?: string;
  lockedBranchId?: string;
}

type ReportTab = 'profit' | 'sales' | 'purchases' | 'dues';

export function ReportsModule({
  user,
  actorName,
  shopName,
  invoices,
  expenses,
  products,
  purchases,
  suppliers,
  customers,
  repairJobs,
  canAddExpense,
  lang,
  branches = DEFAULT_BRANCHES,
  activeBranchId = ALL_BRANCHES_ID,
  lockedBranchId,
}: ReportsModuleProps) {
  const branchList = branches.length > 0 ? branches : DEFAULT_BRANCHES;
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedMonth, setSelectedMonth] = useState(todayStr.slice(0, 7));
  const [tab, setTab] = useState<ReportTab>('profit');
  const [reportBranchId, setReportBranchId] = useState(
    lockedBranchId || activeBranchId || ALL_BRANCHES_ID
  );

  useEffect(() => {
    if (lockedBranchId) {
      setReportBranchId(lockedBranchId);
    } else if (activeBranchId) {
      setReportBranchId(activeBranchId);
    }
  }, [lockedBranchId, activeBranchId]);

  const effectiveReportBranchId = lockedBranchId || reportBranchId || ALL_BRANCHES_ID;
  const activeBranchObj = branchList.find((b) => b.id === effectiveReportBranchId);
  const exportShopTitle =
    effectiveReportBranchId === ALL_BRANCHES_ID
      ? `${shopName} (All Branches)`
      : `${shopName} — ${activeBranchObj?.name || effectiveReportBranchId}`;

  // Expense form state
  const defaultExpenseBranchId =
    lockedBranchId ||
    (effectiveReportBranchId !== ALL_BRANCHES_ID
      ? effectiveReportBranchId
      : branchList[0]?.id || DEFAULT_BRANCH_ID);
  const [expBranchId, setExpBranchId] = useState(defaultExpenseBranchId);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Tools & Consumables');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(todayStr);
  const [expNotes, setExpNotes] = useState('');
  const [expBusy, setExpBusy] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const [expSuccess, setExpSuccess] = useState<string | null>(null);

  useEffect(() => {
    setExpBranchId(defaultExpenseBranchId);
  }, [defaultExpenseBranchId]);

  const scopedData = useMemo(() => {
    const match = (recordBranchId?: string) => {
      if (effectiveReportBranchId === ALL_BRANCHES_ID) return true;
      return (recordBranchId || DEFAULT_BRANCH_ID) === effectiveReportBranchId;
    };
    return {
      invoices: invoices.filter((i) => match(i.branchId)),
      expenses: expenses.filter((e) => match(e.branchId)),
      products: products.filter((p) => match(p.branchId)),
      purchases: purchases.filter((p) => match(p.branchId)),
      repairJobs: repairJobs.filter((j) => match(j.branchId)),
    };
  }, [invoices, expenses, products, purchases, repairJobs, effectiveReportBranchId]);

  const reports = useMemo(
    () =>
      computeAnalyticsReports({
        selectedDate,
        selectedMonth,
        invoices: scopedData.invoices,
        expenses: scopedData.expenses,
        products: scopedData.products,
        purchases: scopedData.purchases,
        suppliers,
        customers,
        repairJobs: scopedData.repairJobs,
      }),
    [selectedDate, selectedMonth, scopedData, suppliers, customers]
  );

  const branchSummaries = useMemo(() => {
    if (lockedBranchId) return [];
    return branchList.map((branch) => {
      const bReports = computeAnalyticsReports({
        selectedDate,
        selectedMonth,
        invoices: invoices.filter(
          (i) => (i.branchId || DEFAULT_BRANCH_ID) === branch.id
        ),
        expenses: expenses.filter(
          (e) => (e.branchId || DEFAULT_BRANCH_ID) === branch.id
        ),
        products: products.filter(
          (p) => (p.branchId || DEFAULT_BRANCH_ID) === branch.id
        ),
        purchases: purchases.filter(
          (p) => (p.branchId || DEFAULT_BRANCH_ID) === branch.id
        ),
        suppliers,
        customers,
        repairJobs: repairJobs.filter(
          (j) => (j.branchId || DEFAULT_BRANCH_ID) === branch.id
        ),
      });
      return { branch, bReports };
    });
  }, [
    lockedBranchId,
    branchList,
    selectedDate,
    selectedMonth,
    invoices,
    expenses,
    products,
    purchases,
    suppliers,
    customers,
    repairJobs,
  ]);

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);
    setExpSuccess(null);
    setExpBusy(true);
    const targetExpBranchId = lockedBranchId || expBranchId || defaultExpenseBranchId;
    const targetExpBranch =
      branchList.find((b) => b.id === targetExpBranchId) ?? branchList[0];
    try {
      await addExpense(user, actorName, {
        title: expTitle,
        category: expCategory,
        amount: Number(expAmount),
        expenseDate: expDate,
        notes: expNotes,
        branchId: targetExpBranch?.id ?? targetExpBranchId,
        branchName: targetExpBranch?.name,
      });
      setExpSuccess(`Expense "${expTitle.trim()}" recorded for ${targetExpBranch?.name || targetExpBranchId}.`);
      setExpTitle('');
      setExpAmount('');
      setExpNotes('');
    } catch (err) {
      setExpError(err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setExpBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                {lang === 'ta'
                  ? 'விற்பனை, செலவு & லாப அறிக்கைகள் (Reports & Profit)'
                  : 'Financial Reports & Business Analytics'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Accurate Revenue, Gross Profit (after recorded COGS &amp; discounts), and Net
                Profit (after expenses) · {effectiveReportBranchId === ALL_BRANCHES_ID ? 'All Branches' : activeBranchObj?.name || effectiveReportBranchId}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={effectiveReportBranchId}
              disabled={Boolean(lockedBranchId)}
              onChange={(e) => setReportBranchId(e.target.value)}
              aria-label="Filter reports by branch"
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 disabled:bg-slate-100"
            >
              {!lockedBranchId && <option value={ALL_BRANCHES_ID}>All Branches</option>}
              {branchList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => exportReportsToPdf({ reports, shopName: exportShopTitle })}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-red-600" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportReportsToExcel({
                  reports,
                  purchases: scopedData.purchases,
                  suppliers,
                  expenses: scopedData.expenses,
                  shopName: exportShopTitle,
                })
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Excel (.xlsx)</span>
            </button>
          </div>
        </div>

        {/* Date / Month Pickers & Sub-Tabs */}
        <div className="pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(
              [
                { id: 'profit', label: 'Profit & Expenses' },
                { id: 'sales', label: 'Daily Sales & Products' },
                { id: 'purchases', label: 'Purchases & Stock Value' },
                { id: 'dues', label: 'Pending Dues & Staff' },
              ] as { id: ReportTab; label: string }[]
            ).map((tItem) => (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTab(tItem.id)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === tItem.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tItem.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <span>Daily Date:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  if (e.target.value.length >= 7) {
                    setSelectedMonth(e.target.value.slice(0, 7));
                  }
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <span>Month:</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900"
              />
            </label>
          </div>
        </div>
      </section>

      {/* TAB 1: PROFIT & EXPENSES */}
      {tab === 'profit' && (
        <div className="space-y-6">
          {/* Daily Revenue -> Gross Profit -> Net Profit */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500 mb-1">Daily Net Revenue ({selectedDate})</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatCurrency(reports.daily.netRevenue)}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Sales: {formatCurrency(reports.daily.productRevenue)} · Repairs:{' '}
                {formatCurrency(reports.daily.repairIncome)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500 mb-1">Daily Gross Profit</p>
              <p className="text-2xl font-bold text-blue-700 tabular-nums">
                {formatCurrency(reports.daily.grossProfit)}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                COGS: {formatCurrency(reports.daily.cogs)} · Disc:{' '}
                {formatCurrency(reports.daily.discounts)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500 mb-1">Daily Expenses</p>
              <p className="text-2xl font-bold text-amber-700 tabular-nums">
                {formatCurrency(reports.daily.expensesTotal)}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {reports.daily.expenses.length} recorded entries
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500 mb-1">Daily Net Profit</p>
              <p
                className={`text-2xl font-bold tabular-nums ${
                  reports.daily.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatCurrency(reports.daily.netProfit)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Gross Profit minus Daily Expenses
              </p>
            </div>
          </section>

          {/* Monthly Profit Comparison Card */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <TrendingUp className="w-5 h-5 text-blue-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Monthly Profit Breakdown ({selectedMonth})
                </h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {reports.monthly.invoiceCount} invoices
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Gross Sales</p>
                <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                  {formatCurrency(reports.monthly.grossSalesBeforeDiscount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Discounts Given</p>
                <p className="font-bold text-slate-700 tabular-nums mt-0.5">
                  -{formatCurrency(reports.monthly.discounts)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Net Revenue</p>
                <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                  {formatCurrency(reports.monthly.netRevenue)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Recorded COGS</p>
                <p className="font-bold text-slate-700 tabular-nums mt-0.5">
                  -{formatCurrency(reports.monthly.cogs)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Monthly Gross Profit</p>
                <p className="font-bold text-blue-700 tabular-nums mt-0.5">
                  {formatCurrency(reports.monthly.grossProfit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Monthly Net Profit</p>
                <p
                  className={`font-bold tabular-nums mt-0.5 ${
                    reports.monthly.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatCurrency(reports.monthly.netProfit)}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-4 pt-3 border-t border-slate-100">
              Monthly Operating Expenses: {formatCurrency(reports.monthly.expensesTotal)} ·
              Monthly Purchases Recorded: {formatCurrency(reports.monthly.purchasesTotal)} · Repair
              Income Share: {formatCurrency(reports.monthly.repairIncome)}.
            </p>
          </section>

          {/* Branch-wise Sales & Profit Breakdown */}
          {branchSummaries.length > 0 && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {branchSummaries.map(({ branch, bReports }) => (
                <div
                  key={branch.id}
                  className={`rounded-2xl border p-5 bg-white space-y-3 ${
                    effectiveReportBranchId === branch.id
                      ? 'border-blue-500 ring-1 ring-blue-200'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
                      <h2 className="text-sm font-bold text-slate-900 truncate">
                        {branch.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReportBranchId(
                          effectiveReportBranchId === branch.id
                            ? ALL_BRANCHES_ID
                            : branch.id
                        )
                      }
                      className="text-xs font-semibold text-blue-700 hover:underline shrink-0 cursor-pointer"
                    >
                      {effectiveReportBranchId === branch.id
                        ? 'Show All'
                        : 'Filter Branch'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        Monthly Sales
                      </span>
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(bReports.monthly.netRevenue)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        Monthly Expenses
                      </span>
                      <span className="text-sm font-bold text-amber-700 tabular-nums">
                        {formatCurrency(bReports.monthly.expensesTotal)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                      <span className="text-slate-500 block">
                        Monthly Net Profit
                      </span>
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          bReports.monthly.netProfit >= 0
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {formatCurrency(bReports.monthly.netProfit)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Expense Entry + Expense Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {canAddExpense && (
              <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <h2 className="text-base font-bold text-slate-900 mb-4">
                  Record Daily Shop Expense
                </h2>
                <form onSubmit={(e) => void handleSaveExpense(e)} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Branch *
                    </label>
                    <select
                      value={lockedBranchId || expBranchId}
                      disabled={Boolean(lockedBranchId)}
                      onChange={(e) => setExpBranchId(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm disabled:bg-slate-100"
                    >
                      {branchList.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expense Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      placeholder="e.g. Tea & snacks / EB Bill / Display Glue"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Category
                      </label>
                      <select
                        value={expCategory}
                        onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                      >
                        {EXPENSE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Amount (₹) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expense Date
                    </label>
                    <input
                      type="date"
                      required
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Notes
                    </label>
                    <input
                      type="text"
                      value={expNotes}
                      onChange={(e) => setExpNotes(e.target.value)}
                      placeholder="Optional note"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    />
                  </div>

                  {expError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {expError}
                    </div>
                  )}
                  {expSuccess && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                      {expSuccess}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={expBusy}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{expBusy ? 'Saving...' : 'Save Expense'}</span>
                  </button>
                </form>
              </section>
            )}

            <section
              className={`${
                canAddExpense ? 'lg:col-span-7' : 'lg:col-span-12'
              } bg-white border border-slate-200 rounded-2xl overflow-hidden`}
            >
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Recent Expenses</h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {scopedData.expenses.length} entries
                </span>
              </div>
              {scopedData.expenses.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No expenses recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                  {scopedData.expenses.slice(0, 30).map((exp) => (
                    <div
                      key={exp.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{exp.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {exp.expenseDate} · {exp.category}
                          {exp.branchName ? ` · ${exp.branchName}` : ''} · By {exp.createdByName}
                        </p>
                      </div>
                      <span className="font-bold text-amber-700 tabular-nums shrink-0">
                        {formatCurrency(exp.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: DAILY SALES, REPAIR INCOME & PRODUCT SALES */}
      {tab === 'sales' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500">Daily Sales Revenue ({selectedDate})</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {formatCurrency(reports.daily.netRevenue)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {reports.daily.invoiceCount} bills issued
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500">Daily Repair Income</p>
              <p className="text-2xl font-bold text-blue-700 tabular-nums mt-1">
                {formatCurrency(reports.daily.repairIncome)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {reports.daily.completedJobsCount} job cards completed/delivered
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500">Daily Accessory &amp; Part Sales</p>
              <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {formatCurrency(reports.daily.productRevenue)}
              </p>
              <p className="text-xs text-slate-500 mt-1">Net after proportional discounts</p>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Product Sales Performance (All Recorded Bills)
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {reports.productSales.length} SKUs sold
              </span>
            </div>
            {reports.productSales.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No product sales billed yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Product</th>
                      <th className="py-3 px-4 font-semibold text-right">Qty Sold</th>
                      <th className="py-3 px-4 font-semibold text-right">Net Revenue</th>
                      <th className="py-3 px-4 font-semibold text-right">Recorded COGS</th>
                      <th className="py-3 px-4 font-semibold text-right">Gross Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reports.productSales.map((row) => (
                      <tr key={row.productId} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {row.productName}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">{row.qtySold}</td>
                        <td className="py-3 px-4 text-right tabular-nums font-medium">
                          {formatCurrency(row.revenue)}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                          {formatCurrency(row.cogs)}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold text-emerald-700">
                          {formatCurrency(row.grossProfit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: PURCHASES, SUPPLIER PAYMENTS & STOCK VALUATION */}
      {tab === 'purchases' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500">Stock Cost Valuation</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {formatCurrency(reports.stockValuation.totalCostValuation)}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {reports.stockValuation.totalUnits} units across{' '}
                {reports.stockValuation.totalSkus} SKUs
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500">Stock Retail Valuation</p>
              <p className="text-2xl font-bold text-blue-700 tabular-nums mt-1">
                {formatCurrency(reports.stockValuation.totalRetailValuation)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Low stock alerts: {reports.stockValuation.lowStockCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500">Monthly Purchases ({selectedMonth})</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {formatCurrency(reports.monthly.purchasesTotal)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Total recorded: {scopedData.purchases.length} invoices
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-5">
              <p className="text-xs text-slate-500">Supplier Pending Payments</p>
              <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
                {formatCurrency(reports.totalSupplierPending)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Across {suppliers.length} suppliers
              </p>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Supplier Payment Reports */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">
                  Supplier Payment Report
                </h2>
              </div>
              {suppliers.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No suppliers added.</div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                  {suppliers.map((sup) => (
                    <div
                      key={sup.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{sup.name}</p>
                        <p className="text-xs text-slate-500">
                          {sup.purchaseCount} purchases · Total{' '}
                          {formatCurrency(sup.totalPurchases)}
                        </p>
                      </div>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          sup.pendingPayment > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        Due: {formatCurrency(sup.pendingPayment)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Purchase Report */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">Purchase Report</h2>
              </div>
              {scopedData.purchases.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No purchases recorded yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                  {scopedData.purchases.slice(0, 30).map((pur) => (
                    <div
                      key={pur.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {pur.invoiceNumber} · {pur.supplierName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {pur.purchaseDate} · {pur.items?.length || 0} items ·{' '}
                          {pur.paymentStatus}
                          {pur.branchName ? ` · ${pur.branchName}` : ''}
                        </p>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums shrink-0">
                        {formatCurrency(pur.totalAmount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: CUSTOMER PENDING PAYMENTS & STAFF PERFORMANCE */}
      {tab === 'dues' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Customer Pending Payments
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Total receivable: {formatCurrency(reports.totalCustomerPending)}
                </p>
              </div>
              <span className="text-xs font-semibold text-amber-700 tabular-nums">
                {reports.pendingCustomers.length} accounts
              </span>
            </div>
            {reports.pendingCustomers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                All customer accounts are settled.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {reports.pendingCustomers.map((cust) => (
                  <div
                    key={cust.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{cust.name}</p>
                      <p className="text-xs text-slate-500 font-mono">{cust.phone}</p>
                    </div>
                    <span className="font-bold text-amber-700 tabular-nums shrink-0">
                      {formatCurrency(cust.pendingBalance)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Staff &amp; Technician Performance
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Billing volume and assigned repair job completion
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportReportsToPdf({ reports, shopName: exportShopTitle })}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
            {reports.staffPerformance.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No staff performance records yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {reports.staffPerformance.map((row) => (
                  <div
                    key={row.staffName}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{row.staffName}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {row.invoicesCreated} bills · {row.jobsCompletedOrDelivered}/
                        {row.jobsAssigned} jobs completed
                      </p>
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums shrink-0">
                      {formatCurrency(row.billedRevenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
