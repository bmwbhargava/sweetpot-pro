import { useState } from 'react';
import { Menu, ShoppingBag, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../lib/i18n';
import { AppView } from '../types';

export function Navbar() {
  const { view, navigate, lang, setLang, user, role, cartCount, setCartOpen } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryLinks: { label: string; target: AppView }[] = [
    { label: t(lang, 'navShop'), target: 'shop' },
    { label: t(lang, 'navWater'), target: 'water' },
    { label: t(lang, 'navHoney'), target: 'honey' },
    { label: t(lang, 'navMicrogreens'), target: 'microgreens' },
    { label: t(lang, 'navContact'), target: 'contact' },
  ];

  const handleNav = (target: AppView) => {
    navigate(target);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#101010]/95 backdrop-blur-md border-b border-white/10 no-print">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          onClick={() => handleNav('home')}
          className="font-display text-2xl font-semibold tracking-[0.14em] text-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t(lang, 'brand')}
        </button>

        {/* Zone 2: Clean single-line text links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-white/75">
          {primaryLinks.map((item) => {
            const active = view === item.target;
            return (
              <button
                key={item.target}
                onClick={() => handleNav(item.target)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b ${
                  active
                    ? 'text-[#D4AF37] border-[#D4AF37]'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Concise Action Controls */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setLang(lang === 'en' ? 'kn' : 'en')}
            className="hidden sm:inline-flex px-2.5 py-1.5 text-xs font-medium text-white/75 hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Toggle language"
          >
            {lang === 'en' ? 'ಕನ್ನಡ' : 'English'}
          </button>

          <button
            onClick={() => handleNav(user ? (role === 'admin' ? 'admin' : role === 'delivery' ? 'delivery' : 'account') : 'account')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-white/80 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>{user ? (role === 'admin' ? t(lang, 'navAdmin') : role === 'delivery' ? t(lang, 'navDelivery') : t(lang, 'navAccount')) : t(lang, 'navLogin')}</span>
          </button>

          <button
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="tabular-nums">{t(lang, 'cart')} ({cartCount})</span>
          </button>

          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden p-2 text-white/80 hover:text-white cursor-pointer"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#141414] border-t border-white/10 px-6 py-5 space-y-2">
          <button onClick={() => handleNav('home')} className="block w-full text-left py-2 text-sm text-white/85 hover:text-[#D4AF37]">{t(lang, 'navHome')}</button>
          {primaryLinks.map((item) => (
            <button
              key={item.target}
              onClick={() => handleNav(item.target)}
              className="block w-full text-left py-2 text-sm text-white/85 hover:text-[#D4AF37]"
            >
              {item.label}
            </button>
          ))}
          <button onClick={() => handleNav('subscriptions')} className="block w-full text-left py-2 text-sm text-white/85 hover:text-[#D4AF37]">{t(lang, 'navSubscriptions')}</button>
          <button onClick={() => handleNav('about')} className="block w-full text-left py-2 text-sm text-white/85 hover:text-[#D4AF37]">{t(lang, 'navAbout')}</button>
          <div className="pt-3 border-t border-white/10 flex flex-wrap gap-3 items-center">
            <button onClick={() => handleNav('account')} className="text-sm text-[#D4AF37]">{t(lang, 'navAccount')}</button>
            {role === 'admin' && <button onClick={() => handleNav('admin')} className="text-sm text-[#D4AF37]">{t(lang, 'navAdmin')}</button>}
            {role === 'delivery' && <button onClick={() => handleNav('delivery')} className="text-sm text-[#D4AF37]">{t(lang, 'navDelivery')}</button>}
            <button
              onClick={() => setLang(lang === 'en' ? 'kn' : 'en')}
              className="ml-auto text-xs px-3 py-1 border border-white/15 text-white/80"
            >
              {lang === 'en' ? 'ಕನ್ನಡ' : 'English'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
