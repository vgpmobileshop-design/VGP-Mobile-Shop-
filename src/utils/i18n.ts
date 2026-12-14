import type { DashboardSection, LanguageMode } from '../types/pos';

export interface BilingualText {
  en: string;
  ta: string;
}

export const NAV_LABELS: Record<DashboardSection, BilingualText> = {
  overview: { en: 'Overview', ta: 'முகப்பு' },
  branches: { en: 'Branches & Locations', ta: 'கிளைகள் & முகவரி' },
  jobCards: { en: 'Repair Job Cards', ta: 'பழுது அட்டைகள்' },
  customers: { en: 'Customers', ta: 'வாடிக்கையாளர்கள்' },
  stock: { en: 'Stock & Parts', ta: 'பொருட்கள் இருப்பு' },
  suppliers: { en: 'Suppliers', ta: 'சப்ளையர்கள்' },
  purchases: { en: 'Purchases', ta: 'கொள்முதல்' },
  servicePrices: { en: 'Service Rates', ta: 'சேவை கட்டணம்' },
  billing: { en: 'Billing & WhatsApp', ta: 'பில் & வாட்ஸ்அப்' },
  reports: { en: 'Reports & Profit', ta: 'அறிக்கை & லாபம்' },
  advertisements: { en: 'Ads & Enquiries', ta: 'விளம்பரம் & விசாரணை' },
  backup: { en: 'Backup & Restore', ta: 'காப்பு & மீட்பு' },
  approvals: { en: 'Admin Approvals', ta: 'நிர்வாக அனுமதி' },
  security: { en: 'Security & Log', ta: 'பாதுகாப்பு பதிவு' },
};

export const UI_LABELS = {
  customerWebsite: { en: 'Customer Website', ta: 'வாடிக்கையாளர் தளம்' },
  staffPosLogin: { en: 'Staff POS Login', ta: 'ஊழியர் POS உள்நுழைவு' },
  backToPos: { en: 'Back to POS', ta: 'POS-க்கு திரும்பு' },
  signOut: { en: 'Sign Out', ta: 'வெளியேறு' },
  whatsappBooking: { en: 'WhatsApp Booking', ta: 'வாட்ஸ்அப் முன்பதிவு' },
  bookRepairNow: { en: 'Book Repair Now', ta: 'பழுது முன்பதிவு செய்க' },
  ourRepairServices: { en: 'Mobile Repair Services', ta: 'மொபைல் பழுது சேவைகள்' },
  mobileAccessories: { en: 'Mobile Accessories', ta: 'மொபைல் உதிரிபாகங்கள்' },
  specialOffers: { en: 'Latest Shop Offers', ta: 'சிறப்பு சலுகைகள்' },
  repairEnquiry: { en: 'Quick Repair Enquiry', ta: 'பழுது விசாரணை படிவம்' },
  ourBranches: { en: 'Our Shop Locations', ta: 'எங்கள் கிளைகள்' },
  contactUs: { en: 'Contact Us', ta: 'தொடர்பு கொள்ள' },
  callLabel: { en: 'Call', ta: 'அழைக்க' },
  shopDetails: { en: 'Shop Contact & Hours', ta: 'கடை முகவரி & நேரம்' },
  confirmAction: { en: 'Confirm', ta: 'உறுதி செய்' },
  cancel: { en: 'Cancel', ta: 'ரத்து' },
  exportPdf: { en: 'Export PDF', ta: 'PDF பதிவிறக்கம்' },
  exportExcel: { en: 'Export Excel', ta: 'Excel பதிவிறக்கம்' },
  addExpense: { en: 'Add Daily Expense', ta: 'தினசரி செலவு சேர்' },
} as const;

export function t(lang: LanguageMode, pair: BilingualText): string {
  return lang === 'ta' ? `${pair.ta} (${pair.en})` : pair.en;
}

export function tShort(lang: LanguageMode, pair: BilingualText): string {
  return lang === 'ta' ? pair.ta : pair.en;
}
