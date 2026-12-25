import { useState } from 'react';
import { Droplets, Leaf } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, generateDocId, handleFirestoreError } from '../lib/firebase';
import { isSupabaseConfigured, saveSubscriptionToSupabase } from '../lib/supabase';
import { OperationType, SubscriptionFrequency } from '../types';

export function SubscriptionsView() {
  const { user, profile, loginWithGoogle, products, storeSettings, notify, navigate } = useApp();
  const [tab, setTab] = useState<'water' | 'microgreens'>('water');

  // Water subscription state
  const [waterFreq, setWaterFreq] = useState<SubscriptionFrequency>('alternate_day');
  const [canQty, setCanQty] = useState(2);
  const [waterStart, setWaterStart] = useState(() => new Date().toISOString().split('T')[0]);
  const [waterAddress, setWaterAddress] = useState(profile?.addresses?.[0]?.line || '');
  const [waterPin, setWaterPin] = useState(profile?.addresses?.[0]?.pinCode || '560091');
  const [waterPhone, setWaterPhone] = useState(profile?.phone || '');

  // Microgreens subscription state
  const microgreenProducts = products.filter((p) => p.category === 'microgreens');
  const [selectedVarieties, setSelectedVarieties] = useState<string[]>(['Sunflower Microgreens', 'Radish Microgreens']);
  const [mgSize, setMgSize] = useState<'100g Container' | '250g Family Pack'>('100g Container');
  const [mgDay, setMgDay] = useState('Monday');
  const [mgStart, setMgStart] = useState(() => new Date().toISOString().split('T')[0]);
  const [mgAddress, setMgAddress] = useState(profile?.addresses?.[0]?.line || '');
  const [mgPin, setMgPin] = useState(profile?.addresses?.[0]?.pinCode || '560091');
  const [mgPhone, setMgPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);

  const waterDeliveriesPerMonth = waterFreq === 'daily' ? 30 : waterFreq === 'alternate_day' ? 15 : 4;
  const waterPricePerCan = products.find((p) => p.id === 'water-20l-can')?.price ?? 30;
  const estimatedWaterMonthly = waterDeliveriesPerMonth * canQty * waterPricePerCan;

  const avgMgPrice = mgSize === '250g Family Pack' ? 360 : 165;
  const estimatedMgMonthly = selectedVarieties.length * avgMgPrice * 4;

  const toggleVariety = (name: string) => {
    setSelectedVarieties((prev) =>
      prev.includes(name) ? prev.filter((v) => v !== name) : [...prev, name]
    );
  };

  const createSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await loginWithGoogle();
      return;
    }
    const subAddress = (tab === 'water' ? waterAddress : mgAddress).trim();
    const subPhone = (tab === 'water' ? waterPhone : mgPhone).trim();
    if (subAddress.length < 5) {
      notify('Please enter a valid delivery address.', 'error');
      return;
    }
    if (tab === 'microgreens' && selectedVarieties.length === 0) {
      notify('Select at least one microgreens variety.', 'error');
      return;
    }

    setSaving(true);
    const id = generateDocId('sub');
    const payload =
      tab === 'water'
        ? {
            userId: user.uid,
            customerName: profile?.displayName || user.displayName || 'Customer',
            customerPhone: subPhone,
            type: 'water',
            frequency: waterFreq,
            quantity: canQty,
            sizeLabel: '20L Mineral Water Can',
            startDate: waterStart,
            address: subAddress,
            pinCode: waterPin,
            estimatedMonthlyBill: estimatedWaterMonthly,
            extraCansRequested: 0,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }
        : {
            userId: user.uid,
            customerName: profile?.displayName || user.displayName || 'Customer',
            customerPhone: subPhone,
            type: 'microgreens',
            frequency: 'weekly',
            quantity: selectedVarieties.length,
            varieties: selectedVarieties,
            sizeLabel: mgSize,
            deliveryDay: mgDay,
            startDate: mgStart,
            address: subAddress,
            pinCode: mgPin,
            estimatedMonthlyBill: estimatedMgMonthly,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };

    try {
      await setDoc(doc(db, 'subscriptions', id), payload);
      if (isSupabaseConfigured) {
        const sbRes = await saveSubscriptionToSupabase({
          firebaseSubId: id,
          firebaseUserId: user.uid,
          customerName: payload.customerName,
          customerPhone: payload.customerPhone,
          type: payload.type as 'water' | 'microgreens',
          frequency: payload.frequency as SubscriptionFrequency,
          quantity: payload.quantity,
          varieties: tab === 'microgreens' ? selectedVarieties : undefined,
          sizeLabel: payload.sizeLabel,
          deliveryDay: tab === 'microgreens' ? mgDay : undefined,
          startDate: payload.startDate,
          address: payload.address,
          pinCode: payload.pinCode,
          estimatedMonthlyBill: payload.estimatedMonthlyBill,
        });
        if (!sbRes.ok) {
          console.warn('Supabase subscription sync warning:', sbRes.error);
        }
      }
      notify('Subscription activated. Manage pause/resume in your Account dashboard.', 'success');
      navigate('account');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `subscriptions/${id}`);
      notify('Failed to create subscription.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-14">
      <div className="mb-10">
        <p className="text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2">Recurring Delivery</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-white mb-3">
          Monthly Water & Weekly Microgreens
        </h1>
        <p className="text-sm text-white/65 max-w-2xl">
          Set your delivery schedule once. Pause, resume, cancel, or request extra 20L water cans anytime from your customer dashboard.
        </p>
      </div>

      <div className="flex gap-2 mb-8">
        <button
          onClick={() => setTab('water')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium border cursor-pointer transition-colors ${
            tab === 'water'
              ? 'border-[#1478C8] bg-[#1478C8]/20 text-white'
              : 'border-white/15 bg-[#171717] text-white/65 hover:text-white'
          }`}
        >
          <Droplets className="w-4 h-4 text-[#1478C8]" />
          <span>20L Water Subscription</span>
        </button>
        <button
          onClick={() => setTab('microgreens')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium border cursor-pointer transition-colors ${
            tab === 'microgreens'
              ? 'border-[#285C36] bg-[#285C36]/30 text-white'
              : 'border-white/15 bg-[#171717] text-white/65 hover:text-white'
          }`}
        >
          <Leaf className="w-4 h-4 text-[#65c07d]" />
          <span>Weekly Microgreens</span>
        </button>
      </div>

      <form onSubmit={createSubscription} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 bg-[#171717] border border-white/10 p-6 sm:p-8 space-y-5">
          {tab === 'water' ? (
            <>
              <div>
                <label className="block text-xs text-white/60 mb-2">Delivery Frequency</label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { id: 'daily' as SubscriptionFrequency, label: 'Daily' },
                    { id: 'alternate_day' as SubscriptionFrequency, label: 'Alternate Day' },
                    { id: 'weekly' as SubscriptionFrequency, label: 'Weekly' },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => setWaterFreq(opt.id)}
                      className={`py-2.5 px-3 text-xs font-medium border cursor-pointer ${
                        waterFreq === opt.id
                          ? 'border-[#1478C8] bg-[#1478C8]/20 text-white'
                          : 'border-white/15 text-white/70 hover:border-white/35'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">20L Cans Per Delivery</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={canQty}
                    onChange={(e) => setCanQty(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">Start Date</label>
                  <input
                    type="date"
                    value={waterStart}
                    onChange={(e) => setWaterStart(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">Phone Number</label>
                  <input
                    required
                    value={waterPhone}
                    onChange={(e) => setWaterPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">PIN Code</label>
                  <input
                    required
                    maxLength={6}
                    value={waterPin}
                    onChange={(e) => setWaterPin(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-white/60 mb-1.5">Delivery Address</label>
                <textarea
                  required
                  rows={2}
                  value={waterAddress}
                  onChange={(e) => setWaterAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs text-white/60 mb-2">Choose Fresh Varieties</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {microgreenProducts.map((p) => {
                    const checked = selectedVarieties.includes(p.name);
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => toggleVariety(p.name)}
                        className={`p-3 border text-left text-xs flex justify-between items-center cursor-pointer ${
                          checked
                            ? 'border-[#65c07d] bg-[#285C36]/30 text-white'
                            : 'border-white/15 text-white/70 hover:border-white/35'
                        }`}
                      >
                        <span>{p.name}</span>
                        <span className="tabular-nums text-white/55">₹{p.price}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">Pack Size</label>
                  <select
                    value={mgSize}
                    onChange={(e) => setMgSize(e.target.value as '100g Container' | '250g Family Pack')}
                    className="w-full px-3 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                  >
                    <option>100g Container</option>
                    <option>250g Family Pack</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">Delivery Day</label>
                  <select
                    value={mgDay}
                    onChange={(e) => setMgDay(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                  >
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">Start Date</label>
                  <input
                    type="date"
                    value={mgStart}
                    onChange={(e) => setMgStart(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">Phone Number</label>
                  <input
                    required
                    value={mgPhone}
                    onChange={(e) => setMgPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/60 mb-1.5">PIN Code</label>
                  <input
                    required
                    maxLength={6}
                    value={mgPin}
                    onChange={(e) => setMgPin(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-white/60 mb-1.5">Delivery Address</label>
                <textarea
                  required
                  rows={2}
                  value={mgAddress}
                  onChange={(e) => setMgAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
                />
              </div>
            </>
          )}
        </div>

        <aside className="lg:col-span-4 bg-[#171717] border border-white/10 p-6 h-fit space-y-5">
          <h2 className="font-display text-2xl font-semibold text-white">Estimated Monthly Bill</h2>
          <p className="text-3xl font-semibold text-[#D4AF37] tabular-nums">
            ₹{tab === 'water' ? estimatedWaterMonthly : estimatedMgMonthly}
            <span className="text-xs font-normal text-white/50"> / month</span>
          </p>
          {tab === 'water' ? (
            <ul className="text-xs text-white/70 space-y-2 border-t border-white/10 pt-4">
              <li>{waterDeliveriesPerMonth} scheduled deliveries per month</li>
              <li>{canQty} × 20L cans per drop at ₹{waterPricePerCan}/can</li>
              <li>Refundable new-can deposit (if needed): ₹{storeSettings.waterCanDeposit}/can</li>
              <li>Monthly billing statements issued in Account</li>
            </ul>
          ) : (
            <ul className="text-xs text-white/70 space-y-2 border-t border-white/10 pt-4">
              <li>{selectedVarieties.length} varieties × 4 weekly drops</li>
              <li>Pack size: {mgSize}</li>
              <li>Delivered every {mgDay}</li>
              <li>Pause or cancel anytime</li>
            </ul>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] cursor-pointer"
          >
            {!user ? 'Sign In & Start Plan' : saving ? 'Activating...' : 'Activate Subscription'}
          </button>
        </aside>
      </form>
    </div>
  );
}
