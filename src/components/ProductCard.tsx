import { CATEGORY_ACCENTS } from '../lib/seedData';
import { useApp } from '../context/AppContext';
import { t } from '../lib/i18n';
import { Product } from '../types';
import { Droplets, Leaf, Sparkles } from 'lucide-react';

export function ProductCard({ product }: { product: Product }) {
  const { lang, addToCart, setSelectedProduct } = useApp();
  const accent = CATEGORY_ACCENTS[product.category];
  const displayName = lang === 'kn' && product.nameKn ? product.nameKn : product.name;

  const CategoryIcon =
    product.category === 'water'
      ? Droplets
      : product.category === 'microgreens'
        ? Leaf
        : Sparkles;

  return (
    <article className="group bg-[#171717] border border-white/10 hover:border-white/25 transition-all duration-200 flex flex-col">
      <button
        type="button"
        onClick={() => setSelectedProduct(product)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#1f1f1f] text-left cursor-pointer"
      >
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-white/40 gap-2">
            <CategoryIcon className="w-8 h-8" style={{ color: accent.hex }} />
            <span className="text-xs">{accent.label}</span>
          </div>
        )}
      </button>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 text-xs text-white/55 mb-2">
          <span style={{ color: accent.hex }} className="font-medium">
            {lang === 'kn' ? accent.labelKn : accent.label}
          </span>
          <span aria-hidden="true">·</span>
          <span className="ml-auto">
            {product.inStock && product.stock > 0 ? t(lang, 'inStock') : t(lang, 'outOfStock')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSelectedProduct(product)}
          className="text-left cursor-pointer"
        >
          <h3 className="text-base font-semibold text-white group-hover:text-[#D4AF37] transition-colors leading-snug">
            {displayName}
          </h3>
        </button>

        <p className="text-xs text-white/50 mt-1 mb-5">{product.unitLabel}</p>

        <div className="mt-auto flex items-center justify-between gap-3 pt-3 border-t border-white/10">
          <div className="tabular-nums">
            <span className="text-lg font-semibold text-white">₹{product.price}</span>
            {product.category === 'water' && product.depositAmount ? (
              <span className="block text-[11px] text-white/45">
                New can deposit ₹{product.depositAmount}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={!product.inStock || product.stock <= 0}
            onClick={() =>
              addToCart(
                product,
                product.variants?.[0]?.label || product.unitLabel,
                product.variants?.[0]?.price ?? product.price,
                1
              )
            }
            className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#101010] hover:bg-[#e2c155] disabled:bg-white/10 disabled:text-white/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t(lang, 'addToCart')}
          </button>
        </div>
      </div>
    </article>
  );
}
