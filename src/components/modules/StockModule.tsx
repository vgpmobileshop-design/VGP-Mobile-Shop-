import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowDownUp,
  Edit3,
  History,
  ImagePlus,
  Layers,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  adjustProductStock,
  compressProductImage,
  createProduct,
  saveModelGroup,
  updateProduct,
} from '../../services/posShopService';
import {
  ALL_BRANCHES_ID,
  type BranchRecord,
  DEFAULT_BRANCH_ID,
  DEFAULT_BRANCHES,
  type ModelGroupRecord,
  PRODUCT_CATEGORIES,
  type ProductCategory,
  type ProductRecord,
  type PurchaseRecord,
  type StockMovementRecord,
} from '../../types/pos';
import { formatCurrency, formatTimestamp } from '../../utils/invoiceUtils';

interface StockModuleProps {
  user: User;
  actorName: string;
  products: ProductRecord[];
  modelGroups: ModelGroupRecord[];
  stockMovements: StockMovementRecord[];
  purchases: PurchaseRecord[];
  canEdit: boolean;
  canViewRates: boolean;
  branches?: BranchRecord[];
  activeBranchId?: string;
  lockedBranchId?: string;
}

type StockTab = 'inventory' | 'groups' | 'movements';

export function StockModule({
  user,
  actorName,
  products,
  modelGroups,
  stockMovements,
  purchases,
  canEdit,
  canViewRates,
  branches = DEFAULT_BRANCHES,
  activeBranchId = ALL_BRANCHES_ID,
  lockedBranchId,
}: StockModuleProps) {
  const branchList = branches.length > 0 ? branches : DEFAULT_BRANCHES;
  const defaultBranchId =
    lockedBranchId ||
    (activeBranchId && activeBranchId !== ALL_BRANCHES_ID
      ? activeBranchId
      : branchList[0]?.id || DEFAULT_BRANCH_ID);

  const [tab, setTab] = useState<StockTab>('inventory');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null);
  const [prodBranchId, setProdBranchId] = useState(defaultBranchId);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Mobile Displays');
  const [prodBrand, setProdBrand] = useState('');
  const [prodModel, setProdModel] = useState('');
  const [prodCompatText, setProdCompatText] = useState('');
  const [prodQty, setProdQty] = useState('0');
  const [prodMinAlert, setProdMinAlert] = useState('2');
  const [prodSellingPrice, setProdSellingPrice] = useState('0');
  const [prodImageData, setProdImageData] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [savingProd, setSavingProd] = useState(false);
  const [prodError, setProdError] = useState<string | null>(null);

  // Stock adjustment modal
  const [adjustTarget, setAdjustTarget] = useState<ProductRecord | null>(null);
  const [adjustDir, setAdjustDir] = useState<'IN' | 'OUT'>('IN');
  const [adjustAmt, setAdjustAmt] = useState('1');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  // Compatible model group modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ModelGroupRecord | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupBrand, setGroupBrand] = useState('');
  const [groupModelsText, setGroupModelsText] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.quantity <= p.minStockAlert).length,
    [products]
  );

  // Build map of supplier rates per product from immutable purchase history
  const supplierRatesByProduct = useMemo(() => {
    const map = new Map<
      string,
      { supplierId: string; supplierName: string; rate: number; date: string }[]
    >();
    for (const p of purchases) {
      for (const item of p.items) {
        const list = map.get(item.productId) ?? [];
        const existing = list.find((x) => x.supplierId === p.supplierId);
        if (!existing) {
          list.push({
            supplierId: p.supplierId,
            supplierName: p.supplierName,
            rate: item.purchaseRate,
            date: p.purchaseDate,
          });
          map.set(item.productId, list);
        }
      }
    }
    return map;
  }, [purchases]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (lowStockOnly && p.quantity > p.minStockAlert) return false;
      if (!q) return true;
      return (
        p.compatibleModelsSearch.includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.compatibleModels.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [products, categoryFilter, lowStockOnly, search]);

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProdBranchId(defaultBranchId);
    setProdName('');
    setProdCategory('Mobile Displays');
    setProdBrand('');
    setProdModel('');
    setProdCompatText('');
    setProdQty('0');
    setProdMinAlert('2');
    setProdSellingPrice('0');
    setProdImageData('');
    setProdImageUrl('');
    setProdError(null);
    setProductModalOpen(true);
  };

  const openEditProduct = (p: ProductRecord) => {
    setEditingProduct(p);
    setProdBranchId(lockedBranchId || p.branchId || defaultBranchId);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdBrand(p.brand);
    setProdModel(p.model);
    setProdCompatText(p.compatibleModels.join(', '));
    setProdQty(String(p.quantity));
    setProdMinAlert(String(p.minStockAlert));
    setProdSellingPrice(String(p.sellingPrice));
    setProdImageData(p.imageData);
    setProdImageUrl(p.imageUrl);
    setProdError(null);
    setProductModalOpen(true);
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProdError(null);
    try {
      const compressed = await compressProductImage(file);
      setProdImageData(compressed);
    } catch (err) {
      setProdError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const applyModelGroupToForm = (group: ModelGroupRecord) => {
    const existing = prodCompatText
      .split(/[,/\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = Array.from(new Set([...existing, ...group.models]));
    setProdCompatText(merged.join(', '));
    if (!prodBrand.trim()) setProdBrand(group.brand);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProd) return;
    setProdError(null);
    setSavingProd(true);

    const compatList = prodCompatText
      .split(/[,/\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const targetBranchId = lockedBranchId || prodBranchId || defaultBranchId;
    const selectedBranch =
      branchList.find((b) => b.id === targetBranchId) ?? branchList[0];

    try {
      if (editingProduct) {
        await updateProduct(user, editingProduct, {
          name: prodName,
          category: prodCategory,
          brand: prodBrand,
          model: prodModel,
          compatibleModels: compatList,
          imageData: prodImageData,
          imageUrl: prodImageUrl,
          minStockAlert: Number(prodMinAlert) || 0,
          sellingPrice: Number(prodSellingPrice) || 0,
          branchId: selectedBranch?.id ?? targetBranchId,
          branchName: selectedBranch?.name,
        });
      } else {
        await createProduct(user, actorName, {
          name: prodName,
          category: prodCategory,
          brand: prodBrand,
          model: prodModel,
          compatibleModels: compatList,
          imageData: prodImageData,
          imageUrl: prodImageUrl,
          quantity: Number(prodQty) || 0,
          minStockAlert: Number(prodMinAlert) || 0,
          sellingPrice: Number(prodSellingPrice) || 0,
          branchId: selectedBranch?.id ?? targetBranchId,
          branchName: selectedBranch?.name,
        });
      }
      setProductModalOpen(false);
    } catch (err) {
      setProdError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSavingProd(false);
    }
  };

  const handleStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || adjusting) return;
    setAdjustError(null);
    setAdjusting(true);
    try {
      await adjustProductStock(
        user,
        actorName,
        adjustTarget.id,
        adjustDir,
        Number(adjustAmt) || 0,
        adjustReason
      );
      setAdjustTarget(null);
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : 'Unable to update stock.');
    } finally {
      setAdjusting(false);
    }
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingGroup) return;
    setGroupError(null);
    setSavingGroup(true);
    const models = groupModelsText
      .split(/[,/\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      await saveModelGroup(user, groupName, groupBrand, models, editingGroup ?? undefined);
      setGroupModalOpen(false);
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : 'Unable to save model group.');
    } finally {
      setSavingGroup(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Stock &amp; Spare Parts</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track spare parts, accessories, compatible phone models, and stock movements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingGroup(null);
                  setGroupName('');
                  setGroupBrand('');
                  setGroupModelsText('');
                  setGroupError(null);
                  setGroupModalOpen(true);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>Model Group</span>
              </button>
              <button
                type="button"
                onClick={openCreateProduct}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            tab === 'inventory'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Inventory ({products.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('groups')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            tab === 'groups'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Compatible Groups ({modelGroups.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('movements')}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            tab === 'movements'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Stock Movements ({stockMovements.length})</span>
        </button>
      </div>

      {/* TAB 1: INVENTORY */}
      {tab === 'inventory' && (
        <div className="space-y-4">
          {lowStockCount > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  <strong>{lowStockCount}</strong>{' '}
                  {lowStockCount === 1 ? 'product is' : 'products are'} at or below minimum stock alert.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLowStockOnly((v) => !v)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-medium text-amber-900 cursor-pointer"
              >
                {lowStockOnly ? 'Show All Stock' : 'Filter Low Stock'}
              </button>
            </div>
          )}

          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by model or compatible model (e.g. Vivo Y20)..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | ProductCategory)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
              >
                <option value="All">All Categories</option>
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
              <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">No matching products</p>
              <p className="text-xs text-slate-500 mt-1">
                Add spare parts or accessories, or adjust your model search filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProducts.map((p) => {
                const isLow = p.quantity <= p.minStockAlert;
                const imgSrc = p.imageData || p.imageUrl;
                const supplierRates = supplierRatesByProduct.get(p.id) ?? [];

                return (
                  <article
                    key={p.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-6 h-6 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs text-slate-500">
                            {p.category} · {p.brand} {p.model}
                          </p>
                          <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                            {branchList.find((b) => b.id === (p.branchId || DEFAULT_BRANCH_ID))
                              ?.code || 'PAYUR'}
                          </span>
                        </div>
                        <h2 className="text-sm font-bold text-slate-900 truncate mt-0.5">
                          {p.name}
                        </h2>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums ${
                              isLow
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            Stock: {p.quantity}
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            Min: {p.minStockAlert}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 tabular-nums">
                            Sell: {formatCurrency(p.sellingPrice)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {p.compatibleModels.length > 0 && (
                      <div className="text-xs text-slate-600 border-t border-slate-100 pt-3">
                        <span className="font-semibold text-slate-800">Compatible: </span>
                        <span>{p.compatibleModels.join(' / ')}</span>
                      </div>
                    )}

                    {canViewRates && (p.latestPurchaseRate > 0 || supplierRates.length > 0) && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                        <p className="font-semibold text-slate-800">
                          Latest Purchase Rate:{' '}
                          <span className="tabular-nums">
                            {formatCurrency(p.latestPurchaseRate)}
                          </span>{' '}
                          {p.latestSupplierName ? `(${p.latestSupplierName})` : ''}
                        </p>
                        {supplierRates.length > 0 && (
                          <p className="text-slate-600">
                            Supplier Rates:{' '}
                            {supplierRates
                              .map((sr) => `${sr.supplierName} – ${formatCurrency(sr.rate)}`)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    )}

                    {canEdit && (
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(p);
                            setAdjustDir('IN');
                            setAdjustAmt('1');
                            setAdjustReason('');
                            setAdjustError(null);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowDownUp className="w-3.5 h-3.5" />
                          <span>Stock In / Out</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPATIBLE MODEL GROUPS */}
      {tab === 'groups' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {modelGroups.length === 0 ? (
            <div className="p-10 text-center">
              <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">
                No compatible model groups yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Create groups like &quot;Vivo Y20 / Y20s&quot; or &quot;Vivo Y21 / Y51 / Y52&quot; for fast product tagging.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {modelGroups.map((g) => (
                <div
                  key={g.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {g.groupName} <span className="text-xs font-normal text-slate-500">· {g.brand}</span>
                    </p>
                    <p className="text-xs text-slate-600 mt-1">{g.models.join(' / ')}</p>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingGroup(g);
                        setGroupName(g.groupName);
                        setGroupBrand(g.brand);
                        setGroupModelsText(g.models.join(', '));
                        setGroupError(null);
                        setGroupModalOpen(true);
                      }}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Group</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: STOCK MOVEMENT HISTORY */}
      {tab === 'movements' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {stockMovements.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No stock movements recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stockMovements.map((m) => (
                <div
                  key={m.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 text-sm">
                      {m.productName}{' '}
                      <span
                        className={`ml-2 px-2 py-0.5 rounded-md text-xs font-semibold ${
                          m.quantityChange >= 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {m.type} {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange}
                      </span>
                    </p>
                    <p className="text-slate-600 mt-0.5">{m.reason}</p>
                    <p className="text-slate-400 mt-0.5">
                      By {m.performedByName}
                      {m.branchName ? ` · ${m.branchName}` : ''}
                    </p>
                  </div>
                  <div className="text-left sm:text-right shrink-0 tabular-nums">
                    <p className="font-semibold text-slate-900">
                      {m.previousQty} → {m.newQty} units
                    </p>
                    <p className="text-slate-500 mt-0.5">{formatTimestamp(m.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Add/Edit Product Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProduct}
            className="w-full sm:max-w-2xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editingProduct ? `Edit ${editingProduct.name}` : 'Add Stock Product'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shop Branch Inventory *
                </label>
                <select
                  value={lockedBranchId || prodBranchId}
                  disabled={Boolean(lockedBranchId)}
                  onChange={(e) => setProdBranchId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-600"
                >
                  {branchList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Display A (OG Quality)"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                    placeholder="e.g. Vivo"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Primary Model *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={prodModel}
                    onChange={(e) => setProdModel(e.target.value)}
                    placeholder="e.g. Y20"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Compatible Models (comma or slash separated)
                </label>
                <input
                  type="text"
                  value={prodCompatText}
                  onChange={(e) => setProdCompatText(e.target.value)}
                  placeholder="e.g. Vivo Y20, Vivo Y20s, Vivo Y12s"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                {modelGroups.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-500">Quick apply group:</span>
                    {modelGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => applyModelGroupToForm(g)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                      >
                        + {g.groupName}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {!editingProduct && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Opening Quantity
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={prodQty}
                      onChange={(e) => setProdQty(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min Stock Alert
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={prodMinAlert}
                    onChange={(e) => setProdMinAlert(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={prodSellingPrice}
                    onChange={(e) => setProdSellingPrice(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Product Image Upload */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-800">
                    Product Image (Optional)
                  </span>
                  {(prodImageData || prodImageUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setProdImageData('');
                        setProdImageUrl('');
                      }}
                      className="text-xs text-red-700 hover:underline cursor-pointer"
                    >
                      Remove Image
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <label className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-2 cursor-pointer">
                    <ImagePlus className="w-4 h-4 text-blue-700" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageFileChange(e)}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="url"
                    maxLength={500}
                    value={prodImageUrl}
                    onChange={(e) => setProdImageUrl(e.target.value)}
                    placeholder="Or paste image URL..."
                    className="flex-1 w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>

                {(prodImageData || prodImageUrl) && (
                  <img
                    src={prodImageData || prodImageUrl}
                    alt="Product preview"
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover border border-slate-200"
                  />
                )}
              </div>

              {prodError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {prodError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProd}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {savingProd ? 'Saving...' : editingProduct ? 'Update Product' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock In / Out Modal */}
      {adjustTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleStockAdjustment}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 truncate">
                Adjust Stock · {adjustTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600">
                Current Available Quantity:{' '}
                <strong className="text-slate-900 tabular-nums">{adjustTarget.quantity}</strong>
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustDir('IN')}
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer ${
                    adjustDir === 'IN'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Stock-In (+)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustDir('OUT')}
                  className={`min-h-[44px] rounded-xl border text-xs font-semibold cursor-pointer ${
                    adjustDir === 'OUT'
                      ? 'border-red-600 bg-red-50 text-red-800'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Stock-Out (-)
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={adjustAmt}
                  onChange={(e) => setAdjustAmt(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reason
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Used in repair job / Damaged / Audit count"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {adjustError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {adjustError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjusting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {adjusting ? 'Updating...' : 'Apply Stock Update'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Compatible Model Group Modal */}
      {groupModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveGroup}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editingGroup ? 'Edit Compatible Model Group' : 'New Compatible Model Group'}
              </h2>
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Group Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="e.g. Vivo Y20 / Y20s"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={groupBrand}
                    onChange={(e) => setGroupBrand(e.target.value)}
                    placeholder="e.g. Vivo"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Compatible Models (comma or slash separated) *
                </label>
                <input
                  type="text"
                  required
                  value={groupModelsText}
                  onChange={(e) => setGroupModelsText(e.target.value)}
                  placeholder="e.g. Vivo Y20, Vivo Y20s, Vivo Y20i"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              {groupError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {groupError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingGroup}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
              >
                {savingGroup ? 'Saving...' : 'Save Group'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
