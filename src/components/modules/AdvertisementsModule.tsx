import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  ImagePlus,
  Megaphone,
  MessageCircle,
  Pencil,
  Power,
} from 'lucide-react';
import { useState } from 'react';
import {
  saveAdvertisement,
  toggleAdvertisementStatus,
  updateRepairEnquiryStatus,
} from '../../services/posEnterpriseService';
import { compressProductImage } from '../../services/posShopService';
import {
  AD_PLACEMENTS,
  type AdPlacement,
  type AdvertisementRecord,
  ENQUIRY_STATUSES,
  type EnquiryStatus,
  type LanguageMode,
  type RepairEnquiryRecord,
  SHOP_CALL_NUMBER,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
} from '../../types/pos';
import { buildWhatsAppUrl, formatTimestamp } from '../../utils/invoiceUtils';

interface AdvertisementsModuleProps {
  user: User;
  advertisements: AdvertisementRecord[];
  repairEnquiries: RepairEnquiryRecord[];
  lang: LanguageMode;
  shopContact?: ShopContactInfo;
}

export function AdvertisementsModule({
  user,
  advertisements,
  repairEnquiries,
  lang,
  shopContact = {
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
  },
}: AdvertisementsModuleProps) {
  const callNumber = shopContact.callNumber || SHOP_CALL_NUMBER;
  const whatsappNumber = shopContact.whatsappNumber || SHOP_WHATSAPP_NUMBER;
  const [tab, setTab] = useState<'ads' | 'enquiries'>('ads');
  const [editingAd, setEditingAd] = useState<AdvertisementRecord | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [placement, setPlacement] = useState<AdPlacement>('hero_banner');
  const [imageData, setImageData] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [ctaLabel, setCtaLabel] = useState('Book on WhatsApp');
  const [showPreview, setShowPreview] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const resetForm = () => {
    setEditingAd(null);
    setTitle('');
    setDescription('');
    setPlacement('hero_banner');
    setImageData('');
    setImageUrl('');
    setStartDate(new Date().toISOString().slice(0, 10));
    setEndDate('');
    setEnabled(true);
    setCtaLabel('Book on WhatsApp');
  };

  const loadForEdit = (ad: AdvertisementRecord) => {
    setEditingAd(ad);
    setTitle(ad.title);
    setDescription(ad.description);
    setPlacement(ad.placement);
    setImageData(ad.imageData || '');
    setImageUrl(ad.imageUrl || '');
    setStartDate(ad.startDate || '');
    setEndDate(ad.endDate || '');
    setEnabled(ad.enabled);
    setCtaLabel(ad.ctaLabel || 'Book on WhatsApp');
    setError(null);
    setSuccess(null);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressProductImage(file);
      setImageData(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      await saveAdvertisement(
        user,
        {
          title,
          description,
          placement,
          imageData,
          imageUrl,
          startDate,
          endDate,
          enabled,
          ctaLabel,
        },
        editingAd ?? undefined
      );
      setSuccess(
        editingAd
          ? `Updated promotion "${title.trim()}".`
          : `Saved promotion "${title.trim()}" to Customer Website.`
      );
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save advertisement.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (ad: AdvertisementRecord) => {
    setError(null);
    try {
      await toggleAdvertisementStatus(user, ad, !ad.enabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle promotion.');
    }
  };

  const handleEnquiryStatus = async (
    enquiry: RepairEnquiryRecord,
    status: EnquiryStatus
  ) => {
    setError(null);
    try {
      await updateRepairEnquiryStatus(user, enquiry, status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update enquiry status.');
    }
  };

  const previewImg = imageData || imageUrl;
  const newEnquiriesCount = repairEnquiries.filter((q) => q.status === 'New').length;

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              {lang === 'ta'
                ? 'விளம்பர மேலாண்மை & வாடிக்கையாளர் விசாரணைகள்'
                : 'Advertisement Manager & Customer Enquiries'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Publish manual promotional offers across 6 Customer Website placements and respond
              to repair enquiries.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setTab('ads')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'ads' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Promotions ({advertisements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('enquiries')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'enquiries' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Website Enquiries ({newEnquiriesCount > 0 ? `${newEnquiriesCount} New` : repairEnquiries.length})
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {tab === 'ads' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Ad Form */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-base font-bold text-slate-900">
                  {editingAd ? 'Edit Promotional Offer' : 'Create Promotional Offer'}
                </h2>
                {editingAd && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    + New Offer
                  </button>
                )}
              </div>

              <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Offer Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Weekend Tempered Glass + Fast Charger Combo"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Offer Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Public customer-safe offer details (never enter supplier/internal purchase costs here)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Website Placement (6 Slots)
                    </label>
                    <select
                      value={placement}
                      onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    >
                      {AD_PLACEMENTS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp Button Label
                    </label>
                    <input
                      type="text"
                      value={ctaLabel}
                      onChange={(e) => setCtaLabel(e.target.value)}
                      placeholder="Book on WhatsApp"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Upload Banner Image
                    </label>
                    <label className="min-h-[44px] px-3.5 py-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-2 cursor-pointer">
                      <ImagePlus className="w-4 h-4 text-blue-700 shrink-0" />
                      <span className="truncate">
                        {imageData ? 'Image uploaded (Replace)' : 'Choose JPG/PNG image'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleImageFile(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Or Image URL
                    </label>
                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => setEnabled(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-700"
                    />
                    <span>Enable &amp; publish on Customer Website</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowPreview((p) => !p)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{showPreview ? 'Hide Preview' : 'Preview Card'}</span>
                  </button>
                </div>

                {success && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{success}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {busy
                    ? 'Saving Promotion...'
                    : editingAd
                      ? 'Update Advertisement'
                      : 'Publish Advertisement'}
                </button>
              </form>
            </section>

            {/* Live Preview Panel */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Live Customer Website Preview
                </h2>
                <span className="text-xs text-slate-500">
                  {AD_PLACEMENTS.find((p) => p.id === placement)?.label}
                </span>
              </div>

              {showPreview && (
                <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
                  {previewImg ? (
                    <div className="aspect-video w-full bg-slate-100 overflow-hidden">
                      <img
                        src={previewImg}
                        alt={title || 'Promotion preview'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="h-2 bg-blue-700" />
                  )}
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-blue-700">Shop Offer</span>
                      {endDate && (
                        <span className="text-slate-500 tabular-nums">Valid till {endDate}</span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">
                      {title.trim() || 'Offer Title Preview'}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {description.trim() ||
                        'Your promotional description will appear clearly on the Customer Website.'}
                    </p>
                    <div className="pt-1">
                      <a
                        href={buildWhatsAppUrl(
                          whatsappNumber,
                          `Hello VGP MOBILE SHOP! I am interested in your offer: "${title.trim() || 'Special Offer'}".`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>{ctaLabel.trim() || 'Enquire on WhatsApp'}</span>
                      </a>
                    </div>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-500">
                Status:{' '}
                <strong className={enabled ? 'text-emerald-700' : 'text-amber-700'}>
                  {enabled ? 'Enabled (Visible on Customer Website)' : 'Disabled (Draft)'}
                </strong>
              </p>
            </section>
          </div>

          {/* Published Ads List */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                All Shop Advertisements ({advertisements.length})
              </h2>
              <span className="text-xs text-slate-500">
                Manual promotions only · Zero unrelated ads
              </span>
            </div>

            {advertisements.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No advertisements created yet. Create your first offer above to highlight
                repair deals or accessories on the Customer Website.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {advertisements.map((ad) => (
                  <div
                    key={ad.id}
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      {(ad.imageData || ad.imageUrl) && (
                        <img
                          src={ad.imageData || ad.imageUrl}
                          alt={ad.title}
                          referrerPolicy="no-referrer"
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">{ad.title}</p>
                          <span
                            className={`text-xs font-semibold ${
                              ad.enabled ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {ad.enabled ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {AD_PLACEMENTS.find((p) => p.id === ad.placement)?.label} ·{' '}
                          {ad.startDate || 'Now'} to {ad.endDate || 'Ongoing'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggle(ad)}
                        className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          ad.enabled
                            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{ad.enabled ? 'Disable' : 'Enable'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => loadForEdit(ad)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* TAB 2: WEBSITE REPAIR ENQUIRIES */
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Customer Website Repair Enquiries
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>Follow up with customers:</span>
                <a
                  href={buildWhatsAppUrl(
                    whatsappNumber,
                    'Hello VGP MOBILE SHOP!'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-700 hover:underline tabular-nums"
                >
                  WhatsApp: {whatsappNumber}
                </a>
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {repairEnquiries.length} total
            </span>
          </div>

          {repairEnquiries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No website repair enquiries received yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {repairEnquiries.map((enq) => {
                const replyHref = buildWhatsAppUrl(
                  enq.customerPhone,
                  `Hello ${enq.customerName}, this is VGP MOBILE SHOP (Call: ${callNumber} | WhatsApp: ${whatsappNumber}) regarding your ${enq.phoneModel} (${enq.serviceType}) repair enquiry.`
                );
                return (
                  <div
                    key={enq.id}
                    className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-bold text-slate-900">{enq.customerName}</span>
                        <span className="font-mono text-xs text-slate-600 tabular-nums">
                          {enq.customerPhone}
                        </span>
                        <span className="text-xs text-blue-700 font-semibold">
                          {enq.phoneModel} · {enq.serviceType}
                        </span>
                        {enq.branchName && (
                          <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                            {enq.branchName}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600">{enq.problemDescription}</p>
                      <p className="text-xs text-slate-400">
                        Submitted {formatTimestamp(enq.createdAt)}
                        {enq.preferredDate ? ` · Preferred visit: ${enq.preferredDate}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <select
                        value={enq.status}
                        onChange={(e) =>
                          void handleEnquiryStatus(enq, e.target.value as EnquiryStatus)
                        }
                        aria-label={`Status for ${enq.customerName}`}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800"
                      >
                        {ENQUIRY_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      <a
                        href={replyHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Reply on WhatsApp</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
