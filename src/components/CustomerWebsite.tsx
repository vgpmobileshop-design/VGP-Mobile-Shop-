import {
  BatteryCharging,
  Cable,
  CheckCircle2,
  Clock,
  Cpu,
  Headphones,
  Languages,
  Lock,
  MapPin,
  MessageCircle,
  MonitorSmartphone,
  Phone,
  Send,
  ShieldCheck,
  Smartphone,
  Speaker,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import accessoriesImage from '../assets/images/accessories_showcase_1797153426615.jpg';
import heroImage from '../assets/images/hero_mobile_repair_studio_1797153426191.jpg';
import repairBenchImage from '../assets/images/service_display_battery_1797153427765.jpg';
import { usePublicAds } from '../hooks/usePublicAds';
import { submitPublicRepairEnquiry } from '../services/posEnterpriseService';
import {
  type AdPlacement,
  type AdvertisementRecord,
  type BranchRecord,
  DEFAULT_BRANCHES,
  type LanguageMode,
  SHOP_CALL_NUMBER,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
} from '../types/pos';
import { buildWhatsAppUrl } from '../utils/invoiceUtils';
import { tShort, UI_LABELS } from '../utils/i18n';

interface CustomerWebsiteProps {
  onOpenStaffPortal: () => void;
  isStaffSignedIn: boolean;
  shopContact?: ShopContactInfo;
  branches?: BranchRecord[];
  lang: LanguageMode;
  onToggleLang: () => void;
}

const REPAIR_SERVICES = [
  {
    id: 'display',
    title: 'Display Replacement',
    taTitle: 'டிஸ்பிளே மாற்றம்',
    summary:
      'Cracked glass, black screen, touch issue, or green-line AMOLED & LCD screen replacements with warranty.',
    turnaround: '30 – 60 mins',
    icon: MonitorSmartphone,
  },
  {
    id: 'battery',
    title: 'Battery Replacement',
    taTitle: 'பேட்டரி மாற்றம்',
    summary:
      'Swollen battery, fast draining, or sudden shutdowns resolved with tested high-capacity replacement cells.',
    turnaround: '20 – 40 mins',
    icon: BatteryCharging,
  },
  {
    id: 'charging',
    title: 'Charging Port Repair',
    taTitle: 'சார்ஜிங் போர்ட் பழுது',
    summary:
      'Loose Type-C, Micro-USB, or Lightning connector, slow charging, and charging flex / IC restoration.',
    turnaround: '30 – 45 mins',
    icon: Cable,
  },
  {
    id: 'speaker_mic',
    title: 'Speaker & Microphone Repair',
    taTitle: 'ஸ்பீக்கர் & மைக் பழுது',
    summary:
      'Low call volume, muffled voice, ringer distortion, and dust or moisture acoustic chamber cleaning.',
    turnaround: '30 – 60 mins',
    icon: Speaker,
  },
  {
    id: 'motherboard',
    title: 'Motherboard Service',
    taTitle: 'மதர்போர்டு சர்வீஸ்',
    summary:
      'Micro-soldering chip-level diagnostics for dead phones, liquid damage, Wi-Fi/network IC, and bootloop issues.',
    turnaround: 'Same day / 24 hrs',
    icon: Cpu,
  },
] as const;

const ACCESSORIES_SHOWCASE = [
  {
    title: 'Fast Chargers & Adapters',
    taTitle: 'ஃபாஸ்ட் சார்ஜர்கள்',
    detail: '20W, 33W, 65W & 80W PD / SuperVOOC / Dart power adapters.',
  },
  {
    title: 'Braided Data Cables',
    taTitle: 'டேட்டா கேபிள்கள்',
    detail: 'Heavy-duty USB-C, Lightning, and Micro-USB fast charging cables.',
  },
  {
    title: 'TWS Earbuds & Neckbands',
    taTitle: 'இயர்பட்ஸ் & நெக்பேண்ட்',
    detail: 'Crystal-clear mic earbuds, wired earphones, and sports neckbands.',
  },
  {
    title: 'Tempered Glass & Cases',
    taTitle: 'டெம்பர்டு கிளாஸ் & கவர்கள்',
    detail: 'Edge-to-edge 11D, Matte Gaming, Privacy glass & shockproof covers.',
  },
] as const;

function PromoCard({
  ad,
  whatsappNumber,
}: {
  ad: AdvertisementRecord;
  whatsappNumber: string;
}) {
  const imageSrc = ad.imageData || ad.imageUrl;
  const waMsg = `Hello VGP MOBILE SHOP! I am interested in your offer: "${ad.title}". Please share availability and details.`;
  const waHref = buildWhatsAppUrl(whatsappNumber, waMsg);

  return (
    <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs hover:border-blue-300 transition-colors">
      <div>
        {imageSrc ? (
          <div className="aspect-video w-full bg-slate-100 overflow-hidden">
            <img
              src={imageSrc}
              alt={ad.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="h-2 bg-blue-700" />
        )}
        <div className="p-5">
          <div className="flex items-center justify-between gap-2 text-xs text-blue-700 font-semibold mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Special Shop Offer</span>
            </span>
            {ad.endDate && (
              <span className="text-slate-500 font-normal tabular-nums">
                Valid till {ad.endDate}
              </span>
            )}
          </div>
          <h3 className="text-base font-bold text-slate-900">{ad.title}</h3>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
            {ad.description}
          </p>
        </div>
      </div>

      <div className="px-5 pb-5">
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>{ad.ctaLabel || 'Enquire on WhatsApp'}</span>
        </a>
      </div>
    </article>
  );
}

export function CustomerWebsite({
  onOpenStaffPortal,
  isStaffSignedIn,
  shopContact,
  branches,
  lang,
  onToggleLang,
}: CustomerWebsiteProps) {
  const { activeAds } = usePublicAds();
  const callNumber = shopContact?.callNumber?.trim() || SHOP_CALL_NUMBER;
  const whatsappNumber = shopContact?.whatsappNumber?.trim() || SHOP_WHATSAPP_NUMBER;
  const activeBranches = branches && branches.length > 0 ? branches : DEFAULT_BRANCHES;

  // WhatsApp quick booking state
  const [waName, setWaName] = useState('');
  const [waModel, setWaModel] = useState('');
  const [waProblem, setWaProblem] = useState('');
  const [waBookingNote, setWaBookingNote] = useState('');
  const [waValidationError, setWaValidationError] = useState<string | null>(null);
  const [waLoggedMessage, setWaLoggedMessage] = useState<string | null>(null);

  // Repair enquiry form state (stored safely in Firestore repairEnquiries)
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqModel, setEnqModel] = useState('');
  const [enqService, setEnqService] = useState('Display Replacement');
  const [enqProblem, setEnqProblem] = useState('');
  const [enqDate, setEnqDate] = useState('');
  const [enqBusy, setEnqBusy] = useState(false);
  const [enqError, setEnqError] = useState<string | null>(null);
  const [enqSuccessId, setEnqSuccessId] = useState<string | null>(null);

  const adsByPlacement = useMemo(() => {
    const map = new Map<AdPlacement, AdvertisementRecord[]>();
    for (const ad of activeAds) {
      const list = map.get(ad.placement) ?? [];
      list.push(ad);
      map.set(ad.placement, list);
    }
    return map;
  }, [activeAds]);

  const heroAd = adsByPlacement.get('hero_banner')?.[0];
  const repairAds = adsByPlacement.get('repair_promo') ?? [];
  const accessoriesAds = adsByPlacement.get('accessories_promo') ?? [];
  const seasonalAds = [
    ...(adsByPlacement.get('seasonal_offer') ?? []),
    ...(adsByPlacement.get('warranty_spotlight') ?? []),
  ];
  const footerAd = adsByPlacement.get('footer_banner')?.[0];

  const preparedWhatsAppMessage = useMemo(() => {
    const cName = waName.trim() || 'Customer';
    const cModel = waModel.trim() || 'Mobile Phone';
    const cProblem = waProblem.trim() || 'Repair enquiry';
    const cNote = waBookingNote.trim();
    return [
      'Hello *VGP MOBILE SHOP*,',
      'I would like to book a mobile repair:',
      `Customer Name: ${cName}`,
      `Phone Model: ${cModel}`,
      `Repair Problem: ${cProblem}`,
      ...(cNote ? [`Booking Enquiry: ${cNote}`] : []),
      'Please share expected time and guidance.',
    ].join('\n');
  }, [waName, waModel, waProblem, waBookingNote]);

  const preparedWhatsAppHref = useMemo(
    () => buildWhatsAppUrl(whatsappNumber, preparedWhatsAppMessage),
    [whatsappNumber, preparedWhatsAppMessage]
  );

  const handleSelectServiceForBooking = (serviceTitle: string) => {
    setWaProblem(serviceTitle);
    setEnqService(serviceTitle);
    const el = document.getElementById('whatsapp-booking');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleWhatsAppBookingClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setWaValidationError(null);
    if (!waName.trim() || !waModel.trim() || !waProblem.trim()) {
      e.preventDefault();
      setWaValidationError(
        lang === 'ta'
          ? 'பெயர், மொபைல் மாடல் மற்றும் பழுது விவரத்தை உள்ளிடவும்.'
          : 'Please enter your name, phone model, and repair problem before opening WhatsApp.'
      );
      return;
    }
    setWaLoggedMessage(
      lang === 'ta'
        ? 'வாட்ஸ்அப் முன்பதிவு செய்தி தயார் செய்யப்பட்டு திறக்கப்பட்டது.'
        : 'WhatsApp booking message opened with your phone details.'
    );
  };

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqError(null);
    setEnqSuccessId(null);
    setEnqBusy(true);
    try {
      const id = await submitPublicRepairEnquiry({
        customerName: enqName,
        customerPhone: enqPhone,
        phoneModel: enqModel,
        serviceType: enqService,
        problemDescription: enqProblem,
        preferredDate: enqDate,
        source: 'website_form',
      });
      setEnqSuccessId(id);
      setEnqName('');
      setEnqPhone('');
      setEnqModel('');
      setEnqProblem('');
      setEnqDate('');
    } catch (err) {
      setEnqError(
        err instanceof Error
          ? err.message
          : 'Unable to submit enquiry right now. Please try WhatsApp booking.'
      );
    } finally {
      setEnqBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate">
                VGP MOBILE SHOP
              </p>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Mobile Sales · Chip-Level Repair · Genuine Accessories
              </p>
            </div>
          </div>

          <nav
            aria-label="Website navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a href="#services" className="hover:text-slate-900 transition-colors">
              {tShort(lang, UI_LABELS.ourRepairServices)}
            </a>
            <a href="#accessories" className="hover:text-slate-900 transition-colors">
              {tShort(lang, UI_LABELS.mobileAccessories)}
            </a>
            <a href="#promotions" className="hover:text-slate-900 transition-colors">
              {tShort(lang, UI_LABELS.specialOffers)}
            </a>
            <a href="#whatsapp-booking" className="hover:text-slate-900 transition-colors">
              {tShort(lang, UI_LABELS.whatsappBooking)}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              aria-label="Switch language between English and Tamil"
            >
              <Languages className="w-4 h-4 text-blue-700" />
              <span>{lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStaffPortal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>
                {isStaffSignedIn
                  ? tShort(lang, UI_LABELS.backToPos)
                  : tShort(lang, UI_LABELS.staffPosLogin)}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                VGP MOBILE SHOP · +91 {whatsappNumber}
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance">
                {lang === 'ta'
                  ? 'நம்பகமான மொபைல் பழுது & தரமான உதிரிபாகங்கள்'
                  : 'Fast, trusted mobile repair & genuine accessories under one roof.'}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                {lang === 'ta'
                  ? 'டிஸ்பிளே, பேட்டரி, சார்ஜிங் போர்ட், ஸ்பீக்கர் மற்றும் மதர்போர்டு பழுதுகளுக்கு உடனடி வாட்ஸ்அப் முன்பதிவு வசதி.'
                  : 'Same-day display replacement, battery service, charging port fixes, speaker & mic care, and precision motherboard diagnostics. Book your slot directly on WhatsApp.'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#whatsapp-booking"
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{tShort(lang, UI_LABELS.bookRepairNow)}</span>
                </a>
                <a
                  href="#repair-enquiry"
                  className="min-h-[48px] px-6 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Wrench className="w-4 h-4 shrink-0" />
                  <span>{tShort(lang, UI_LABELS.repairEnquiry)}</span>
                </a>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Tested Spare Parts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-blue-700" />
                  Express 30-Min Service
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-emerald-700" />
                  WhatsApp: +91 {whatsappNumber}
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="aspect-video w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm">
                <img
                  src={heroImage}
                  alt="VGP Mobile Shop precision repair workbench and accessories studio"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              {heroAd && <PromoCard ad={heroAd} whatsappNumber={whatsappNumber} />}
            </div>
          </div>
        </section>

        {/* Promotional Showcase (Manual Owner/Admin Controlled Ads) */}
        {(seasonalAds.length > 0 || repairAds.length > 0 || accessoriesAds.length > 0) && (
          <section id="promotions" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                  Shop Promotions
                </p>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
                  {tShort(lang, UI_LABELS.specialOffers)}
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Verified offers managed directly by VGP MOBILE SHOP
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[...seasonalAds, ...repairAds, ...accessoriesAds].map((ad) => (
                <PromoCard key={ad.id} ad={ad} whatsappNumber={whatsappNumber} />
              ))}
            </div>
          </section>
        )}

        {/* Repair Services Section */}
        <section id="services" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                Expert Technicians
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {tShort(lang, UI_LABELS.ourRepairServices)}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                From cracked screens to complex motherboard IC faults, every phone receives
                transparent inspection and careful handling before service.
              </p>
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={repairBenchImage}
                  alt="Display and battery replacement precision tools at VGP Mobile Shop"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {REPAIR_SERVICES.map((svc) => {
                const Icon = svc.icon;
                return (
                  <div
                    key={svc.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-medium text-slate-500 tabular-nums">
                          {svc.turnaround}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {lang === 'ta' ? svc.taTitle : svc.title}
                      </h3>
                      {lang === 'ta' && (
                        <p className="text-xs text-slate-500 mt-0.5">{svc.title}</p>
                      )}
                      <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                        {svc.summary}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectServiceForBooking(svc.title)}
                      className="min-h-[44px] w-full px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Book {svc.title}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Mobile Accessories Section */}
        <section id="accessories" className="bg-white border-y border-slate-200 py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={accessoriesImage}
                  alt="Mobile chargers, cables, earbuds, and protective cases at VGP Mobile Shop"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                  Original &amp; Certified Gear
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
                  {tShort(lang, UI_LABELS.mobileAccessories)}
                </h2>
                <p className="text-sm text-slate-600 mt-2">
                  Pick up tested chargers, fast cables, wireless earbuds, and durable screen
                  protection directly in-store or check stock via WhatsApp.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {ACCESSORIES_SHOWCASE.map((acc) => (
                  <div
                    key={acc.title}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <Headphones className="w-4 h-4 text-blue-700 shrink-0" />
                      <h3 className="text-sm font-bold text-slate-900">
                        {lang === 'ta' ? acc.taTitle : acc.title}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{acc.detail}</p>
                  </div>
                ))}
              </div>

              <div>
                <a
                  href={buildWhatsAppUrl(
                    whatsappNumber,
                    'Hello VGP MOBILE SHOP! I want to check availability of mobile accessories.'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Check Accessory Availability on WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* WhatsApp Booking & Repair Enquiry Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          {footerAd && <PromoCard ad={footerAd} whatsappNumber={whatsappNumber} />}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Direct WhatsApp Booking */}
            <section
              id="whatsapp-booking"
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider">
                    Instant WhatsApp Booking · +91 {whatsappNumber}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">
                    {tShort(lang, UI_LABELS.whatsappBooking)}
                  </h2>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {lang === 'ta' ? 'வாடிக்கையாளர் பெயர் *' : 'Customer Name *'}
                  </label>
                  <input
                    type="text"
                    value={waName}
                    onChange={(e) => setWaName(e.target.value)}
                    placeholder="e.g. Karthik Raja"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {lang === 'ta' ? 'மொபைல் மாடல் *' : 'Phone Model *'}
                  </label>
                  <input
                    type="text"
                    value={waModel}
                    onChange={(e) => setWaModel(e.target.value)}
                    placeholder="e.g. Vivo Y20 / Samsung A14 / iPhone 13"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {lang === 'ta' ? 'பழுது பிரச்சனை *' : 'Repair Problem *'}
                  </label>
                  <input
                    type="text"
                    value={waProblem}
                    onChange={(e) => setWaProblem(e.target.value)}
                    placeholder="e.g. Broken display / Battery draining fast"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {lang === 'ta' ? 'முன்பதிவு குறிப்பு' : 'Booking Enquiry / Preferred Time'}
                  </label>
                  <textarea
                    rows={2}
                    value={waBookingNote}
                    onChange={(e) => setWaBookingNote(e.target.value)}
                    placeholder="e.g. Visiting shop at 4 PM today"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 whitespace-pre-line font-mono">
                  {preparedWhatsAppMessage}
                </div>

                {waValidationError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                  >
                    {waValidationError}
                  </div>
                )}

                {waLoggedMessage && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{waLoggedMessage}</span>
                  </div>
                )}

                <a
                  href={preparedWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleWhatsAppBookingClick}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Open WhatsApp with Prepared Booking</span>
                </a>
              </div>
            </section>

            {/* Saved Repair Enquiry Form */}
            <section
              id="repair-enquiry"
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">
                    Direct Service Request
                  </p>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">
                    {tShort(lang, UI_LABELS.repairEnquiry)}
                  </h2>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <Wrench className="w-5 h-5" />
                </div>
              </div>

              <form onSubmit={(e) => void handleSubmitEnquiry(e)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {lang === 'ta' ? 'உங்கள் பெயர் *' : 'Your Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={enqName}
                      onChange={(e) => setEnqName(e.target.value)}
                      placeholder="Full name"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {lang === 'ta' ? 'மொபைல் எண் *' : 'Mobile Number *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={enqPhone}
                      onChange={(e) => setEnqPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {lang === 'ta' ? 'போன் மாடல் *' : 'Phone Brand & Model *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={enqModel}
                      onChange={(e) => setEnqModel(e.target.value)}
                      placeholder="e.g. Redmi Note 12"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Service Type
                    </label>
                    <select
                      value={enqService}
                      onChange={(e) => setEnqService(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    >
                      {REPAIR_SERVICES.map((s) => (
                        <option key={s.id} value={s.title}>
                          {s.title}
                        </option>
                      ))}
                      <option value="Mobile Accessories">Mobile Accessories</option>
                      <option value="Other Repair">Other Repair</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {lang === 'ta' ? 'பழுது விவரம் *' : 'Problem Description *'}
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={enqProblem}
                      onChange={(e) => setEnqProblem(e.target.value)}
                      placeholder="Describe the issue (e.g. screen touch not working, water spill, etc.)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Preferred Visit Date
                    </label>
                    <input
                      type="date"
                      value={enqDate}
                      onChange={(e) => setEnqDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>
                </div>

                {enqError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                  >
                    {enqError}
                  </div>
                )}

                {enqSuccessId && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Enquiry submitted (Ref: {enqSuccessId.slice(0, 8)}). Our technician will
                      call or WhatsApp you shortly.
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={enqBusy}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>{enqBusy ? 'Submitting Enquiry...' : 'Submit Repair Enquiry'}</span>
                </button>
              </form>
            </section>
          </div>
        </section>
      </main>

      {/* Shop Contact & Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 text-white font-display font-bold text-base">
              <Smartphone className="w-4 h-4 text-blue-400 shrink-0" />
              <span>VGP MOBILE SHOP</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Professional multi-brand mobile phone service center, spare parts replacement,
              and quality mobile accessories across Krishnagiri District.
            </p>
            <div className="pt-1 space-y-1.5 text-xs text-slate-300">
              {activeBranches.map((branch) => (
                <div key={branch.id} className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">{branch.name}:</strong>{' '}
                    {branch.address}{' '}
                    {branch.googleMapsUrl && (
                      <a
                        href={branch.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:underline font-semibold"
                      >
                        Google Maps
                      </a>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <p className="text-white font-semibold uppercase tracking-wider">
              {tShort(lang, UI_LABELS.shopDetails)}
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <a
                href={`tel:${callNumber}`}
                className="hover:text-white underline-offset-2 hover:underline tabular-nums"
              >
                Call: {callNumber}
              </a>
            </p>
            <p className="flex items-center gap-2">
              <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <a
                href={buildWhatsAppUrl(
                  whatsappNumber,
                  'Hello VGP MOBILE SHOP! I have a question about mobile repair.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white underline-offset-2 hover:underline tabular-nums"
              >
                WhatsApp: {whatsappNumber}
              </a>
            </p>
            <p className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Open Daily: 9:30 AM – 9:30 PM</span>
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Payur &amp; Sappanipatti Branches</span>
            </p>
          </div>

          <div className="flex flex-col justify-between items-start md:items-end gap-3">
            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${callNumber}`}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors tabular-nums"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>Call: {callNumber}</span>
              </a>
              <a
                href={buildWhatsAppUrl(
                  whatsappNumber,
                  'Hello VGP MOBILE SHOP! I have a question about mobile repair.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors tabular-nums"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>WhatsApp: {whatsappNumber}</span>
              </a>
            </div>

            <button
              type="button"
              onClick={onOpenStaffPortal}
              className="text-xs text-slate-400 hover:text-white underline underline-offset-4 cursor-pointer"
            >
              {isStaffSignedIn ? 'Open POS Dashboard' : 'Staff & Owner POS Portal'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
