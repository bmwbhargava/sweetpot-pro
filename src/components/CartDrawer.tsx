import { useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db } from '../lib/firebase';
import { t } from '../lib/i18n';
import { DEMO_COUPONS } from '../lib/seedData';
import { Coupon } from '../types';

export function calculateCartTotals(
  cart: { price: number; quantity: number; depositAmount?: number }[],
  deliveryCharge: number,
  gstPercent: number,
  coupon: Coupon | null
) {
  const subtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const depositTotal = cart.reduce((sum, i) => sum + (i.depositAmount || 0) * i.quantity, 0);
  let discount = 0;
  if (coupon && coupon.active && subtotal >= coupon.minOrder) {
    discount =
      coupon.discountType === 'percent'
        ? Math.round((subtotal * coupon.value) / 100)
        : Math.min(subtotal, coupon.value);
  }
  const taxable = Math.max(0, subtotal - discount);
  const taxAmount = Math.round((taxable * gstPercent) / 100);
  const total = Math.max(0, taxable + taxAmount + deliveryCharge + depositTotal);
  return { subtotal, depositTotal, discount, taxAmount, deliveryCharge, total };
}

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    appliedCoupon,
    setAppliedCoupon,
    storeSettings,
    lang,
    navigate,
    notify,
  } = useApp();
  const [couponInput, setCouponInput] = useState('');

  if (!cartOpen) return null;

  const subtotalRaw = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const baseDelivery =
    subtotalRaw === 0 || subtotalRaw >= storeSettings.freeDeliveryThreshold
      ? 0
      : storeSettings.defaultDeliveryCharge ?? 40;
  const totals = calculateCartTotals(cart, baseDelivery, storeSettings.gstPercent, appliedCoupon);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    try {
      const snap = await getDoc(doc(db, 'coupons', `coupon-${code}`));
      if (snap.exists()) {
        const data = snap.data() as Coupon;
        if (data.active && subtotalRaw >= data.minOrder) {
          setAppliedCoupon(data);
          notify(`Coupon ${data.code} applied.`, 'success');
          return;
        }
        notify(`Minimum order ₹${data.minOrder} required for ${code}.`, 'error');
        return;
      }
    } catch {
      // fall through to demo coupon lookup if DB empty
    }
    const demo = DEMO_COUPONS.find((c) => c.code === code && c.active);
    if (demo) {
      if (subtotalRaw >= demo.minOrder) {
        setAppliedCoupon(demo);
        notify(`Coupon ${demo.code} applied.`, 'success');
      } else {
        notify(`Minimum order ₹${demo.minOrder} required for ${code}.`, 'error');
      }
    } else {
      notify('Coupon code not found.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={() => setCartOpen(false)}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md bg-[#141414] border-l border-white/15 flex flex-col h-full">
        <div className="px-6 h-16 border-b border-white/10 flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-white">
            {t(lang, 'cart')}
          </h2>
          <button
            onClick={() => setCartOpen(false)}
            aria-label="Close cart"
            className="p-2 text-white/70 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-white/60 mb-5">{t(lang, 'emptyCart')}</p>
              <button
                onClick={() => {
                  setCartOpen(false);
                  navigate('shop');
                }}
                className="px-6 py-2.5 bg-[#D4AF37] text-[#101010] text-sm font-semibold cursor-pointer"
              >
                {t(lang, 'exploreProducts')}
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={`${item.productId}-${item.variantLabel}`}
                className="flex gap-4 pb-4 border-b border-white/10"
              >
                <div className="w-20 h-20 bg-[#1f1f1f] shrink-0 overflow-hidden">
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-medium text-white truncate">{item.name}</h3>
                  <p className="text-xs text-white/50 mt-0.5">{item.variantLabel}</p>
                  {item.depositAmount ? (
                    <p className="text-[11px] text-[#6db6f0]">+ ₹{item.depositAmount} can deposit / unit</p>
                  ) : null}
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center border border-white/15">
                      <button
                        onClick={() => updateCartQty(item.productId, item.variantLabel, item.quantity - 1)}
                        className="p-1.5 text-white/75 hover:text-white cursor-pointer"
                        aria-label="Decrease"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-3 text-xs tabular-nums">{item.quantity}</span>
                      <button
                        onClick={() => updateCartQty(item.productId, item.variantLabel, item.quantity + 1)}
                        className="p-1.5 text-white/75 hover:text-white cursor-pointer"
                        aria-label="Increase"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-white tabular-nums">
                        ₹{item.price * item.quantity}
                      </span>
                      <button
                        onClick={() => removeFromCart(item.productId, item.variantLabel)}
                        aria-label="Remove item"
                        className="text-white/40 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 border-t border-white/10 space-y-4 bg-[#111111]">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder={t(lang, 'couponPlaceholder')}
                className="flex-1 px-3 py-2 bg-[#171717] border border-white/15 text-xs text-white placeholder:text-white/35 focus:border-[#D4AF37] focus:outline-none uppercase"
              />
              <button
                type="submit"
                className="px-4 py-2 border border-white/20 text-xs text-white hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer"
              >
                {t(lang, 'applyCoupon')}
              </button>
            </form>

            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-[#65c07d]">
                <span>Coupon applied: {appliedCoupon.code}</span>
                <button
                  onClick={() => setAppliedCoupon(null)}
                  className="underline text-white/60 hover:text-white cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between text-white/70">
                <dt>{t(lang, 'subtotal')}</dt>
                <dd className="tabular-nums">₹{totals.subtotal}</dd>
              </div>
              {totals.depositTotal > 0 && (
                <div className="flex justify-between text-[#6db6f0]">
                  <dt>{t(lang, 'deposit')}</dt>
                  <dd className="tabular-nums">₹{totals.depositTotal}</dd>
                </div>
              )}
              <div className="flex justify-between text-white/70">
                <dt>{t(lang, 'deliveryCharge')}</dt>
                <dd className="tabular-nums">
                  {totals.deliveryCharge === 0 ? 'Free' : `₹${totals.deliveryCharge}`}
                </dd>
              </div>
              {storeSettings.gstPercent > 0 && (
                <div className="flex justify-between text-white/70">
                  <dt>{t(lang, 'taxes')} ({storeSettings.gstPercent}%)</dt>
                  <dd className="tabular-nums">₹{totals.taxAmount}</dd>
                </div>
              )}
              {totals.discount > 0 && (
                <div className="flex justify-between text-[#65c07d]">
                  <dt>{t(lang, 'discount')}</dt>
                  <dd className="tabular-nums">−₹{totals.discount}</dd>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold text-white pt-2 border-t border-white/10">
                <dt>{t(lang, 'total')}</dt>
                <dd className="tabular-nums">₹{totals.total}</dd>
              </div>
            </dl>

            <p className="text-[11px] text-white/45">
              {t(lang, 'freeDeliveryAbove')} ₹{storeSettings.freeDeliveryThreshold}. Exact delivery fee confirmed by PIN at checkout.
            </p>

            <button
              onClick={() => {
                setCartOpen(false);
                navigate('checkout');
              }}
              className="w-full py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] transition-colors cursor-pointer"
            >
              {t(lang, 'checkout')}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
