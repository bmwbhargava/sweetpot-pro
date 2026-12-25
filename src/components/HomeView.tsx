import { useState } from 'react';
import { ArrowRight, MessageCircle, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../lib/i18n';
import {
  BUSINESS_INFO,
  CATEGORY_ACCENTS,
  DEMO_TESTIMONIALS,
  HERO_IMAGE,
} from '../lib/seedData';
import { buildWhatsAppOrderUrl } from '../lib/whatsapp';
import { CategoryId } from '../types';
import { ProductCard } from './ProductCard';
import { GoogleMapsView } from './GoogleMapsView';

export function HomeView() {
  const { lang, navigate, products, deliveryAreas, storeSettings } = useApp();
  const [pinQuery, setPinQuery] = useState('');
  const [pinResult, setPinResult] = useState<string | null>(null);

  const bestSellers = products.filter((p) => p.bestSeller).slice(0, 4);
  const categories: CategoryId[] = ['water', 'honey', 'microgreens'];

  const checkPin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinQuery.trim();
    if (!/^[0-9]{6}$/.test(clean)) {
      setPinResult('Please enter a valid 6-digit Bengaluru PIN code.');
      return;
    }
    const found = deliveryAreas.find((a) => a.pinCode === clean && a.active);
    if (found) {
      setPinResult(
        `Delivery available in ${found.name} (${found.pinCode}). Standard charge ₹${found.deliveryCharge}${found.freeAbove ? `, free above ₹${found.freeAbove}` : ''}.`
      );
    } else {
      setPinResult(
        `PIN ${clean} is outside our listed zones. Message us on WhatsApp (${storeSettings.whatsappNumber}) to check custom delivery.`
      );
    }
  };

  return (
    <div className="bg-[#101010] text-white">
      {/* HERO SECTION */}
      <section className="relative min-h-[78vh] flex items-center overflow-hidden border-b border-white/10">
        <img
          src={HERO_IMAGE}
          alt="Sweetpot mineral drinking water, Agumbe honey jar, and fresh microgreens"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#101010]/95 via-[#101010]/75 to-[#101010]/25"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-6 py-24 w-full">
          <div className="max-w-2xl">
            <p className="text-xs tracking-[0.22em] uppercase text-[#D4AF37] mb-4">
              {BUSINESS_INFO.name} · Sunkadakatte, Bengaluru
            </p>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-semibold leading-[1.05] text-white mb-6">
              {t(lang, 'tagline')}
            </h1>
            <p className="text-base sm:text-lg text-white/80 leading-relaxed mb-9 max-w-xl">
              {t(lang, 'heroSub')}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                onClick={() => navigate('shop')}
                className="px-7 py-3.5 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>{t(lang, 'shopNow')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigate('subscriptions')}
                className="px-7 py-3.5 border border-white/30 text-white text-sm font-medium hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors whitespace-nowrap cursor-pointer"
              >
                {t(lang, 'navSubscriptions')}
              </button>
              <a
                href={buildWhatsAppOrderUrl({ whatsappNumber: storeSettings.whatsappNumber })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-[#D4AF37] hover:underline whitespace-nowrap py-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t(lang, 'orderWhatsApp')}</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: THREE PREMIUM CATEGORY CARDS */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">
              {t(lang, 'ourProducts')}
            </p>
            <h2 className="font-display text-4xl font-semibold text-white">
              Three Essentials. One Trusted Source.
            </h2>
          </div>
          <button
            onClick={() => navigate('shop')}
            className="text-sm text-[#D4AF37] hover:underline inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>{t(lang, 'exploreProducts')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          {categories.map((cat) => {
            const meta = CATEGORY_ACCENTS[cat];
            return (
              <button
                key={cat}
                onClick={() => navigate(cat)}
                className="group relative aspect-[4/3] overflow-hidden bg-[#171717] border border-white/10 hover:border-white/30 text-left cursor-pointer"
              >
                <img
                  src={meta.image}
                  alt={meta.label}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute inset-x-0 bottom-0 p-6">
                  <span
                    className="block h-0.5 w-10 mb-3 transition-all duration-300 group-hover:w-16"
                    style={{ backgroundColor: meta.hex }}
                  />
                  <h3 className="font-display text-3xl text-white font-semibold">
                    {lang === 'kn' ? meta.labelKn : meta.label}
                  </h3>
                  <p className="text-sm text-white/75 mt-1">
                    {lang === 'kn' ? meta.subtitleKn : meta.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: BEST SELLERS */}
      <section className="border-t border-white/10 bg-[#141414]">
        <div className="max-w-7xl mx-auto px-6 py-20">
          <div className="flex items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">
                {t(lang, 'bestSellers')}
              </p>
              <h2 className="font-display text-4xl font-semibold text-white">
                Customer Favourites
              </h2>
            </div>
            <button
              onClick={() => navigate('shop')}
              className="text-sm text-white/75 hover:text-[#D4AF37] transition-colors cursor-pointer whitespace-nowrap"
            >
              View All →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {bestSellers.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4: WHY CHOOSE & HOW IT WORKS */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-stretch">
          <div>
            <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">
              {t(lang, 'whyChoose')}
            </p>
            <h2 className="font-display text-4xl font-semibold text-white mb-8">
              Everyday Quality, Delivered Reliably
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-sm">
              {[
                { title: '01. Quality-Focused Products', body: 'Carefully packed drinking water, Agumbe honey jars, and fresh microgreens containers.' },
                { title: '02. Convenient Home Delivery', body: 'Scheduled doorstep drop-offs across Sunkadakatte, Peenya, Vijayanagar, and Rajajinagar.' },
                { title: '03. Easy Online Ordering', body: 'Quick cart checkout, COD support, Razorpay readiness, or direct WhatsApp ordering.' },
                { title: '04. Monthly Subscriptions', body: 'Automated 20L water can refills and weekly fresh microgreens deliveries with pause/resume.' },
                { title: '05. Transparent Billing', body: 'Clear breakdown of item totals, deposits, delivery fees, and downloadable invoices.' },
                { title: '06. Direct Customer Care', body: `Reach us directly on ${BUSINESS_INFO.phones[0]} or ${BUSINESS_INFO.email}.` },
              ].map((item) => (
                <div key={item.title} className="pt-4 border-t border-white/10">
                  <h3 className="font-semibold text-white mb-1.5">{item.title}</h3>
                  <p className="text-white/65 leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#171717] border border-white/10 p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">
                {t(lang, 'howItWorks')}
              </p>
              <h2 className="font-display text-3xl font-semibold text-white mb-8">
                From Selection to Doorstep
              </h2>
              <ol className="space-y-6">
                {[
                  ['1', 'Select your products or plan', 'Choose single items, bulk water orders, or recurring water and microgreens plans.'],
                  ['2', 'Confirm delivery zone & slot', 'Enter your Bengaluru PIN code to calculate delivery charge and pick a preferred time window.'],
                  ['3', 'Pay online, COD, or WhatsApp', 'Complete booking securely or share your itemized cart directly on WhatsApp.'],
                  ['4', 'Track doorstep delivery', 'Monitor live order status and view monthly statements inside your account dashboard.'],
                ].map(([num, title, desc]) => (
                  <li key={num} className="flex gap-5 items-start">
                    <span className="font-display text-3xl text-[#D4AF37] leading-none tabular-nums w-6 shrink-0">
                      {num}
                    </span>
                    <div>
                      <h3 className="font-semibold text-white text-sm mb-1">{title}</h3>
                      <p className="text-sm text-white/65 leading-relaxed">{desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="pt-8 mt-8 border-t border-white/10 flex flex-wrap gap-4">
              <button
                onClick={() => navigate('subscriptions')}
                className="px-6 py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] transition-colors cursor-pointer"
              >
                Start a Subscription
              </button>
              <button
                onClick={() => navigate('water')}
                className="px-6 py-3 border border-white/20 text-white text-sm hover:border-[#1478C8] hover:text-[#6db6f0] transition-colors cursor-pointer"
              >
                Order 20L Water Can
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: TESTIMONIALS */}
      <section className="border-t border-white/10 bg-[#141414]">
        <div className="max-w-7xl mx-auto px-6 py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-10">
            <div>
              <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">
                {t(lang, 'testimonials')}
              </p>
              <h2 className="font-display text-4xl font-semibold text-white">
                Trusted Across West Bengaluru
              </h2>
            </div>
            <span className="text-xs text-white/40">Sample customer feedback shown for preview</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {DEMO_TESTIMONIALS.map((item) => (
              <blockquote key={item.name} className="bg-[#171717] border border-white/10 p-7 flex flex-col justify-between">
                <p className="text-sm text-white/80 leading-relaxed mb-6">“{item.quote}”</p>
                <footer className="text-xs text-white/55">
                  <span className="font-semibold text-white">{item.name}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{item.area}</span>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: DELIVERY AREAS & INTERACTIVE GOOGLE MAP */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">
                {t(lang, 'deliveryAreas')}
              </p>
              <h2 className="font-display text-4xl font-semibold text-white mb-4">
                Serving Bengaluru Doorsteps
              </h2>
              <p className="text-sm text-white/65 mb-6 leading-relaxed">
                Operating from {BUSINESS_INFO.addressLine1}, {BUSINESS_INFO.addressLine2}. Check your PIN code for local delivery availability and charges.
              </p>

              <form onSubmit={checkPin} className="flex gap-2 mb-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinQuery}
                    onChange={(e) => setPinQuery(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder={t(lang, 'pinCodeCheck')}
                    className="w-full pl-9 pr-3 py-2.5 bg-[#171717] border border-white/15 text-sm text-white placeholder:text-white/35 focus:border-[#D4AF37] focus:outline-none tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] transition-colors cursor-pointer"
                >
                  {t(lang, 'check')}
                </button>
              </form>
              {pinResult && (
                <p className="text-xs text-white/80 mb-6 leading-relaxed">{pinResult}</p>
              )}

              <div className="divide-y divide-white/10 border-t border-b border-white/10 mt-6">
                {deliveryAreas
                  .filter((a) => a.active)
                  .map((area) => (
                    <div key={area.id} className="py-3 flex items-center justify-between text-sm">
                      <div>
                        <span className="text-white font-medium">
                          {lang === 'kn' && area.nameKn ? area.nameKn : area.name}
                        </span>
                        <span className="text-white/40 ml-2 text-xs tabular-nums">{area.pinCode}</span>
                      </div>
                      <span className="text-white/65 tabular-nums">
                        ₹{area.deliveryCharge}
                        {area.freeAbove ? ` · Free ≥ ₹${area.freeAbove}` : ''}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/10">
              <p className="text-xs text-white/50 mb-3">{t(lang, 'contactTitle')}</p>
              <div className="flex flex-wrap gap-4 items-center text-sm">
                <a href={`tel:${BUSINESS_INFO.phones[0]}`} className="text-white hover:text-[#D4AF37] tabular-nums">
                  {BUSINESS_INFO.phones[0]}
                </a>
                <span aria-hidden="true" className="text-white/25">/</span>
                <a href={`tel:${BUSINESS_INFO.phones[1]}`} className="text-white hover:text-[#D4AF37] tabular-nums">
                  {BUSINESS_INFO.phones[1]}
                </a>
                <button
                  onClick={() => navigate('contact')}
                  className="ml-auto text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Contact Page →
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <GoogleMapsView heightClass="h-[420px] lg:h-full lg:min-h-[460px]" />
          </div>
        </div>
      </section>
    </div>
  );
}
