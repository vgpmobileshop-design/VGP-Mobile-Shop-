import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  CustomerRecord,
  ExpenseRecord,
  InvoiceRecord,
  ProductRecord,
  PurchaseRecord,
  RepairJobRecord,
  SupplierRecord,
} from '../types/pos';
import { SHOP_NAME } from '../types/pos';

export interface ProductSalesRow {
  productId: string;
  productName: string;
  qtySold: number;
  revenue: number;
  unitPurchaseCost: number;
  cogs: number;
  grossProfit: number;
}

export interface StaffPerformanceRow {
  staffName: string;
  invoicesCreated: number;
  billedRevenue: number;
  jobsAssigned: number;
  jobsCompletedOrDelivered: number;
  estimatedRepairValue: number;
}

export interface ComputedReports {
  selectedDate: string;
  selectedMonth: string;
  daily: {
    invoiceCount: number;
    grossSalesBeforeDiscount: number;
    discounts: number;
    netRevenue: number;
    productRevenue: number;
    repairIncome: number;
    cogs: number;
    grossProfit: number;
    expensesTotal: number;
    netProfit: number;
    purchasesTotal: number;
    completedJobsCount: number;
    invoices: InvoiceRecord[];
    expenses: ExpenseRecord[];
  };
  monthly: {
    invoiceCount: number;
    grossSalesBeforeDiscount: number;
    discounts: number;
    netRevenue: number;
    productRevenue: number;
    repairIncome: number;
    cogs: number;
    grossProfit: number;
    expensesTotal: number;
    netProfit: number;
    purchasesTotal: number;
  };
  productSales: ProductSalesRow[];
  stockValuation: {
    totalSkus: number;
    totalUnits: number;
    totalCostValuation: number;
    totalRetailValuation: number;
    lowStockCount: number;
    rows: {
      name: string;
      category: string;
      quantity: number;
      unitCost: number;
      sellingPrice: number;
      costValue: number;
      retailValue: number;
    }[];
  };
  pendingCustomers: CustomerRecord[];
  totalCustomerPending: number;
  totalSupplierPending: number;
  staffPerformance: StaffPerformanceRow[];
}

