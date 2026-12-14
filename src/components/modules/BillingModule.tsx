import type { User } from 'firebase/auth';
import { collection, doc } from 'firebase/firestore';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  PackagePlus,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../lib/firebase';
import {
  createCustomer,
  createInvoice,
  createProduct,
  markInvoicePaid,
} from '../../services/posShopService';
import {
  ALL_BRANCHES_ID,
  type BranchRecord,
  type CustomerRecord,
  DEFAULT_BRANCH_ID,
  DEFAULT_BRANCHES,
  type InvoiceLineItem,
  type InvoicePaymentStatus,
  type InvoiceRecord,
  type PaymentMethod,
  PRODUCT_CATEGORIES,
  type ProductCategory,
  type ProductRecord,
  type ServicePriceRecord,
  SHOP_CALL_NUMBER,
  SHOP_NAME,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
} from '../../types/pos';
import {
  buildWhatsAppBillMessage,
  buildWhatsAppUrl,
  downloadInvoicePdf,
  formatCurrency,
  formatTimestamp,
} from '../../utils/invoiceUtils';

interface BillingModuleProps {
  user: User;
  actorName: string;
  shopName: string;
  shopContact?: ShopContactInfo;
  customers: CustomerRecord[];
  products: ProductRecord[];
  servicePrices: ServicePriceRecord[];
  invoices: InvoiceRecord[];
  canEdit: boolean;
  canSaveToInventory?: boolean;
  canAllowNegativeStock?: boolean;
  branches?: BranchRecord[];
  activeBranchId?: string;
  lockedBranchId?: string;
}

type BillingTab = 'new' | 'history';
type NewProductSaveMode = 'inventory' | 'custom';

