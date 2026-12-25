import { useEffect, useState } from 'react';
import { MessageCircle, Minus, Plus, Share2, Star, X } from 'lucide-react';
import { addDoc, collection, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, formatTimestamp, handleFirestoreError } from '../lib/firebase';
import { t } from '../lib/i18n';
import { CATEGORY_ACCENTS } from '../lib/seedData';
import { buildWhatsAppOrderUrl, buildWhatsAppShareUrl } from '../lib/whatsapp';
import { OperationType, Review } from '../types';

export function ProductDetailModal() {
  const {
    selectedProduct: product,
    setSelectedProduct,
    lang,
    addToCart,
    storeSettings,
    user,
    loginWithGoogle,
    notify,
  } = useApp();

  const [variantIdx, setVariantIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setVariantIdx(0);
    setQty(1);
    if (!product) return;
    getDocs(query(collection(db, 'reviews'), where('productId', '==', product.id), limit(25)))
      .then((snap) => {
        setReviews(snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id })));
      })
      .catch(() => setReviews([]));
  }, [product]);

  if (!product) return null;

  const accent = CATEGORY_ACCENTS[product.category];
  const variants = product.variants && product.variants.length > 0
    ? product.variants
    : [{ label: product.unitLabel, price: product.price }];
  const activeVariant = variants[variantIdx] || variants[0];
  const needsDeposit =
    product.category === 'water' && activeVariant.label.toLowerCase().includes('new can');
  const displayName = lang === 'kn' && product.nameKn ? product.nameKn : product.name;
  const displayDesc = lang === 'kn' && product.descriptionKn ? product.descriptionKn : product.description;

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await loginWithGoogle();
      return;
    }
    if (comment.trim().length < 2) return;
    setSubmittingReview(true);
    try {
      const payload = {
        productId: product.id,
        userId: user.uid,
        userName: user.displayName || 'Customer',
        rating,
        comment: comment.trim().slice(0, 800),
        createdAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'reviews'), payload);
      setReviews((prev) => [{ ...payload, id: ref.id, createdAt: new Date().toISOString() }, ...prev]);
      setComment('');
      notify('Review submitted.', 'success');
    } catch (err) {
      notify('Could not submit review right now. Make sure catalog products are published by Admin.', 'error');
      console.error(err);
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print">
      <div className="relative bg-[#141414] border border-white/15 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <button
          onClick={() => setSelectedProduct(null)}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-10 p-2 bg-[#101010]/80 text-white/80 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="bg-[#1b1b1b] aspect-[4/3] md:aspect-auto md:min-h-[420px]">
            {product.imageUrl && (
              <img
                src={product.imageUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <div className="p-6 sm:p-8 flex flex-col">
            <p className="text-xs font-medium mb-2" style={{ color: accent.hex }}>
              {lang === 'kn' ? accent.labelKn : accent.label} · {product.inStock && product.stock > 0 ? `${t(lang, 'inStock')} (${product.stock})` : t(lang, 'outOfStock')}
            </p>
            <h2 className="font-display text-3xl font-semibold text-white mb-3">{displayName}</h2>
            <p className="text-sm text-white/75 leading-relaxed mb-5">{displayDesc}</p>

            {/* Variant Selection */}
            <div className="mb-5">
              <p className="text-xs text-white/50 mb-2">Select Pack / Size</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v, i) => (
                  <button
                    key={v.label}
                    type="button"
                    onClick={() => setVariantIdx(i)}
                    className={`px-3 py-2 text-xs border transition-colors cursor-pointer ${
                      i === variantIdx
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                        : 'border-white/15 text-white/75 hover:border-white/35'
                    }`}
                  >
                    {v.label} · ₹{v.price}
                  </button>
                ))}
              </div>
            </div>

            {/* Price & Qty */}
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/10">
              <div className="tabular-nums">
                <p className="text-2xl font-semibold text-white">₹{activeVariant.price * qty}</p>
                {needsDeposit && (
                  <p className="text-xs text-[#6db6f0]">
                    + ₹{storeSettings.waterCanDeposit * qty} refundable can deposit at checkout
                  </p>
                )}
              </div>
              <div className="flex items-center border border-white/20">
                <button
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-white/80 hover:text-white cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-4 text-sm font-medium tabular-nums">{qty}</span>
                <button
                  onClick={() => setQty((q) => Math.min(50, q + 1))}
                  className="p-2.5 text-white/80 hover:text-white cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="pt-5 flex flex-col gap-3">
              <button
                disabled={!product.inStock || product.stock <= 0}
                onClick={() => {
                  addToCart(product, activeVariant.label, activeVariant.price, qty);
                  setSelectedProduct(null);
                }}
                className="w-full py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] disabled:bg-white/10 disabled:text-white/40 cursor-pointer"
              >
                {t(lang, 'addToCart')}
              </button>
              <div className="grid grid-cols-2 gap-3">
                <a
                  href={buildWhatsAppOrderUrl({
                    whatsappNumber: storeSettings.whatsappNumber,
                    items: [{
                      productId: product.id,
                      name: product.name,
                      category: product.category,
                      variantLabel: activeVariant.label,
                      price: activeVariant.price,
                      quantity: qty,
                    }],
                    totalAmount: activeVariant.price * qty,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 py-2.5 border border-white/20 text-xs text-white hover:border-[#D4AF37] hover:text-[#D4AF37]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Order on WhatsApp</span>
                </a>
                <a
                  href={buildWhatsAppShareUrl(`Check out ${product.name} (${activeVariant.label}) at ₹${activeVariant.price} from SWEETPOT PRODUCTS: ${window.location.origin}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 py-2.5 border border-white/20 text-xs text-white hover:border-white/40"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Legal & Labelling Table + Reviews */}
        <div className="p-6 sm:p-8 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h3 className="text-sm font-semibold text-[#D4AF37] mb-3">{t(lang, 'legalInfo')}</h3>
            <dl className="divide-y divide-white/10 text-xs">
              {[
                ['Net Quantity', product.netQuantity || product.unitLabel],
                ['Harvest Date', product.harvestDate],
                ['Packing Date', product.packingDate],
                ['Best Before', product.bestBefore],
                ['Storage Instructions', product.storageInstructions],
                ['Batch Number', product.batchNumber],
                ['FSSAI Licence No.', product.fssaiNumber],
                ['Manufacturer', product.manufacturer],
                ['Packer / Marketer', product.packer],
                ['Ingredients', product.ingredients],
                ['Nutritional Information', product.nutritionInfo],
                ['Customer Care', product.customerCare],
              ]
                .filter(([, val]) => Boolean(val))
                .map(([label, val]) => (
                  <div key={label as string} className="py-2 grid grid-cols-5 gap-3">
                    <dt className="col-span-2 text-white/50">{label}</dt>
                    <dd className="col-span-3 text-white/85">{val}</dd>
                  </div>
                ))}
            </dl>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#D4AF37] mb-3">
              Customer Reviews ({reviews.length})
            </h3>
            <div className="space-y-3 max-h-48 overflow-y-auto mb-4">
              {reviews.length === 0 ? (
                <p className="text-xs text-white/45">No reviews yet. Be the first to share your experience.</p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="bg-[#171717] p-3 border border-white/10">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-white">{rev.userName}</span>
                      <span className="text-[#D4AF37] inline-flex items-center gap-0.5 tabular-nums">
                        <Star className="w-3 h-3 fill-[#D4AF37]" />
                        {rev.rating}
                      </span>
                    </div>
                    <p className="text-xs text-white/75">{rev.comment}</p>
                    <p className="text-[11px] text-white/40 mt-1">{formatTimestamp(rev.createdAt)}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={submitReview} className="space-y-2.5 border-t border-white/10 pt-4">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-white/60">Your rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-4 h-4 ${star <= rating ? 'text-[#D4AF37] fill-[#D4AF37]' : 'text-white/25'}`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                placeholder={user ? 'Write a short review...' : 'Sign in to leave a review'}
                className="w-full px-3 py-2 bg-[#171717] border border-white/15 text-xs text-white placeholder:text-white/35 focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={submittingReview}
                className="px-4 py-2 bg-white/10 text-xs text-white hover:bg-[#D4AF37] hover:text-[#101010] transition-colors cursor-pointer"
              >
                {user ? (submittingReview ? 'Submitting...' : 'Post Review') : 'Sign in to Review'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