export function getTimestampDateKey(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') {
    return new Date().toISOString().slice(0, 10);
  }
  const d = ts.toDate();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeAnalyticsReports(params: {
  selectedDate: string;
  selectedMonth: string;
  invoices: InvoiceRecord[];
  expenses: ExpenseRecord[];
  products: ProductRecord[];
  purchases: PurchaseRecord[];
  suppliers: SupplierRecord[];
  customers: CustomerRecord[];
  repairJobs: RepairJobRecord[];
}): ComputedReports {
  const {
    selectedDate,
    selectedMonth,
    invoices,
    expenses,
    products,
    purchases,
    suppliers,
    customers,
    repairJobs,
  } = params;

  const productById = new Map<string, ProductRecord>();
  for (const p of products) productById.set(p.id, p);

  // Fallback historical unit cost from purchases if product.latestPurchaseRate is 0
  const fallbackCostByProdId = new Map<string, number>();
  for (const pur of purchases) {
    for (const item of pur.items ?? []) {
      if (!fallbackCostByProdId.has(item.productId) && item.purchaseRate > 0) {
        fallbackCostByProdId.set(item.productId, item.purchaseRate);
      }
    }
  }

  const getProductUnitCost = (productId: string): number => {
    const p = productById.get(productId);
    if (p && p.latestPurchaseRate > 0) return p.latestPurchaseRate;
    return fallbackCostByProdId.get(productId) ?? 0;
  };

  // Helper to compute financials for a filtered invoice list
  const aggregateInvoices = (list: InvoiceRecord[]) => {
    let grossSalesBeforeDiscount = 0;
    let discounts = 0;
    let netRevenue = 0;
    let productRevenueGross = 0;
    let repairIncomeGross = 0;
    let cogs = 0;

    for (const inv of list) {
      const sub = inv.subtotal || 0;
      const disc = inv.discount || 0;
      const fin = inv.finalAmount || 0;
      grossSalesBeforeDiscount += sub;
      discounts += disc;
      netRevenue += fin;

      for (const item of inv.items ?? []) {
        if (item.itemType === 'service') {
          repairIncomeGross += item.lineTotal || 0;
        } else {
          productRevenueGross += item.lineTotal || 0;
          const unitCost = getProductUnitCost(item.refId);
          cogs += (item.quantity || 0) * unitCost;
        }
      }
    }

    // Allocate invoice discounts proportionally across product/repair revenue when present
    const totalGrossLines = productRevenueGross + repairIncomeGross;
    const discountRatio = totalGrossLines > 0 ? netRevenue / totalGrossLines : 1;
    const productRevenue = Math.round(productRevenueGross * discountRatio * 100) / 100;
    const repairIncome = Math.round(repairIncomeGross * discountRatio * 100) / 100;
    const grossProfit = Math.round((netRevenue - cogs) * 100) / 100;

    return {
      grossSalesBeforeDiscount: Math.round(grossSalesBeforeDiscount * 100) / 100,
      discounts: Math.round(discounts * 100) / 100,
      netRevenue: Math.round(netRevenue * 100) / 100,
      productRevenue,
      repairIncome,
      cogs: Math.round(cogs * 100) / 100,
      grossProfit,
    };
  };

  // Daily
  const dailyInvoices = invoices.filter((inv) => getTimestampDateKey(inv.createdAt) === selectedDate);
  const dailyExpenses = expenses.filter((e) => e.expenseDate === selectedDate);
  const dailyPurchases = purchases.filter((p) => p.purchaseDate === selectedDate);
  const dailyAgg = aggregateInvoices(dailyInvoices);
  const dailyExpensesTotal = dailyExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const dailyPurchasesTotal = dailyPurchases.reduce((s, p) => s + (p.totalAmount || 0), 0);
  const dailyCompletedJobs = repairJobs.filter(
    (j) =>
      (j.status === 'Completed' || j.status === 'Delivered') &&
      getTimestampDateKey(j.updatedAt) === selectedDate
  ).length;

  // Monthly
  const monthlyInvoices = invoices.filter((inv) =>
    getTimestampDateKey(inv.createdAt).startsWith(selectedMonth)
  );
  const monthlyExpenses = expenses.filter((e) => e.expenseDate.startsWith(selectedMonth));
  const monthlyPurchases = purchases.filter((p) => p.purchaseDate.startsWith(selectedMonth));
  const monthlyAgg = aggregateInvoices(monthlyInvoices);
  const monthlyExpensesTotal = monthlyExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const monthlyPurchasesTotal = monthlyPurchases.reduce((s, p) => s + (p.totalAmount || 0), 0);

  // Product sales across all recorded invoices (or month/all)
  const productSalesMap = new Map<string, ProductSalesRow>();
  for (const inv of invoices) {
    const lineRatio =
      (inv.subtotal || 0) > 0 ? (inv.finalAmount || 0) / (inv.subtotal || 1) : 1;
    for (const item of inv.items ?? []) {
      if (item.itemType !== 'product') continue;
      const key = item.refId || item.name;
      const unitCost = getProductUnitCost(item.refId);
      const qty = item.quantity || 0;
      const rev = (item.lineTotal || 0) * lineRatio;
      const itemCogs = qty * unitCost;

      const existing = productSalesMap.get(key) ?? {
        productId: key,
        productName: item.name,
        qtySold: 0,
        revenue: 0,
        unitPurchaseCost: unitCost,
        cogs: 0,
        grossProfit: 0,
      };
      existing.qtySold += qty;
      existing.revenue += rev;
      existing.cogs += itemCogs;
      existing.grossProfit = existing.revenue - existing.cogs;
      productSalesMap.set(key, existing);
    }
  }
  const productSales = Array.from(productSalesMap.values()).sort(
    (a, b) => b.revenue - a.revenue
  );

  // Stock valuation
  let totalUnits = 0;
  let totalCostValuation = 0;
  let totalRetailValuation = 0;
  let lowStockCount = 0;
  const stockRows = products.map((p) => {
    const qty = p.quantity || 0;
    const cost = p.latestPurchaseRate || 0;
    const retail = p.sellingPrice || 0;
    totalUnits += qty;
    totalCostValuation += qty * cost;
    totalRetailValuation += qty * retail;
    if (qty <= p.minStockAlert) lowStockCount += 1;
    return {
      name: p.name,
      category: p.category,
      quantity: qty,
      unitCost: cost,
      sellingPrice: retail,
      costValue: Math.round(qty * cost * 100) / 100,
      retailValue: Math.round(qty * retail * 100) / 100,
    };
  });

  // Customer & supplier pending dues
  const pendingCustomers = customers
    .filter((c) => (c.pendingBalance || 0) > 0)
    .sort((a, b) => (b.pendingBalance || 0) - (a.pendingBalance || 0));
  const totalCustomerPending = pendingCustomers.reduce(
    (s, c) => s + (c.pendingBalance || 0),
    0
  );
  const totalSupplierPending = suppliers.reduce(
    (s, sup) => s + (sup.pendingPayment || 0),
    0
  );

  // Staff performance (billing staff + repair technicians)
  const staffMap = new Map<string, StaffPerformanceRow>();
  const ensureStaff = (name: string): StaffPerformanceRow => {
    const clean = name.trim() || 'Shop Staff';
    const cur = staffMap.get(clean) ?? {
      staffName: clean,
      invoicesCreated: 0,
      billedRevenue: 0,
      jobsAssigned: 0,
      jobsCompletedOrDelivered: 0,
      estimatedRepairValue: 0,
    };
    staffMap.set(clean, cur);
    return cur;
  };

  for (const inv of invoices) {
    const row = ensureStaff(inv.createdByName || 'Staff');
    row.invoicesCreated += 1;
    row.billedRevenue += inv.finalAmount || 0;
  }
  for (const job of repairJobs) {
    const row = ensureStaff(job.assignedTechnician || 'Technician');
    row.jobsAssigned += 1;
    row.estimatedRepairValue += job.estimatedCost || 0;
    if (job.status === 'Completed' || job.status === 'Delivered') {
      row.jobsCompletedOrDelivered += 1;
    }
  }
  const staffPerformance = Array.from(staffMap.values()).sort(
    (a, b) => b.billedRevenue + b.estimatedRepairValue - (a.billedRevenue + a.estimatedRepairValue)
  );

  return {
    selectedDate,
    selectedMonth,
    daily: {
      invoiceCount: dailyInvoices.length,
      ...dailyAgg,
      expensesTotal: Math.round(dailyExpensesTotal * 100) / 100,
      netProfit: Math.round((dailyAgg.grossProfit - dailyExpensesTotal) * 100) / 100,
      purchasesTotal: Math.round(dailyPurchasesTotal * 100) / 100,
      completedJobsCount: dailyCompletedJobs,
      invoices: dailyInvoices,
      expenses: dailyExpenses,
    },
    monthly: {
      invoiceCount: monthlyInvoices.length,
      ...monthlyAgg,
      expensesTotal: Math.round(monthlyExpensesTotal * 100) / 100,
      netProfit: Math.round((monthlyAgg.grossProfit - monthlyExpensesTotal) * 100) / 100,
      purchasesTotal: Math.round(monthlyPurchasesTotal * 100) / 100,
    },
    productSales,
    stockValuation: {
      totalSkus: products.length,
      totalUnits,
      totalCostValuation: Math.round(totalCostValuation * 100) / 100,
      totalRetailValuation: Math.round(totalRetailValuation * 100) / 100,
      lowStockCount,
      rows: stockRows,
    },
    pendingCustomers,
    totalCustomerPending: Math.round(totalCustomerPending * 100) / 100,
    totalSupplierPending: Math.round(totalSupplierPending * 100) / 100,
    staffPerformance,
  };
}

