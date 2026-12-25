import { useMemo, useState } from 'react';
import { CheckCircle2, MessageCircle } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, generateDocId, handleFirestoreError } from '../lib/firebase';
import { isSupabaseConfigured, saveOrderToSupabase } from '../lib/supabase';
import { buildWhatsAppOrderUrl } from '../lib/whatsapp';
import { calculateCartTotals } from './CartDrawer';
import { InvoiceModal } from './InvoiceModal';
import { OperationType, Order, PaymentMethod } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

async function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutView() {
  const {
    cart,
    appliedCoupon,
    storeSettings,
    deliveryAreas,
    user,
    profile,
    loginWithGoogle,
    clearCart,
    serverConfig,
    navigate,
    notify,
  } = useApp();

  const [customerName, setCustomerName] = useState(profile?.displayName || user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.addresses?.[0]?.line || '');
  const [pinCode, setPinCode] = useState(profile?.addresses?.[0]?.pinCode || '560091');
  const [deliveryDate, setDeliveryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [timeSlot, setTimeSlot] = useState('7:00 AM – 10:00 AM');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [placing, setPlacing] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);

  const matchedArea = useMemo(
    () => deliveryAreas.find((a) => a.pinCode === pinCode.trim() && a.active) || null,
    [deliveryAreas, pinCode]
  );

  const subtotalRaw = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const deliveryCharge = useMemo(() => {
    if (subtotalRaw === 0) return 0;
    if (matchedArea) {
      if (matchedArea.freeAbove && subtotalRaw >= matchedArea.freeAbove) return 0;
      return matchedArea.deliveryCharge;
    }
    return subtotalRaw >= storeSettings.freeDeliveryThreshold
      ? 0
      : storeSettings.defaultDeliveryCharge ?? 40;
  }, [matchedArea, storeSettings.defaultDeliveryCharge, storeSettings.freeDeliveryThreshold, subtotalRaw]);

  const totals = calculateCartTotals(cart, deliveryCharge, storeSettings.gstPercent, appliedCoupon);

  const persistOrder = async (
    orderId: string,
    orderNumber: string,
    payMethod: PaymentMethod,
    payStatus: 'cod' | 'pending' | 'verification_pending',
    extra?: { razorpayOrderId?: string; razorpayPaymentId?: string }
  ): Promise<{ order: Order; supabaseSaved: boolean; supabaseWarning?: string }> => {
    const cleanItems = cart.map((i) => ({
      productId: i.productId,
      name: i.name,
      category: i.category,
      variantLabel: i.variantLabel,
      price: i.price,
      depositAmount: i.depositAmount || 0,
      quantity: i.quantity,
    }));
    const payload: Record<string, unknown> = {
      orderNumber,
      userId: user?.uid || 'guest',
      customerName: customerName.trim().slice(0, 120),
      customerPhone: customerPhone.trim().slice(0, 20),
      customerEmail: (user?.email || '').slice(0, 160),
      address: address.trim().slice(0, 500),
      pinCode: pinCode.trim().slice(0, 10),
      areaName: (matchedArea?.name || 'Bengaluru').slice(0, 100),
      deliveryDate,
      timeSlot,
      items: cleanItems,
      subtotal: totals.subtotal,
      deliveryCharge: totals.deliveryCharge,
      depositTotal: totals.depositTotal,
      taxAmount: totals.taxAmount,
      discount: totals.discount,
      couponCode: appliedCoupon?.code || '',
      total: totals.total,
      paymentMethod: payMethod,
      paymentStatus: payStatus,
      status: 'pending',
      notes: notes.trim().slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (extra?.razorpayOrderId) payload.razorpayOrderId = extra.razorpayOrderId;
    if (extra?.razorpayPaymentId) payload.razorpayPaymentId = extra.razorpayPaymentId;

    // 1. Save to Supabase automatically
    let supabaseSaved = false;
    let supabaseWarning: string | undefined;
    if (isSupabaseConfigured) {
      const sbResult = await saveOrderToSupabase({
        orderNumber,
        firebaseOrderId: user ? orderId : undefined,
        firebaseUserId: user?.uid,
        customerName,
        customerPhone,
        customerEmail: user?.email || undefined,
        address,
        pinCode,
        areaName: matchedArea?.name || 'Bengaluru',
        deliveryDate,
        timeSlot,
        items: cleanItems,
        subtotal: totals.subtotal,
        deliveryCharge: totals.deliveryCharge,
        depositTotal: totals.depositTotal,
        taxAmount: totals.taxAmount,
        discount: totals.discount,
        couponCode: appliedCoupon?.code || undefined,
        total: totals.total,
        paymentMethod: payMethod,
        paymentStatus: payStatus,
        razorpayOrderId: extra?.razorpayOrderId,
        razorpayPaymentId: extra?.razorpayPaymentId,
        notes,
      });
      supabaseSaved = sbResult.ok;
      if (!sbResult.ok) {
        supabaseWarning = sbResult.error;
        console.warn('Supabase order save warning:', sbResult.error);
      }
    }

    // 2. Also persist to Firestore when signed in (for Account/Admin/Delivery dashboards)
    if (user) {
      try {
        await setDoc(doc(db, 'orders', orderId), payload);
      } catch (err) {
        if (!supabaseSaved) {
          handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
        } else {
          console.warn('Firestore secondary write skipped:', err);
        }
      }
    } else if (!supabaseSaved) {
      throw new Error(supabaseWarning || 'Please sign in or run supabase/schema.sql in your Supabase dashboard.');
    }

    return {
      order: {
        ...(payload as unknown as Order),
        id: orderId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      supabaseSaved,
      supabaseWarning,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user && !isSupabaseConfigured) {
      await loginWithGoogle();
      return;
    }
    if (cart.length === 0) return;
    if (!/^[0-9]{6}$/.test(pinCode.trim())) {
      notify('Please enter a valid 6-digit PIN code.', 'error');
      return;
    }
    if (customerName.trim().length < 2 || customerPhone.trim().length < 8 || address.trim().length < 5) {
      notify('Please fill name, valid phone number, and full delivery address.', 'error');
      return;
    }

    setPlacing(true);
    const orderId = generateDocId('ord');
    const orderNumber = `SP-${Date.now().toString().slice(-6)}`;

    try {
      if (paymentMethod === 'whatsapp') {
        const { order: created, supabaseWarning } = await persistOrder(orderId, orderNumber, 'whatsapp', 'pending');
        void fetch('/api/whatsapp/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toPhone: storeSettings.whatsappNumber,
            message: `New Order ${orderNumber}\nName: ${customerName}\nPhone: ${customerPhone}\nTotal: ₹${totals.total}\nAddress: ${address}, PIN ${pinCode}`,
          }),
        }).catch(() => {});
        clearCart();
        setConfirmedOrder(created);
        notify(
          supabaseWarning
            ? `Order recorded. Note: ${supabaseWarning}`
            : 'Order saved! Use the WhatsApp button below to send your summary.',
          supabaseWarning ? 'info' : 'success'
        );
        return;
      }

      if (paymentMethod === 'razorpay') {
        if (!serverConfig.razorpayConfigured) {
          notify('Razorpay keys are not configured yet on the server. Choose Cash on Delivery or WhatsApp.', 'error');
          return;
        }
        const okScript = await loadRazorpayScript();
        if (!okScript || !window.Razorpay) {
          notify('Could not load Razorpay checkout SDK.', 'error');
          return;
        }
        const rzpRes = await fetch('/api/payments/razorpay/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountInRupees: totals.total,
            receipt: orderNumber,
            customerName,
            customerPhone,
          }),
        });
        const rzpData = await rzpRes.json();
        if (!rzpRes.ok) {
          notify(rzpData.error || 'Could not initialize Razorpay payment.', 'error');
          return;
        }

        const rzp = new window.Razorpay({
          key: rzpData.keyId,
          amount: rzpData.order.amount,
          currency: 'INR',
          name: 'SWEETPOT PRODUCTS',
          description: `Order ${orderNumber}`,
          order_id: rzpData.order.id,
          prefill: { name: customerName, email: user?.email || '', contact: customerPhone },
          theme: { color: '#D4AF37' },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            const verifyRes = await fetch('/api/payments/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(response),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.verified) {
              notify('Payment signature verification failed. Please contact support.', 'error');
              return;
            }
            const { order: created } = await persistOrder(
              orderId,
              orderNumber,
              'razorpay',
              'verification_pending',
              {
                razorpayOrderId: verifyData.razorpayOrderId,
                razorpayPaymentId: verifyData.razorpayPaymentId,
              }
            );
            clearCart();
            setConfirmedOrder(created);
            notify('Payment verified and order placed.', 'success');
          },
        });
        rzp.open();
        return;
      }

      // Cash on Delivery
      const { order: created, supabaseWarning } = await persistOrder(orderId, orderNumber, 'cod', 'cod');
      clearCart();
      setConfirmedOrder(created);
      notify(
        supabaseWarning
          ? `Order placed with COD. Note: ${supabaseWarning}`
          : 'Order saved with Cash on Delivery.',
        supabaseWarning ? 'info' : 'success'
      );
    } catch (err) {
      console.error(err);
      notify(err instanceof Error ? err.message : 'Order failed. Please try again.', 'error');
    } finally {
      setPlacing(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-20 text-center">
        <CheckCircle2 className="w-12 h-12 text-[#65c07d] mx-auto mb-4" />
        <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mb-2">Order Confirmed</p>
        <h1 className="font-display text-4xl font-semibold text-white mb-3">
          Order #{confirmedOrder.orderNumber}
        </h1>
        <p className="text-sm text-white/70 mb-8">
          Thank you, {confirmedOrder.customerName}. Your booking for ₹{confirmedOrder.total} has been saved to your account.
        </p>
        <div className="bg-[#171717] border border-white/10 p-6 text-left text-sm space-y-2 mb-8">
          <div className="flex justify-between"><span className="text-white/55">Delivery Address</span><span className="text-right">{confirmedOrder.address}, {confirmedOrder.pinCode}</span></div>
          <div className="flex justify-between"><span className="text-white/55">Slot</span><span>{confirmedOrder.deliveryDate} · {confirmedOrder.timeSlot}</span></div>
          <div className="flex justify-between"><span className="text-white/55">Payment</span><span>{confirmedOrder.paymentMethod.toUpperCase()} ({confirmedOrder.paymentStatus.replace(/_/g, ' ')})</span></div>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            onClick={() => setShowInvoice(true)}
            className="px-6 py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold cursor-pointer"
          >
            View / Print Invoice
          </button>
          <button
            onClick={() => navigate('account')}
            className="px-6 py-3 border border-white/20 text-white text-sm cursor-pointer"
          >
            Track in Account
          </button>
          <a
            href={buildWhatsAppOrderUrl({
              customerName: confirmedOrder.customerName,
              items: confirmedOrder.items,
              totalAmount: confirmedOrder.total,
              address: `${confirmedOrder.address}, ${confirmedOrder.pinCode}`,
              deliveryDate: confirmedOrder.deliveryDate,
              notes: `Order #${confirmedOrder.orderNumber}`,
              whatsappNumber: storeSettings.whatsappNumber,
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#285C36] text-white text-sm"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Share on WhatsApp</span>
          </a>
        </div>
        {showInvoice && (
          <InvoiceModal order={confirmedOrder} settings={storeSettings} onClose={() => setShowInvoice(false)} />
        )}
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center">
        <h1 className="font-display text-4xl font-semibold mb-4">Your cart is empty</h1>
        <p className="text-sm text-white/65 mb-8">Add mineral water, Agumbe honey, or fresh microgreens before checking out.</p>
        <button
          onClick={() => navigate('shop')}
          className="px-7 py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold cursor-pointer"
        >
          Browse Products
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-14">
      <h1 className="font-display text-4xl sm:text-5xl font-semibold text-white mb-2">Checkout</h1>
      <p className="text-sm text-white/60 mb-10">
        {user ? `Signed in as ${user.email}` : 'Sign in with Google to track orders, download invoices, and reorder anytime.'}
      </p>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-[#171717] border border-white/10 p-6 space-y-4">
            <h2 className="font-semibold text-white text-base">Delivery Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-white/60 mb-1.5">Full Name</label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-white/60 mb-1.5">Mobile Number</label>
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-white/60 mb-1.5">Complete Address</label>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House/Flat No., Street, Landmark"
                className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-white/60 mb-1.5">PIN Code</label>
                <input
                  required
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none tabular-nums"
                />
                <p className="text-[11px] mt-1 text-white/55">
                  {matchedArea
                    ? `${matchedArea.name} · ₹${matchedArea.deliveryCharge}`
                    : 'Standard Bengaluru rate'}
                </p>
              </div>
              <div>
                <label className="block text-xs text-white/60 mb-1.5">Delivery Date</label>
                <input
                  required
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-white/60 mb-1.5">Time Slot</label>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                >
                  <option>7:00 AM – 10:00 AM</option>
                  <option>10:00 AM – 1:00 PM</option>
                  <option>4:00 PM – 7:00 PM</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-white/60 mb-1.5">Delivery Notes (optional)</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Floor number, gate instructions, empty cans to pick up..."
                className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </section>

          <section className="bg-[#171717] border border-white/10 p-6 space-y-4">
            <h2 className="font-semibold text-white text-base">Payment Method</h2>
            <div className="space-y-3">
              {[
                {
                  id: 'cod' as PaymentMethod,
                  title: 'Cash on Delivery (COD)',
                  desc: 'Pay cash or UPI directly to the Sweetpot delivery staff upon arrival.',
                },
                {
                  id: 'razorpay' as PaymentMethod,
                  title: 'Online Payment (Razorpay — UPI, GPay, PhonePe, Cards, Net Banking)',
                  desc: serverConfig.razorpayConfigured
                    ? 'Secured with server-side HMAC-SHA256 verification.'
                    : 'Server keys pending configuration (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET). No simulated payments.',
                },
                {
                  id: 'whatsapp' as PaymentMethod,
                  title: 'Confirm & Order on WhatsApp',
                  desc: `Saves your booking and opens WhatsApp (${storeSettings.whatsappNumber}) with your itemized summary.`,
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-start gap-3 p-4 border cursor-pointer transition-colors ${
                    paymentMethod === opt.id
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                      : 'border-white/15 hover:border-white/30'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === opt.id}
                    onChange={() => setPaymentMethod(opt.id)}
                    className="mt-1 accent-[#D4AF37]"
                  />
                  <div>
                    <p className="text-sm font-medium text-white">{opt.title}</p>
                    <p className="text-xs text-white/60 mt-0.5">{opt.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </section>
        </div>

        <aside className="lg:col-span-5">
          <div className="bg-[#171717] border border-white/10 p-6 sticky top-24 space-y-5">
            <h2 className="font-semibold text-white text-base">Order Summary</h2>
            <ul className="divide-y divide-white/10 text-sm">
              {cart.map((item) => (
                <li key={`${item.productId}-${item.variantLabel}`} className="py-3 flex justify-between gap-4">
                  <div>
                    <p className="text-white">{item.name}</p>
                    <p className="text-xs text-white/50">{item.variantLabel} × {item.quantity}</p>
                  </div>
                  <span className="tabular-nums text-white">₹{item.price * item.quantity}</span>
                </li>
              ))}
            </ul>

            <dl className="space-y-2 text-xs pt-3 border-t border-white/10">
              <div className="flex justify-between text-white/70"><dt>Product Total</dt><dd className="tabular-nums">₹{totals.subtotal}</dd></div>
              {totals.depositTotal > 0 && <div className="flex justify-between text-[#6db6f0]"><dt>Refundable Can Deposit</dt><dd className="tabular-nums">₹{totals.depositTotal}</dd></div>}
              <div className="flex justify-between text-white/70"><dt>Delivery Charge</dt><dd className="tabular-nums">{totals.deliveryCharge === 0 ? 'Free' : `₹${totals.deliveryCharge}`}</dd></div>
              {storeSettings.gstPercent > 0 && <div className="flex justify-between text-white/70"><dt>Taxes (GST {storeSettings.gstPercent}%)</dt><dd className="tabular-nums">₹{totals.taxAmount}</dd></div>}
              {totals.discount > 0 && <div className="flex justify-between text-[#65c07d]"><dt>Discount ({appliedCoupon?.code})</dt><dd className="tabular-nums">−₹{totals.discount}</dd></div>}
              <div className="flex justify-between text-lg font-semibold text-white pt-3 border-t border-white/10">
                <dt>Final Payable Amount</dt>
                <dd className="tabular-nums">₹{totals.total}</dd>
              </div>
            </dl>

            <button
              type="submit"
              disabled={placing}
              className="w-full py-3.5 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] disabled:bg-white/20 cursor-pointer"
            >
              {!user && !isSupabaseConfigured ? 'Sign In & Place Order' : placing ? 'Saving Order...' : 'Place Order'}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
