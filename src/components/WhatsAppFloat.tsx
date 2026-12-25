import { MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildWhatsAppOrderUrl } from '../lib/whatsapp';

export function WhatsAppFloat() {
  const { cart, storeSettings } = useApp();
  const total = cart.reduce((s, i) => s + (i.price + (i.depositAmount || 0)) * i.quantity, 0);
  const href = buildWhatsAppOrderUrl({
    items: cart.length > 0 ? cart : undefined,
    totalAmount: cart.length > 0 ? total : undefined,
    whatsappNumber: storeSettings.whatsappNumber,
  });

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Order or enquire on WhatsApp"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center justify-center w-13 h-13 rounded-full bg-[#285C36] text-white shadow-lg border border-white/15 hover:bg-[#327343] transition-transform hover:scale-105 no-print"
    >
      <MessageCircle className="w-6 h-6" />
    </a>
  );
}
