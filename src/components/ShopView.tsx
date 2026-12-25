import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../lib/i18n';
import { CATEGORY_ACCENTS } from '../lib/seedData';
import { CategoryId } from '../types';
import { ProductCard } from './ProductCard';

export function ShopView({ forcedCategory }: { forcedCategory?: CategoryId }) {
  const {
    lang,
    products,
    productsLoading,
    usingDemoCatalog,
    selectedCategory,
    setSelectedCategory,
    storeSettings,
    navigate,
  } = useApp();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');

  const activeCategory: CategoryId | 'all' = forcedCategory || selectedCategory;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = products.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        p.category.includes(q)
      );
    });
    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [products, activeCategory, search, sortBy]);

  const accent = activeCategory === 'all' ? null : CATEGORY_ACCENTS[activeCategory];

  return (
    <div className="max-w-7xl mx-auto px-6 py-14">
      <div className="border-b border-white/10 pb-8 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p
            className="text-xs tracking-[0.2em] uppercase mb-2"
            style={{ color: accent ? accent.hex : '#D4AF37' }}
          >
            {accent ? (lang === 'kn' ? accent.subtitleKn : accent.subtitle) : 'Sweetpot Catalog'}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-white">
            {accent ? (lang === 'kn' ? accent.labelKn : accent.label) : t(lang, 'allCategories')}
          </h1>
          {activeCategory === 'water' && (
            <p className="text-sm text-white/65 mt-2">
              20L transparent blue water cans starting at ₹30. Refundable new-can deposit: ₹{storeSettings.waterCanDeposit} (configurable by Admin).{' '}
              <button
                onClick={() => navigate('subscriptions')}
                className="text-[#6db6f0] underline cursor-pointer"
              >
                Explore monthly water plans
              </button>
            </p>
          )}
          {activeCategory === 'microgreens' && (
            <p className="text-sm text-white/65 mt-2">
              Packed in 100g transparent food-grade containers with harvest and packing dates.{' '}
              <button
                onClick={() => navigate('subscriptions')}
                className="text-[#65c07d] underline cursor-pointer"
              >
                Start weekly fresh subscription
              </button>
            </p>
          )}
          {activeCategory === 'honey' && (
            <p className="text-sm text-white/65 mt-2">
              Presented in a 250g glass jar with black-and-gold packaging. Batch and certification fields can be managed in Admin.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              className="pl-9 pr-3 py-2 bg-[#171717] border border-white/15 text-sm text-white placeholder:text-white/35 focus:border-[#D4AF37] focus:outline-none w-60"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'price_asc' | 'price_desc')}
            className="px-3 py-2 bg-[#171717] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {!forcedCategory && (
        <div className="flex flex-wrap items-center gap-2 mb-8">
          {(['all', 'water', 'honey', 'microgreens'] as const).map((cat) => {
            const active = activeCategory === cat;
            const label = cat === 'all' ? t(lang, 'allCategories') : lang === 'kn' ? CATEGORY_ACCENTS[cat].labelKn : CATEGORY_ACCENTS[cat].label;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4AF37] text-[#101010] border-[#D4AF37]'
                    : 'bg-[#171717] text-white/75 border-white/15 hover:border-white/35'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {usingDemoCatalog && (
        <p className="text-xs text-white/50 mb-6 pb-4 border-b border-white/10">
          {t(lang, 'demoDataNotice')}
        </p>
      )}

      {productsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 bg-[#171717] border border-white/10 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#171717] border border-white/10 p-12 text-center">
          <p className="text-white/70 mb-4">No products matched your search.</p>
          <button
            onClick={() => {
              setSearch('');
              setSelectedCategory('all');
            }}
            className="px-5 py-2 bg-[#D4AF37] text-[#101010] text-sm font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