export function exportReportsToExcel(params: {
  reports: ComputedReports;
  purchases: PurchaseRecord[];
  suppliers: SupplierRecord[];
  expenses: ExpenseRecord[];
  shopName?: string;
}): void {
  const { reports, purchases, suppliers, expenses, shopName = SHOP_NAME } = params;
  const wb = XLSX.utils.book_new();

  // 1. Profit & Financial Summary
  const summaryRows = [
    { Metric: 'Report Shop', Value: shopName },
    { Metric: 'Selected Date', Value: reports.selectedDate },
    { Metric: 'Selected Month', Value: reports.selectedMonth },
    { Metric: '--- DAILY SUMMARY ---', Value: '' },
    { Metric: 'Daily Invoices Count', Value: reports.daily.invoiceCount },
    { Metric: 'Daily Gross Sales (Before Discount)', Value: reports.daily.grossSalesBeforeDiscount },
    { Metric: 'Daily Discounts', Value: reports.daily.discounts },
    { Metric: 'Daily Net Revenue (Sales + Repair)', Value: reports.daily.netRevenue },
    { Metric: 'Daily Repair Income', Value: reports.daily.repairIncome },
    { Metric: 'Daily Product Sales Revenue', Value: reports.daily.productRevenue },
    { Metric: 'Daily Recorded COGS', Value: reports.daily.cogs },
    { Metric: 'Daily Gross Profit (Revenue - COGS)', Value: reports.daily.grossProfit },
    { Metric: 'Daily Operating Expenses', Value: reports.daily.expensesTotal },
    { Metric: 'Daily Net Profit (Gross Profit - Expenses)', Value: reports.daily.netProfit },
    { Metric: 'Daily Purchases Recorded', Value: reports.daily.purchasesTotal },
    { Metric: '--- MONTHLY SUMMARY ---', Value: '' },
    { Metric: 'Monthly Invoices Count', Value: reports.monthly.invoiceCount },
    { Metric: 'Monthly Gross Sales (Before Discount)', Value: reports.monthly.grossSalesBeforeDiscount },
    { Metric: 'Monthly Discounts', Value: reports.monthly.discounts },
    { Metric: 'Monthly Net Revenue', Value: reports.monthly.netRevenue },
    { Metric: 'Monthly Repair Income', Value: reports.monthly.repairIncome },
    { Metric: 'Monthly Recorded COGS', Value: reports.monthly.cogs },
    { Metric: 'Monthly Gross Profit', Value: reports.monthly.grossProfit },
    { Metric: 'Monthly Operating Expenses', Value: reports.monthly.expensesTotal },
    { Metric: 'Monthly Net Profit', Value: reports.monthly.netProfit },
    { Metric: 'Monthly Purchases Recorded', Value: reports.monthly.purchasesTotal },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Profit Summary');

  // 2. Daily Sales
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      reports.daily.invoices.map((inv) => ({
        InvoiceNo: inv.invoiceNumber,
        Customer: inv.customerName,
        Phone: inv.customerPhone,
        Subtotal: inv.subtotal,
        Discount: inv.discount,
        FinalAmount: inv.finalAmount,
        PaymentMethod: inv.paymentMethod,
        Status: inv.paymentStatus,
        BilledBy: inv.createdByName,
      }))
    ),
    'Daily Sales'
  );

  // 3. Expenses
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      expenses.map((e) => ({
        Date: e.expenseDate,
        Title: e.title,
        Category: e.category,
        Amount: e.amount,
        Notes: e.notes,
        RecordedBy: e.createdByName,
      }))
    ),
    'Expenses'
  );

  // 4. Product Sales
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      reports.productSales.map((p) => ({
        Product: p.productName,
        QtySold: p.qtySold,
        NetRevenue: Math.round(p.revenue * 100) / 100,
        RecordedUnitCost: p.unitPurchaseCost,
        RecordedCOGS: Math.round(p.cogs * 100) / 100,
        GrossProfit: Math.round(p.grossProfit * 100) / 100,
      }))
    ),
    'Product Sales'
  );

  // 5. Purchases
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      purchases.map((p) => ({
        Date: p.purchaseDate,
        InvoiceNo: p.invoiceNumber,
        Supplier: p.supplierName,
        ItemsCount: p.items?.length || 0,
        TotalAmount: p.totalAmount,
        PaidAmount: p.paidAmount,
        BalanceDue: Math.max(0, (p.totalAmount || 0) - (p.paidAmount || 0)),
        Status: p.paymentStatus,
      }))
    ),
    'Purchases'
  );

  // 6. Supplier Payments
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      suppliers.map((s) => ({
        Supplier: s.name,
        Phone: s.phone,
        PurchaseCount: s.purchaseCount,
        TotalPurchases: s.totalPurchases,
        PendingPayment: s.pendingPayment,
      }))
    ),
    'Supplier Payments'
  );

  // 7. Stock Valuation
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      reports.stockValuation.rows.map((r) => ({
        Product: r.name,
        Category: r.category,
        AvailableQty: r.quantity,
        LatestPurchaseRate: r.unitCost,
        SellingPrice: r.sellingPrice,
        CostValuation: r.costValue,
        RetailValuation: r.retailValue,
      }))
    ),
    'Stock Valuation'
  );

  // 8. Customer Pending Payments
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      reports.pendingCustomers.map((c) => ({
        Customer: c.name,
        Phone: c.phone,
        TotalSpent: c.totalSpent,
        PendingBalance: c.pendingBalance,
        BillsCount: c.billCount,
      }))
    ),
    'Customer Dues'
  );

  // 9. Staff Performance
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      reports.staffPerformance.map((s) => ({
        StaffOrTechnician: s.staffName,
        InvoicesCreated: s.invoicesCreated,
        BilledRevenue: Math.round(s.billedRevenue * 100) / 100,
        JobsAssigned: s.jobsAssigned,
        JobsCompletedOrDelivered: s.jobsCompletedOrDelivered,
        EstimatedRepairValue: Math.round(s.estimatedRepairValue * 100) / 100,
      }))
    ),
    'Staff Performance'
  );

  XLSX.writeFile(wb, `VGP_Reports_${reports.selectedDate}.xlsx`);
}