function roundMoney(val: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function BillingModule({
  user,
  actorName,
  shopName,
  shopContact = {
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
  },
  customers,
  products,
  servicePrices,
  invoices,
  canEdit,
  canSaveToInventory = true,
  canAllowNegativeStock = false,
  branches = DEFAULT_BRANCHES,
  activeBranchId = ALL_BRANCHES_ID,
  lockedBranchId,
}: BillingModuleProps) {
  const branchList = branches.length > 0 ? branches : DEFAULT_BRANCHES;
  const defaultBranchId =
    lockedBranchId ||
    (activeBranchId && activeBranchId !== ALL_BRANCHES_ID
      ? activeBranchId
      : branchList[0]?.id || DEFAULT_BRANCH_ID);

  const [billBranchId, setBillBranchId] = useState(defaultBranchId);
  const resolvedBillBranchId = lockedBranchId || billBranchId || defaultBranchId;
  const selectedBillBranch =
    branchList.find((b) => b.id === resolvedBillBranchId) ?? branchList[0];

  const callNumber = shopContact.callNumber || SHOP_CALL_NUMBER;
  const whatsappNumber = shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER;
  const [tab, setTab] = useState<BillingTab>(canEdit ? 'new' : 'history');

  // New Invoice Cart State
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [quickCustOpen, setQuickCustOpen] = useState(customers.length === 0);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');

  const [cartItems, setCartItems] = useState<InvoiceLineItem[]>([]);
  const [negativeOverrideIds, setNegativeOverrideIds] = useState<string[]>([]);
  const [recentStockMap, setRecentStockMap] = useState<Record<string, number>>({});
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paymentStatus, setPaymentStatus] = useState<InvoicePaymentStatus>('Paid');
  const [notes, setNotes] = useState('');

  // Existing Product Selector & Search (strictly isolated to selected bill branch)
  const branchProducts = useMemo(
    () =>
      products.filter(
        (p) => (p.branchId || DEFAULT_BRANCH_ID) === resolvedBillBranchId
      ),
    [products, resolvedBillBranchId]
  );

  const [partSearch, setPartSearch] = useState('');
  const [selectedProdId, setSelectedProdId] = useState(branchProducts[0]?.id ?? '');

  useEffect(() => {
    if (lockedBranchId) {
      setBillBranchId(lockedBranchId);
    } else if (activeBranchId && activeBranchId !== ALL_BRANCHES_ID) {
      setBillBranchId(activeBranchId);
      setCartItems((prev) =>
        prev.filter((item) => {
          if (item.itemType !== 'product' || item.refId === 'custom') return true;
          const matched = products.find((p) => p.id === item.refId);
          return !matched || (matched.branchId || DEFAULT_BRANCH_ID) === activeBranchId;
        })
      );
    }
  }, [lockedBranchId, activeBranchId, products]);

  // Inline "+ Add New Product" Drawer inside Billing Page
  const [newProdOpen, setNewProdOpen] = useState(false);
  const [newProdMode, setNewProdMode] = useState<NewProductSaveMode>(
    canSaveToInventory ? 'inventory' : 'custom'
  );
  const [newProdName, setNewProdName] = useState('');
  const [newProdBrand, setNewProdBrand] = useState('');
  const [newProdModel, setNewProdModel] = useState('');
  const [newProdCategory, setNewProdCategory] = useState<ProductCategory>('Mobile Displays');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdBillQty, setNewProdBillQty] = useState('1');
  const [newProdStockReceived, setNewProdStockReceived] = useState('0');
  const [newProdMinAlert, setNewProdMinAlert] = useState('2');
  const [newProdPermitNegative, setNewProdPermitNegative] = useState(false);
  const [newProdBusy, setNewProdBusy] = useState(false);
  const [newProdError, setNewProdError] = useState<string | null>(null);
  const [newProdNotice, setNewProdNotice] = useState<string | null>(null);
  const [newProdSubmissionId, setNewProdSubmissionId] = useState(
    () => doc(collection(db, 'products')).id
  );
  const newProdSubmittingRef = useRef(false);

  // Repair Service Helpers
  const [customServiceName, setCustomServiceName] = useState('');
  const [customServicePrice, setCustomServicePrice] = useState('');
  const [selectedRateId, setSelectedRateId] = useState('');
  const [selectedRatePart, setSelectedRatePart] = useState<
    'display' | 'battery' | 'chargingPort' | 'speaker' | 'motherboard'
  >('display');

  // Idempotent submission lock
  const [submissionKey, setSubmissionKey] = useState(
    () => doc(collection(db, 'invoices')).id
  );
  const submittingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Saved / Selected Invoice Drawer for Print, PDF, and WhatsApp Sharing
  const [activeInvoice, setActiveInvoice] = useState<InvoiceRecord | null>(null);
  const [waNumberOverride, setWaNumberOverride] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);

  // History Search
  const [historySearch, setHistorySearch] = useState('');

  const handleBillBranchChange = (nextBranchId: string) => {
    setBillBranchId(nextBranchId);
    setSelectedProdId('');
    setNewProdNotice(null);
    setError(null);
    setCartItems((prev) =>
      prev.filter((item) => {
        if (item.itemType !== 'product' || item.refId === 'custom') return true;
        const matched = products.find((p) => p.id === item.refId);
        return !matched || (matched.branchId || DEFAULT_BRANCH_ID) === nextBranchId;
      })
    );
  };

  const filteredProducts = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    if (!q) return branchProducts;
    return branchProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.compatibleModelsSearch.toLowerCase().includes(q)
    );
  }, [branchProducts, partSearch]);

  const subtotal = useMemo(
    () => roundMoney(cartItems.reduce((sum, item) => sum + item.lineTotal, 0)),
    [cartItems]
  );
  const numericDiscount = roundMoney(
    Math.min(subtotal, Math.max(0, Number(discount) || 0))
  );
  const finalAmount = roundMoney(Math.max(0, subtotal - numericDiscount));

  const getAvailableStockForRef = (refId: string): number | null => {
    if (!refId || refId === 'custom') return null;
    const found = branchProducts.find((p) => p.id === refId);
    if (found) return found.quantity;
    if (refId in recentStockMap) return recentStockMap[refId];
    return null;
  };

  const addProductToCart = () => {
    const prodId = selectedProdId || filteredProducts[0]?.id || branchProducts[0]?.id;
    const prod = branchProducts.find((p) => p.id === prodId);
    if (!prod) return;

    const existingItem = cartItems.find(
      (item) => item.itemType === 'product' && item.refId === prod.id
    );
    const requestedQty = (existingItem?.quantity ?? 0) + 1;
    const allowNeg =
      canAllowNegativeStock && negativeOverrideIds.includes(prod.id);

    if (prod.quantity < requestedQty && !allowNeg) {
      setError(
        prod.quantity <= 0
          ? `${prod.name} has 0 stock available.${
              canAllowNegativeStock
                ? ' Receive stock or enable negative stock override if permitted.'
                : ''
            }`
          : `Only ${prod.quantity} units available for ${prod.name}.`
      );
      return;
    }
    setError(null);

    setCartItems((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.itemType === 'product' && item.refId === prod.id
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        const current = next[existingIdx];
        const nextQty = current.quantity + 1;
        next[existingIdx] = {
          ...current,
          quantity: nextQty,
          lineTotal: roundMoney(nextQty * current.unitPrice),
        };
        return next;
      }
      return [
        ...prev,
        {
          itemType: 'product',
          refId: prod.id,
          name: `${prod.name} (${prod.brand} ${prod.model})`,
          quantity: 1,
          unitPrice: roundMoney(prod.sellingPrice),
          lineTotal: roundMoney(prod.sellingPrice),
        },
      ];
    });
  };

  const handleSaveAndAddNewProduct = async () => {
    if (newProdSubmittingRef.current || newProdBusy) return;
    setNewProdError(null);
    setNewProdNotice(null);
    setError(null);

    const name = newProdName.trim();
    const brand = newProdBrand.trim();
    const model = newProdModel.trim();
    const sellingPrice = roundMoney(Number(newProdPrice));
    const billQty = Math.trunc(Number(newProdBillQty));
    const stockReceived = Math.max(0, Math.trunc(Number(newProdStockReceived) || 0));
    const minAlert = Math.max(0, Math.trunc(Number(newProdMinAlert) || 0));

    if (!name || !brand || !model) {
      setNewProdError('Product Name, Brand, and Mobile Model are required.');
      return;
    }
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0 || newProdPrice === '') {
      setNewProdError('Enter a valid Selling Price (₹).');
      return;
    }
    if (!Number.isFinite(billQty) || billQty <= 0) {
      setNewProdError('Bill Quantity must be at least 1.');
      return;
    }

    const effectiveMode: NewProductSaveMode =
      newProdMode === 'inventory' && canSaveToInventory ? 'inventory' : 'custom';

    if (effectiveMode === 'inventory') {
      const allowNeg = canAllowNegativeStock && newProdPermitNegative;
      if (stockReceived < billQty && !allowNeg) {
        setNewProdError(
          `Available inventory after receipt (${stockReceived}) is less than Bill Qty (${billQty}). Enter actual Stock Received >= ${billQty}, use "Bill-Only Custom Item"${
            canAllowNegativeStock ? ', or permit negative stock override below.' : '.'
          }`
        );
        return;
      }
    }

    newProdSubmittingRef.current = true;
    setNewProdBusy(true);

    try {
      let itemRefId = 'custom';
      let displayLabel = `${name} (${brand} ${model})`;

      if (effectiveMode === 'inventory') {
        const created = await createProduct(
          user,
          actorName,
          {
            name,
            category: newProdCategory,
            brand,
            model,
            compatibleModels: [model],
            imageData: '',
            imageUrl: '',
            // Strictly record ONLY actual stock received (never auto-increase from billQty)
            quantity: stockReceived,
            minStockAlert: minAlert,
            sellingPrice,
            branchId: selectedBillBranch?.id ?? resolvedBillBranchId,
            branchName: selectedBillBranch?.name,
          },
          newProdSubmissionId
        );
        itemRefId = created.id;
        displayLabel = `${created.name} (${created.brand} ${created.model})`;
        setRecentStockMap((prev) => ({ ...prev, [created.id]: created.quantity }));
        setSelectedProdId(created.id);

        if (canAllowNegativeStock && newProdPermitNegative) {
          setNegativeOverrideIds((prev) =>
            prev.includes(created.id) ? prev : [...prev, created.id]
          );
        }
      }

      // Immediately append to current bill without clearing existing items or customer
      setCartItems((prev) => {
        if (itemRefId !== 'custom') {
          const idx = prev.findIndex(
            (i) => i.itemType === 'product' && i.refId === itemRefId
          );
          if (idx >= 0) {
            const next = [...prev];
            const updatedQty = next[idx].quantity + billQty;
            next[idx] = {
              ...next[idx],
              quantity: updatedQty,
              unitPrice: sellingPrice,
              lineTotal: roundMoney(updatedQty * sellingPrice),
            };
            return next;
          }
        }
        return [
          ...prev,
          {
            itemType: 'product',
            refId: itemRefId,
            name: displayLabel,
            quantity: billQty,
            unitPrice: sellingPrice,
            lineTotal: roundMoney(billQty * sellingPrice),
          },
        ];
      });

      setNewProdNotice(
        effectiveMode === 'inventory'
          ? `Saved "${name}" to Inventory (Stock: ${stockReceived}) and added ${billQty} to current bill.`
          : `Added bill-only item "${name}" (Qty: ${billQty}) to current bill.`
      );

      // Reset form cleanly for adding another new product if desired
      setNewProdName('');
      setNewProdBrand('');
      setNewProdModel('');
      setNewProdPrice('');
      setNewProdBillQty('1');
      setNewProdStockReceived('0');
      setNewProdPermitNegative(false);
      setNewProdSubmissionId(doc(collection(db, 'products')).id);
    } catch (err) {
      setNewProdError(
        err instanceof Error ? err.message : 'Unable to save product and add to bill.'
      );
    } finally {
      newProdSubmittingRef.current = false;
      setNewProdBusy(false);
    }
  };

  const addServiceFromRateCard = () => {
    const rate = servicePrices.find((r) => r.id === selectedRateId);
    if (!rate) return;
    const partMap = {
      display: { label: `Display (${rate.displayGrade})`, price: rate.displayPrice },
      battery: { label: 'Battery Replacement', price: rate.batteryPrice },
      chargingPort: { label: 'Charging Port Repair', price: rate.chargingPortPrice },
      speaker: { label: 'Speaker Replacement', price: rate.speakerPrice },
      motherboard: { label: 'Motherboard Repair', price: rate.motherboardPrice },
    }[selectedRatePart];

    const unitPrice = roundMoney(partMap.price + rate.labourCharge);
    setCartItems((prev) => [
      ...prev,
      {
        itemType: 'service',
        refId: rate.id,
        name: `${rate.brand} ${rate.model} - ${partMap.label}`,
        quantity: 1,
        unitPrice,
        lineTotal: unitPrice,
      },
    ]);
  };

  const addCustomService = () => {
    const name = customServiceName.trim();
    const price = roundMoney(Math.max(0, Number(customServicePrice) || 0));
    if (!name) return;
    setCartItems((prev) => [
      ...prev,
      {
        itemType: 'service',
        refId: 'custom',
        name,
        quantity: 1,
        unitPrice: price,
        lineTotal: price,
      },
    ]);
    setCustomServiceName('');
    setCustomServicePrice('');
  };

  const toggleItemNegativeOverride = (refId: string) => {
    if (!canAllowNegativeStock || !refId || refId === 'custom') return;
    setNegativeOverrideIds((prev) =>
      prev.includes(refId) ? prev.filter((id) => id !== refId) : [...prev, refId]
    );
    setError(null);
  };

  const updateCartRow = (
    index: number,
    field: 'quantity' | 'unitPrice',
    value: string
  ) => {
    const current = cartItems[index];
    if (!current) return;

    if (
      field === 'quantity' &&
      current.itemType === 'product' &&
      current.refId !== 'custom'
    ) {
      const requestedQty = Math.max(1, Math.trunc(Number(value) || 1));
      const available = getAvailableStockForRef(current.refId);
      const allowNeg =
        canAllowNegativeStock && negativeOverrideIds.includes(current.refId);
      if (available !== null && requestedQty > available && !allowNeg) {
        setError(
          `Only ${available} units available in stock for ${current.name}.`
        );
        return;
      }
      setError(null);
    }

    setCartItems((prev) => {
      const next = [...prev];
      const item = next[index];
      if (!item) return prev;
      const qty =
        field === 'quantity'
          ? Math.max(1, Math.trunc(Number(value) || 1))
          : item.quantity;
      const price =
        field === 'unitPrice'
          ? roundMoney(Math.max(0, Number(value) || 0))
          : item.unitPrice;
      next[index] = {
        ...item,
        quantity: qty,
        unitPrice: price,
        lineTotal: roundMoney(qty * price),
      };
      return next;
    });
  };

  const removeCartRow = (index: number) => {
    setCartItems((prev) => prev.filter((_, i) => i !== index));
    setError(null);
  };

  const openInvoiceInspector = (inv: InvoiceRecord) => {
    setActiveInvoice(inv);
    setWaNumberOverride(inv.customerWhatsapp || inv.customerPhone);
    setCopiedMsg(false);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || saving) return;
    setError(null);
    submittingRef.current = true;
    setSaving(true);

    try {
      if (cartItems.length === 0) {
        throw new Error('Add at least one repair service or product to create a bill.');
      }

      // Final client-side stock validation before calling Firestore transaction
      for (const item of cartItems) {
        if (item.itemType === 'product' && item.refId !== 'custom') {
          const available = getAvailableStockForRef(item.refId);
          const allowNeg =
            canAllowNegativeStock && negativeOverrideIds.includes(item.refId);
          if (available !== null && available < item.quantity && !allowNeg) {
            throw new Error(
              `Insufficient stock for ${item.name}. Available: ${available}, Requested: ${item.quantity}.`
            );
          }
        }
      }

      let resolvedCustomerId = customerId || customers[0]?.id || '';
      if (quickCustOpen) {
        const created = await createCustomer(user, {
          name: quickCustName,
          phone: quickCustPhone,
          whatsappNumber: quickCustPhone,
          address: '',
          notes: '',
        });
        resolvedCustomerId = created.id;
        setCustomerId(created.id);
        setQuickCustOpen(false);
        setQuickCustName('');
        setQuickCustPhone('');
      }

      if (!resolvedCustomerId) {
        throw new Error('Select or create a customer for this invoice.');
      }

      const saved = await createInvoice(
        user,
        actorName,
        {
          customerId: resolvedCustomerId,
          items: cartItems,
          discount: numericDiscount,
          paymentMethod,
          paymentStatus,
          notes,
          branchId: selectedBillBranch?.id ?? resolvedBillBranchId,
          branchName: selectedBillBranch?.name,
          allowNegativeStockProductIds: canAllowNegativeStock
            ? negativeOverrideIds
            : [],
        },
        submissionKey
      );

      // Reset cart & regenerate submissionKey for the next bill
      setCartItems([]);
      setNegativeOverrideIds([]);
      setDiscount('0');
      setNotes('');
      setNewProdNotice(null);
      setSubmissionKey(doc(collection(db, 'invoices')).id);
      openInvoiceInspector(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save invoice.');
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter(
      (inv) =>
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerPhone.toLowerCase().includes(q) ||
        (inv.branchName || '').toLowerCase().includes(q)
    );
  }, [invoices, historySearch]);

  const activeInvoiceBranch = activeInvoice
    ? branchList.find(
        (b) => b.id === (activeInvoice.branchId || DEFAULT_BRANCH_ID)
      )
    : undefined;

  const activeWhatsAppMsg = activeInvoice
    ? buildWhatsAppBillMessage(
        activeInvoice,
        shopName || SHOP_NAME,
        {
          callNumber,
          whatsappNumber,
        },
        activeInvoiceBranch?.address
      )
    : '';
  const activeWhatsAppUrl = activeInvoice
    ? buildWhatsAppUrl(
        waNumberOverride || activeInvoice.customerWhatsapp || activeInvoice.customerPhone,
        activeWhatsAppMsg
      )
    : '#';

  const handleCopyMessage = async () => {
    if (!activeWhatsAppMsg) return;
    try {
      await navigator.clipboard.writeText(activeWhatsAppMsg);
      setCopiedMsg(true);
    } catch {
      // Clipboard blocked in sandbox; user can copy manually
    }
  };

  const parsedNewStock = Math.max(0, Math.trunc(Number(newProdStockReceived) || 0));
  const parsedNewBillQty = Math.max(1, Math.trunc(Number(newProdBillQty) || 1));
  const newProdShortStock =
    newProdMode === 'inventory' &&
    canSaveToInventory &&
    parsedNewStock < parsedNewBillQty;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">POS Billing &amp; Invoices</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Generate bills for repairs and accessories, download PDFs, print, and share on
            WhatsApp.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          {canEdit && (
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                tab === 'new'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              New Bill
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
              tab === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bill History ({invoices.length})
          </button>
        </div>
      </div>

      {/* TAB 1: NEW BILL */}
      {tab === 'new' && canEdit && (
        <form
          onSubmit={handleCreateInvoice}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print"
        >
          {/* Left Builder */}
          <div className="lg:col-span-7 space-y-5">
            {/* Billing Branch Selection */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Billing Branch</h2>
                  <p className="text-xs text-slate-500">
                    Deducts stock and saves invoice strictly under this branch.
                  </p>
                </div>
              </div>
              <select
                value={resolvedBillBranchId}
                disabled={Boolean(lockedBranchId)}
                onChange={(e) => handleBillBranchChange(e.target.value)}
                aria-label="Billing branch"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-600"
              >
                {branchList.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </section>

            {/* Customer Selection */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">1. Customer</h2>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen((v) => !v)}
                  className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {quickCustOpen ? 'Select Existing Customer' : 'Add New Customer'}
                  </span>
                </button>
              </div>

              {quickCustOpen ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={quickCustName}
                    onChange={(e) => setQuickCustName(e.target.value)}
                    placeholder="Customer Name *"
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    maxLength={20}
                    value={quickCustPhone}
                    onChange={(e) => setQuickCustPhone(e.target.value)}
                    placeholder="Customer Mobile / WhatsApp *"
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              ) : (
                <select
                  required
                  value={customerId || customers[0]?.id || ''}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              )}
            </section>

            {/* 2. Add Spare Parts & Accessories (Existing + Inline New Product) */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    2. Add Spare Parts &amp; Accessories
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select existing inventory or create a new product directly inside this bill.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNewProdOpen((v) => !v);
                    setNewProdError(null);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    newProdOpen
                      ? 'border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                      : 'bg-blue-700 hover:bg-blue-800 text-white'
                  }`}
                >
                  {newProdOpen ? (
                    <>
                      <X className="w-4 h-4" />
                      <span>Close New Product Form</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>+ Add New Product</span>
                    </>
                  )}
                </button>
              </div>

              {/* Existing Inventory Parts Selector */}
              {branchProducts.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-600">
                  No stock products in{' '}
                  <strong>{selectedBillBranch?.name || resolvedBillBranchId}</strong> yet.
                  Click{' '}
                  <span className="font-semibold text-blue-700">+ Add New Product</span> above
                  to create and bill one right now.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={partSearch}
                      onChange={(e) => setPartSearch(e.target.value)}
                      placeholder="Filter parts by name, brand, or compatible model (e.g. Vivo Y20)..."
                      className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <select
                      value={selectedProdId || filteredProducts[0]?.id || ''}
                      onChange={(e) => setSelectedProdId(e.target.value)}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    >
                      {filteredProducts.length === 0 ? (
                        <option value="">No matching stock parts...</option>
                      ) : (
                        filteredProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.brand} {p.model} (Stock: {p.quantity} ·{' '}
                            {formatCurrency(p.sellingPrice)})
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      type="button"
                      disabled={filteredProducts.length === 0}
                      onClick={addProductToCart}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Item</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Inline New Product Creation Form (without leaving Billing Page) */}
              {newProdOpen && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-blue-100">
                    <div className="flex items-center gap-2">
                      <PackagePlus className="w-4 h-4 text-blue-700 shrink-0" />
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Create New Product &amp; Add to Bill
                        </h3>
                        <p className="text-xs text-slate-600">
                          Add to Stock Management for future bills or bill as a one-time custom
                          item. Purchase cost stays private.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Save Mode Switcher */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={!canSaveToInventory}
                      onClick={() => setNewProdMode('inventory')}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        newProdMode === 'inventory' && canSaveToInventory
                          ? 'bg-white border-blue-600 ring-1 ring-blue-600 text-slate-900'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <p className="text-xs font-bold">Save to Inventory &amp; Add to Bill</p>
                      <p className="text-[11px] text-slate-500">
                        {canSaveToInventory
                          ? 'Available in Stock Management & future bills'
                          : 'Requires Stock Management permission'}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setNewProdMode('custom')}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        newProdMode === 'custom' || !canSaveToInventory
                          ? 'bg-white border-blue-600 ring-1 ring-blue-600 text-slate-900'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <p className="text-xs font-bold">Bill-Only Custom Item</p>
                      <p className="text-[11px] text-slate-500">
                        Adds only to this bill without modifying inventory
                      </p>
                    </button>
                  </div>

                  {/* Core Product Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Product Name *
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={newProdName}
                        onChange={(e) => setNewProdName(e.target.value)}
                        placeholder="e.g. OLED Display Combo / 33W Charger"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Category *
                      </label>
                      <select
                        value={newProdCategory}
                        onChange={(e) =>
                          setNewProdCategory(e.target.value as ProductCategory)
                        }
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                      >
                        {PRODUCT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Brand *
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={newProdBrand}
                        onChange={(e) => setNewProdBrand(e.target.value)}
                        placeholder="e.g. Vivo / Samsung / Realme"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Mobile Model *
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={newProdModel}
                        onChange={(e) => setNewProdModel(e.target.value)}
                        placeholder="e.g. Y20 / A14 / Universal"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Selling Price (₹) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={newProdPrice}
                        onChange={(e) => setNewProdPrice(e.target.value)}
                        placeholder="0.00"
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Quantity (For This Bill) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={newProdBillQty}
                        onChange={(e) => setNewProdBillQty(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Inventory Stock Receipt Fields (never auto-inflated from bill qty) */}
                  {newProdMode === 'inventory' && canSaveToInventory && (
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Actual Stock Received (Qty)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={newProdStockReceived}
                            onChange={(e) => setNewProdStockReceived(e.target.value)}
                            className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-sm tabular-nums"
                          />
                          <p className="text-[11px] text-slate-500 mt-1">
                            Enter only physical stock received. Billing never auto-adds stock.
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Minimum Stock Alert
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={newProdMinAlert}
                            onChange={(e) => setNewProdMinAlert(e.target.value)}
                            className="w-full min-h-[42px] px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-sm tabular-nums"
                          />
                        </div>
                      </div>

                      {newProdShortStock && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs text-amber-900">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <p>
                              Received stock ({parsedNewStock}) is less than Bill Qty (
                              {parsedNewBillQty}). Remaining stock after billing would be{' '}
                              <span className="font-bold tabular-nums">
                                {parsedNewStock - parsedNewBillQty}
                              </span>
                              .
                            </p>
                          </div>
                          {canAllowNegativeStock && (
                            <label className="flex items-center gap-2 font-semibold text-slate-900 cursor-pointer pt-1">
                              <input
                                type="checkbox"
                                checked={newProdPermitNegative}
                                onChange={(e) => setNewProdPermitNegative(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-300 text-blue-700"
                              />
                              <span>
                                Permit negative stock for this item (Authorized Admin override)
                              </span>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {newProdError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                    >
                      {newProdError}
                    </div>
                  )}

                  {newProdNotice && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{newProdNotice}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setNewProdOpen(false);
                        setNewProdError(null);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      disabled={newProdBusy}
                      onClick={() => void handleSaveAndAddNewProduct()}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{newProdBusy ? 'Saving...' : 'Save & Add to Bill'}</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Add Repair Services */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-slate-500" />
                <span>3. Add Repair Services</span>
              </h2>

              {servicePrices.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-700">
                    From Private Service Rate Card
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <select
                      value={selectedRateId}
                      onChange={(e) => setSelectedRateId(e.target.value)}
                      className="sm:col-span-6 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                    >
                      <option value="">Select model rate card...</option>
                      {servicePrices.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.brand} {sp.model} ({sp.displayGrade})
                        </option>
                      ))}
                    </select>
                    <select
                      value={selectedRatePart}
                      onChange={(e) =>
                        setSelectedRatePart(
                          e.target.value as
                            | 'display'
                            | 'battery'
                            | 'chargingPort'
                            | 'speaker'
                            | 'motherboard'
                        )
                      }
                      className="sm:col-span-4 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                    >
                      <option value="display">Display + Labour</option>
                      <option value="battery">Battery + Labour</option>
                      <option value="chargingPort">Charging Port + Labour</option>
                      <option value="speaker">Speaker + Labour</option>
                      <option value="motherboard">Motherboard + Labour</option>
                    </select>
                    <button
                      type="button"
                      disabled={!selectedRateId}
                      onClick={addServiceFromRateCard}
                      className="sm:col-span-2 min-h-[42px] px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  maxLength={120}
                  value={customServiceName}
                  onChange={(e) => setCustomServiceName(e.target.value)}
                  placeholder="Custom service (e.g. Display Replacement / Water Damage)"
                  className="sm:col-span-6 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={customServicePrice}
                  onChange={(e) => setCustomServicePrice(e.target.value)}
                  placeholder="Charge (₹)"
                  className="sm:col-span-3 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
                <button
                  type="button"
                  onClick={addCustomService}
                  className="sm:col-span-3 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Service</span>
                </button>
              </div>
            </section>
          </div>

          {/* Right Cart & Checkout */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Invoice Summary</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {cartItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Add products or repair services on the left to build the invoice.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                {cartItems.map((item, idx) => {
                  const isInventoryProd =
                    item.itemType === 'product' && item.refId !== 'custom';
                  const availStock = isInventoryProd
                    ? getAvailableStockForRef(item.refId)
                    : null;
                  const isOverStock =
                    availStock !== null && item.quantity > availStock;
                  const negPermitted =
                    isInventoryProd && negativeOverrideIds.includes(item.refId);

                  return (
                    <div key={`${item.refId}-${idx}`} className="py-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500 capitalize">
                            {item.itemType === 'product'
                              ? item.refId === 'custom'
                                ? 'Bill-only custom item'
                                : `Inventory product${
                                    availStock !== null ? ` · Stock: ${availStock}` : ''
                                  }`
                              : 'Repair service'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCartRow(idx)}
                          aria-label="Remove item"
                          className="text-slate-400 hover:text-red-700 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 items-center">
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => updateCartRow(idx, 'quantity', e.target.value)}
                          aria-label="Quantity"
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) => updateCartRow(idx, 'unitPrice', e.target.value)}
                          aria-label="Unit price"
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 text-xs tabular-nums"
                        />
                        <p className="text-right text-xs font-bold text-slate-900 tabular-nums">
                          {formatCurrency(item.lineTotal)}
                        </p>
                      </div>

                      {isInventoryProd && isOverStock && (
                        <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] text-amber-900 space-y-1">
                          <p>
                            Bill qty ({item.quantity}) exceeds available stock ({availStock}).
                          </p>
                          {canAllowNegativeStock && (
                            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                              <input
                                type="checkbox"
                                checked={negPermitted}
                                onChange={() => toggleItemNegativeOverride(item.refId)}
                                className="w-3.5 h-3.5 rounded border-slate-300"
                              />
                              <span>Permit negative stock</span>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-3 pt-4 border-t border-slate-100 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <label htmlFor="billDiscount" className="text-slate-600">
                  Discount (₹)
                </label>
                <input
                  id="billDiscount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-28 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-right text-sm tabular-nums"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-base font-bold">
                <span>Final Amount</span>
                <span className="text-blue-700 tabular-nums">
                  {formatCurrency(finalAmount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Credit">Credit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Status
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) =>
                    setPaymentStatus(e.target.value as InvoicePaymentStatus)
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
            </div>

            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Warranty or invoice note (optional)"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving || cartItems.length === 0}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
            >
              {saving ? 'Saving Invoice...' : 'Save & Generate Invoice'}
            </button>
          </section>
        </form>
      )}

      {/* TAB 2: BILL HISTORY */}
      {tab === 'history' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden no-print">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search invoice #, customer name, or mobile..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
              />
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {filteredInvoices.length} invoices
            </span>
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">No invoices found</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-blue-700">
                        {inv.invoiceNumber}
                      </span>
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                        {branchList.find((b) => b.id === (inv.branchId || DEFAULT_BRANCH_ID))
                          ?.code || 'PAYUR'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                          inv.paymentStatus === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {inv.paymentStatus}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">
                      {inv.customerName} ·{' '}
                      <span className="font-mono text-xs">{inv.customerPhone}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {formatTimestamp(inv.createdAt)} · {inv.paymentMethod} ·{' '}
                      {inv.items.length} items
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-base font-bold text-slate-900 tabular-nums mr-2">
                      {formatCurrency(inv.finalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openInvoiceInspector(inv)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Invoice &amp; WhatsApp</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* INVOICE MODAL: Print + PDF + WhatsApp Bill Sharing */}
      {activeInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-3xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[94vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between no-print">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Invoice {activeInvoice.invoiceNumber}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveInvoice(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Printable Invoice Area */}
              <div className="print-invoice-area border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {activeInvoice.branchName || shopName || SHOP_NAME}
                    </h3>
                    {activeInvoiceBranch?.address && (
                      <p className="text-xs text-slate-600 mt-0.5">
                        {activeInvoiceBranch.address}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1">
                      <a
                        href={buildWhatsAppUrl(
                          whatsappNumber,
                          `Hello ${shopName || SHOP_NAME}! Enquiry regarding invoice ${activeInvoice.invoiceNumber}.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline tabular-nums"
                      >
                        <MessageCircle className="w-3 h-3 shrink-0" />
                        <span>WhatsApp: {whatsappNumber}</span>
                      </a>
                    </div>
                  </div>
                  <div className="sm:text-right text-xs">
                    <p className="font-mono font-bold text-slate-900 text-sm">
                      {activeInvoice.invoiceNumber}
                    </p>
                    <p className="text-slate-500 tabular-nums">
                      {formatTimestamp(activeInvoice.createdAt)}
                    </p>
                    <p className="mt-1 font-semibold text-slate-800">
                      {activeInvoice.paymentMethod} · {activeInvoice.paymentStatus}
                    </p>
                  </div>
                </div>

                <div className="text-xs">
                  <p className="text-slate-500">Billed To</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {activeInvoice.customerName}
                  </p>
                  <p className="font-mono text-slate-600">{activeInvoice.customerPhone}</p>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Item / Service</th>
                        <th className="text-right px-3 py-2 font-semibold">Qty</th>
                        <th className="text-right px-3 py-2 font-semibold">Rate</th>
                        <th className="text-right px-3 py-2 font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeInvoice.items.map((item, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 text-slate-900 font-medium">
                            {item.name}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{item.quantity}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatCurrency(item.unitPrice)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {formatCurrency(item.lineTotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col items-end gap-1 text-xs pt-2">
                  <p className="text-slate-600 tabular-nums">
                    Subtotal: {formatCurrency(activeInvoice.subtotal)}
                  </p>
                  {activeInvoice.discount > 0 && (
                    <p className="text-slate-600 tabular-nums">
                      Discount: -{formatCurrency(activeInvoice.discount)}
                    </p>
                  )}
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    Final Amount: {formatCurrency(activeInvoice.finalAmount)}
                  </p>
                </div>

                {/* Bill Footer */}
                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {activeInvoice.branchName || shopName || SHOP_NAME} · Thank you for your business!
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Prepared by {activeInvoice.createdByName}
                      {activeInvoiceBranch?.address ? ` · ${activeInvoiceBranch.address}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <a
                      href={buildWhatsAppUrl(
                        whatsappNumber,
                        `Hello ${shopName || SHOP_NAME}! Enquiry regarding invoice ${activeInvoice.invoiceNumber}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline tabular-nums"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>WhatsApp: {whatsappNumber}</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Action Buttons (Print + PDF + Mark Paid) */}
              <div className="flex flex-wrap gap-2.5 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadInvoicePdf(
                      activeInvoice,
                      shopName || SHOP_NAME,
                      {
                        callNumber,
                        whatsappNumber,
                      },
                      activeInvoiceBranch?.address
                    )
                  }
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PDF</span>
                </button>
                {canEdit && activeInvoice.paymentStatus === 'Pending' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markInvoicePaid(user, activeInvoice, 'Cash');
                      setActiveInvoice((prev) =>
                        prev ? { ...prev, paymentStatus: 'Paid', paymentMethod: 'Cash' } : null
                      );
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Mark Paid (Cash)</span>
                  </button>
                )}
              </div>

              {/* WhatsApp Bill Sharing Panel */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3 no-print">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-emerald-700" />
                      <span>WhatsApp Bill Sharing</span>
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Shop WhatsApp:{' '}
                      <span className="font-semibold tabular-nums">{whatsappNumber}</span>. Send
                      this bill directly to the customer on WhatsApp below.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Customer WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={waNumberOverride}
                      onChange={(e) => setWaNumberOverride(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={activeWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open WhatsApp to Send</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyMessage()}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedMsg ? 'Copied' : 'Copy Text'}</span>
                    </button>
                  </div>
                </div>

                <pre className="text-[11px] font-mono bg-white border border-slate-200 rounded-xl p-3 whitespace-pre-wrap text-slate-700 max-h-40 overflow-y-auto">
                  {activeWhatsAppMsg}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
