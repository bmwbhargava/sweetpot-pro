import { BUSINESS_INFO, HERO_IMAGE } from '../lib/seedData';
import { useApp } from '../context/AppContext';

export function AboutView() {
  const { navigate, storeSettings } = useApp();

  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center mb-16">
        <div>
          <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-3">Our Story</p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-white mb-5">
            {BUSINESS_INFO.tagline}
          </h1>
          <p className="text-sm text-white/75 leading-relaxed mb-4">
            Based on Pipeline Road, Srinivasa Nagar, Sunkadakatte in Bengaluru, SWEETPOT PRODUCTS brings together three everyday natural essentials under one local delivery platform: 20L mineral drinking water cans, 250g glass-jar Agumbe honey, and freshly harvested microgreens.
          </p>
          <p className="text-sm text-white/70 leading-relaxed mb-6">
            Every product listing includes editable compliance, batch, packing, and storage fields so customers always see verified details published directly by our team.
          </p>
          <button
            onClick={() => navigate('shop')}
            className="px-6 py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold cursor-pointer"
          >
            Explore Our Products
          </button>
        </div>
        <div className="aspect-[16/10] overflow-hidden border border-white/10">
          <img
            src={HERO_IMAGE}
            alt="Sweetpot Products collection"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-white/10 pt-12 text-sm">
        <div>
          <h2 className="font-semibold text-white mb-2">Drinking Water</h2>
          <p className="text-white/65 leading-relaxed">
            Daily, alternate-day, and weekly 20L water can supply plus bulk event orders across West Bengaluru.
          </p>
        </div>
        <div>
          <h2 className="font-semibold text-white mb-2">Agumbe Honey</h2>
          <p className="text-white/65 leading-relaxed">
            Packed in a signature 250g glass jar with black-and-gold closure and transparent batch information.
          </p>
        </div>
        <div>
          <h2 className="font-semibold text-white mb-2">Fresh Microgreens</h2>
          <p className="text-white/65 leading-relaxed">
            Six crisp varieties packed in 100g clear food-grade containers with harvest date, storage instructions, and weekly subscriptions.
          </p>
        </div>
      </div>

      <div className="mt-14 bg-[#171717] border border-white/10 p-8 text-xs text-white/65 flex flex-wrap justify-between gap-4">
        <div>
          <p className="text-white font-semibold mb-1">Business Compliance Reference</p>
          <p>FSSAI Licence: {storeSettings.fssaiNumber || 'Pending verification'}</p>
        </div>
        <div>
          <p className="text-white font-semibold mb-1">Location</p>
          <p>{BUSINESS_INFO.fullAddress}</p>
        </div>
      </div>
    </div>
  );
}