export function exportReportsToPdf(params: {
  reports: ComputedReports;
  shopName?: string;
}): void {
  const { reports, shopName = SHOP_NAME } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 16;

  const ensureSpace = (needed = 12) => {
    if (y + needed > 280) {
      doc.addPage();
      y = 16;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`${shopName} — Financial & Operations Report`, 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Date: ${reports.selectedDate}   |   Month: ${reports.selectedMonth}   |   Generated: ${new Date().toLocaleString('en-IN')}`,
    14,
    y
  );
  y += 6;
  doc.line(14, y, 196, y);
  y += 8;

  // Section 1: Daily Profit & Revenue Distinction
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`1. Daily Profit Summary (${reports.selectedDate})`, 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const dailyLines = [
    `Invoices Count: ${reports.daily.invoiceCount}  |  Gross Sales: Rs.${reports.daily.grossSalesBeforeDiscount.toFixed(2)}  |  Discounts: Rs.${reports.daily.discounts.toFixed(2)}`,
    `Net Revenue: Rs.${reports.daily.netRevenue.toFixed(2)}  (Products: Rs.${reports.daily.productRevenue.toFixed(2)}, Repairs: Rs.${reports.daily.repairIncome.toFixed(2)})`,
    `Recorded Product COGS: Rs.${reports.daily.cogs.toFixed(2)}  |  Gross Profit (Revenue - COGS): Rs.${reports.daily.grossProfit.toFixed(2)}`,
    `Daily Operating Expenses: Rs.${reports.daily.expensesTotal.toFixed(2)}  |  NET PROFIT: Rs.${reports.daily.netProfit.toFixed(2)}`,
  ];
  dailyLines.forEach((line) => {
    doc.text(line, 14, y);
    y += 5;
  });
  y += 4;

  // Section 2: Monthly Profit Summary
  ensureSpace(32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`2. Monthly Profit Summary (${reports.selectedMonth})`, 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const monthlyLines = [
    `Invoices: ${reports.monthly.invoiceCount}  |  Net Revenue: Rs.${reports.monthly.netRevenue.toFixed(2)}  |  Discounts: Rs.${reports.monthly.discounts.toFixed(2)}`,
    `Recorded COGS: Rs.${reports.monthly.cogs.toFixed(2)}  |  Gross Profit: Rs.${reports.monthly.grossProfit.toFixed(2)}`,
    `Monthly Expenses: Rs.${reports.monthly.expensesTotal.toFixed(2)}  |  MONTHLY NET PROFIT: Rs.${reports.monthly.netProfit.toFixed(2)}`,
    `Purchases Recorded (${reports.selectedMonth}): Rs.${reports.monthly.purchasesTotal.toFixed(2)}`,
  ];
  monthlyLines.forEach((line) => {
    doc.text(line, 14, y);
    y += 5;
  });
  y += 4;

  // Section 3: Valuation & Pending Dues
  ensureSpace(26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Stock Valuation & Pending Balances', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Total SKUs: ${reports.stockValuation.totalSkus}  |  Total Units: ${reports.stockValuation.totalUnits}  |  Low Stock: ${reports.stockValuation.lowStockCount}`,
    14,
    y
  );
  y += 5;
  doc.text(
    `Inventory Cost Value: Rs.${reports.stockValuation.totalCostValuation.toFixed(2)}  |  Retail Value: Rs.${reports.stockValuation.totalRetailValuation.toFixed(2)}`,
    14,
    y
  );
  y += 5;
  doc.text(
    `Customer Pending Dues: Rs.${reports.totalCustomerPending.toFixed(2)}  |  Supplier Pending Payments: Rs.${reports.totalSupplierPending.toFixed(2)}`,
    14,
    y
  );
  y += 8;

  // Section 4: Top Product Sales
  ensureSpace(30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('4. Top Product Sales', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (reports.productSales.length === 0) {
    doc.text('No product sales recorded yet.', 14, y);
    y += 6;
  } else {
    reports.productSales.slice(0, 12).forEach((row, idx) => {
      ensureSpace(7);
      doc.text(
        `${idx + 1}. ${row.productName} — Qty: ${row.qtySold}, Rev: Rs.${row.revenue.toFixed(0)}, COGS: Rs.${row.cogs.toFixed(0)}, Gross Profit: Rs.${row.grossProfit.toFixed(0)}`,
        14,
        y
      );
      y += 5;
    });
  }
  y += 4;

  // Section 5: Staff Performance
  ensureSpace(26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('5. Staff & Technician Performance', 14, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (reports.staffPerformance.length === 0) {
    doc.text('No staff billing or job card activity recorded yet.', 14, y);
  } else {
    reports.staffPerformance.slice(0, 12).forEach((row) => {
      ensureSpace(7);
      doc.text(
        `${row.staffName} — Bills: ${row.invoicesCreated} (Rs.${row.billedRevenue.toFixed(0)}) | Jobs: ${row.jobsAssigned} (${row.jobsCompletedOrDelivered} completed)`,
        14,
        y
      );
      y += 5;
    });
  }

  doc.save(`VGP_Financial_Report_${reports.selectedDate}.pdf`);
}
