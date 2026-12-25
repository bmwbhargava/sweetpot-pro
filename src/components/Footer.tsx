import { ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BUSINESS_INFO } from '../lib/seedData';
import { buildGoogleMapsDirectionsUrl } from '../lib/mapsConfig';

export function Footer() {
  const { navigate, storeSettings } = useApp();

  return (
    <footer className="bg-[#0b0b0b] border-t border-white/10 text-white/70 no-print">
      <div className="max-w-7xl mx-auto px-6 py-16 grid grid-cols-1 md:grid-cols-4 gap-10 text-sm">
        <div className="md:col-span-1">
          <p className="font-display text-2xl font-semibold tracking-[0.14em] text-[#D4AF37] mb-2">
            SWEETPOT
          </p>
          <p className="text-xs text-white/55 mb-4">{BUSINESS_INFO.tagline}</p>
          <p className="text-xs leading-relaxed text-white/55">
            {BUSINESS_INFO.addressLine1}, {BUSINESS_INFO.addressLine2}
          </p>
          <a
            href={buildGoogleMapsDirectionsUrl(BUSINESS_INFO.fullAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-[#D4AF37] hover:underline mt-3"
          >
            <span>Google Maps Directions</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div>
          <h3 className="text-white font-semibold mb-4 text-xs uppercase tracking-[0.16em]">Shop</h3>
          <ul className="space-y-2.5 text-xs">
            <li><button onClick={() => navigate('water')} className="hover:text-[#D4AF37] cursor-pointer">20L Drinking Water</button></li>
            <li><button onClick={() => navigate('honey')} className="hover:text-[#D4AF37] cursor-pointer">Agumbe Natural Honey</button></li>
            <li><button onClick={() => navigate('microgreens')} className="hover:text-[#D4AF37] cursor-pointer">Fresh Microgreens</button></li>
            <li><button onClick={() => navigate('subscriptions')} className="hover:text-[#D4AF37] cursor-pointer">Monthly Subscriptions</button></li>
          </ul>
        </div>

        <div>
          <h3 className="text-white font-semibold mb-4 text-xs uppercase tracking-[0.16em]">Company</h3>
          <ul className="space-y-2.5 text-xs">
            <li><button onClick={() => navigate('about')} className="hover:text-[#D4AF37] cursor-pointer">About Us</button></li>
            <li><button onClick={() => navigate('contact')} className="hover:text-[#D4AF37] cursor-pointer">Contact</button></li>
            <li><button onClick={() => navigate('account')} className="hover:text-[#D4AF37] cursor-pointer">Customer Dashboard</button></li>
            <li><button onClick={() => navigate('delivery')} className="hover:text-[#D4AF37] cursor-pointer">Delivery Staff Portal</button></li>
            <li><button onClick={() => navigate('admin')} className="hover:text-[#D4AF37] cursor-pointer">Admin Dashboard</button></li>
          </ul>
        </div>

        <div>
          <h3 className="text-white font-semibold mb-4 text-xs uppercase tracking-[0.16em]">Customer Care</h3>
          <ul className="space-y-2 text-xs tabular-nums">
            <li><a href={`tel:${BUSINESS_INFO.phones[0]}`} className="hover:text-[#D4AF37]">{BUSINESS_INFO.phones[0]}</a></li>
            <li><a href={`tel:${BUSINESS_INFO.phones[1]}`} className="hover:text-[#D4AF37]">{BUSINESS_INFO.phones[1]}</a></li>
            <li><a href={`mailto:${BUSINESS_INFO.email}`} className="hover:text-[#D4AF37] break-all">{BUSINESS_INFO.email}</a></li>
            <li className="text-white/50 pt-1">{storeSettings.businessHours}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/45">
          <p>© {new Date().getFullYear()} {BUSINESS_INFO.name}. All rights reserved.</p>
          <p>{BUSINESS_INFO.domain} · Bengaluru, Karnataka</p>
        </div>
      </div>
    </footer>
  );
}
