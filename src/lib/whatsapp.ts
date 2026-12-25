import { CartItem } from '../types';
import { BUSINESS_INFO } from './seedData';

export interface WhatsAppOrderParams {
  customerName?: string;
  items?: CartItem[];
  totalAmount?: number;
  address?: string;
  deliveryDate?: string;
  notes?: string;
  whatsappNumber?: string;
}

export function buildWhatsAppOrderUrl(params: WhatsAppOrderParams): string {
  const raw = (params.whatsappNumber || BUSINESS_INFO.whatsappNumber).replace(/[^\d]/g, '');
  const phone = raw.length === 10 ? `91${raw}` : raw;

  const lines: string[] = ['Hello SWEETPOT PRODUCTS, I would like to place an order:'];
  if (params.customerName) lines.push(`Name: ${params.customerName}`);
  if (params.items && params.items.length > 0) {
    lines.push('', 'Selected Products:');
    params.items.forEach((item) => {
      lines.push(`- ${item.name} (${item.variantLabel}) × ${item.quantity} = ₹${item.price * item.quantity}`);
    });
  }
  if (typeof params.totalAmount === 'number') {
    lines.push('', `Total Amount: ₹${params.totalAmount.toFixed(0)}`);
  }
  if (params.address) lines.push(`Delivery Address: ${params.address}`);
  if (params.deliveryDate) lines.push(`Preferred Delivery Date: ${params.deliveryDate}`);
  if (params.notes) lines.push(`Notes: ${params.notes}`);

  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
