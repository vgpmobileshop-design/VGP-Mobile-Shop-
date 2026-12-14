import { jsPDF } from 'jspdf';
import {
  type InvoiceRecord,
  SHOP_CALL_NUMBER,
  SHOP_NAME,
  SHOP_WHATSAPP_NUMBER,
  type ShopContactInfo,
} from '../types/pos';

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTimestamp(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function normalizeCallNumber(rawPhone: string): string {
  const trimmed = (rawPhone ?? '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return SHOP_CALL_NUMBER;
  if (trimmed.startsWith('+')) return `+${digits}`;
  return digits;
}

export function buildTelUrl(phoneNumber: string = SHOP_CALL_NUMBER): string {
  return `tel:${normalizeCallNumber(phoneNumber)}`;
}

export function normalizeWhatsAppNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppBillMessage(
  invoice: InvoiceRecord,
  shopName: string = SHOP_NAME,
  contact: ShopContactInfo = {
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
  },
  branchAddress?: string
): string {
  const dateText = formatTimestamp(invoice.createdAt);
  const callNum = contact.callNumber || SHOP_CALL_NUMBER;
  const waNum = contact.whatsappNumber || SHOP_WHATSAPP_NUMBER;
  const branchHeader = invoice.branchName ? `Branch: *${invoice.branchName}*` : '';
  const itemLines = invoice.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.name} (${item.itemType === 'service' ? 'Service' : 'Item'}) x${item.quantity} - Rs.${item.lineTotal.toFixed(2)}`
    )
    .join('\n');

  const lines = [
    `*${shopName}*`,
    ...(branchHeader ? [branchHeader] : []),
    ...(branchAddress ? [branchAddress] : []),
    `Call: ${callNum} | WhatsApp: ${waNum}`,
    `--------------------------------`,
    `Invoice No: *${invoice.invoiceNumber}*`,
    `Date: ${dateText}`,
    `Customer: ${invoice.customerName}`,
    `Phone: ${invoice.customerPhone}`,
    `--------------------------------`,
    `*Items & Services:*`,
    itemLines,
    `--------------------------------`,
    `Subtotal: Rs.${invoice.subtotal.toFixed(2)}`,
    ...(invoice.discount > 0
      ? [`Discount: -Rs.${invoice.discount.toFixed(2)}`]
      : []),
    `*Final Amount: Rs.${invoice.finalAmount.toFixed(2)}*`,
    `Payment Method: ${invoice.paymentMethod}`,
    `Payment Status: *${invoice.paymentStatus}*`,
    ...(invoice.notes ? [`Note: ${invoice.notes}`] : []),
    `--------------------------------`,
    `Thank you for visiting ${invoice.branchName || shopName}.`,
    `Call: ${callNum} · WhatsApp: ${waNum}`,
  ];

  return lines.join('\n');
}

export function buildWhatsAppUrl(phoneNumber: string, message: string): string {
  const normalized = normalizeWhatsAppNumber(phoneNumber);
  const encoded = encodeURIComponent(message);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function downloadInvoicePdf(
  invoice: InvoiceRecord,
  shopName: string = SHOP_NAME,
  contact: ShopContactInfo = {
    callNumber: SHOP_CALL_NUMBER,
    whatsappNumber: SHOP_WHATSAPP_NUMBER,
  },
  branchAddress?: string
): void {
  const callNum = contact.callNumber || SHOP_CALL_NUMBER;
  const waNum = contact.whatsappNumber || SHOP_WHATSAPP_NUMBER;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  let y = 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(invoice.branchName || shopName, 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  if (branchAddress) {
    doc.text(branchAddress, 14, y);
    y += 5;
  }
  doc.text(`Call: ${callNum}  |  WhatsApp: ${waNum}`, 14, y);
  y += 7;

  doc.setDrawColor(203, 213, 225);
  doc.line(14, y, 196, y);
  y += 8;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Invoice: ${invoice.invoiceNumber}`, 14, y);
  doc.text(`Status: ${invoice.paymentStatus}`, 196, y, { align: 'right' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Date: ${formatTimestamp(invoice.createdAt)}`, 14, y);
  doc.text(`Payment Method: ${invoice.paymentMethod}`, 196, y, {
    align: 'right',
  });
  y += 8;

  doc.setFont('helvetica', 'bold');
  doc.text('Billed To:', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.text(`${invoice.customerName} (${invoice.customerPhone})`, 14, y);
  y += 9;

  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y - 4, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('#', 16, y + 1);
  doc.text('Item / Service', 26, y + 1);
  doc.text('Qty', 132, y + 1, { align: 'right' });
  doc.text('Rate', 160, y + 1, { align: 'right' });
  doc.text('Total', 194, y + 1, { align: 'right' });
  y += 8;

  doc.setFont('helvetica', 'normal');
  invoice.items.forEach((item, index) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    const label = `${item.name} (${item.itemType === 'service' ? 'Service' : 'Part/Acc'})`;
    const wrapped = doc.splitTextToSize(label, 96) as string[];
    doc.text(String(index + 1), 16, y);
    doc.text(wrapped, 26, y);
    doc.text(String(item.quantity), 132, y, { align: 'right' });
    doc.text(`Rs.${item.unitPrice.toFixed(2)}`, 160, y, { align: 'right' });
    doc.text(`Rs.${item.lineTotal.toFixed(2)}`, 194, y, { align: 'right' });
    y += Math.max(6, wrapped.length * 4.5) + 2;
  });

  y += 4;
  doc.line(120, y, 196, y);
  y += 6;

  doc.setFontSize(9.5);
  doc.text('Subtotal:', 150, y, { align: 'right' });
  doc.text(`Rs.${invoice.subtotal.toFixed(2)}`, 194, y, { align: 'right' });
  y += 6;

  if (invoice.discount > 0) {
    doc.text('Discount:', 150, y, { align: 'right' });
    doc.text(`-Rs.${invoice.discount.toFixed(2)}`, 194, y, { align: 'right' });
    y += 6;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Final Amount:', 150, y, { align: 'right' });
  doc.text(`Rs.${invoice.finalAmount.toFixed(2)}`, 194, y, {
    align: 'right',
  });
  y += 10;

  if (invoice.notes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Notes: ${invoice.notes}`, 14, y);
    y += 8;
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(14, y + 1, 196, y + 1);
  y += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`${invoice.branchName || shopName} — Bill Footer`, 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (branchAddress) {
    doc.text(branchAddress, 14, y);
    y += 4.5;
  }
  doc.text(`Call: ${callNum}   |   WhatsApp: ${waNum}`, 14, y);
  y += 4.5;
  doc.text(`Prepared by ${invoice.createdByName} · Thank you for visiting ${invoice.branchName || shopName}.`, 14, y);

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
