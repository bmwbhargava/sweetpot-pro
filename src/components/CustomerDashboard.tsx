import { useEffect, useState } from 'react';
import { LogOut, Plus, Trash2 } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, formatTimestamp, handleFirestoreError } from '../lib/firebase';
import {
  MonthlyBill,
  OperationType,
  Order,
  SavedAddress,
  Subscription,
} from '../types';
import { InvoiceModal } from './InvoiceModal';

export function CustomerDashboard() {
  const {
    user,
    role,
    profile,
    loginWithGoogle,
    logout,
    refreshProfile,
    addToCart,
    products,
    storeSettings,
    navigate,
    notify,
  } = useApp();

  const [tab, setTab] = useState<'orders' | 'subscriptions' | 'bills' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [bills, setBills] = useState<MonthlyBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [newAddrLabel, setNewAddrLabel] = useState('Home');
  const [newAddrLine, setNewAddrLine] = useState('');
  const [newAddrPin, setNewAddrPin] = useState('560091');

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setPhone(profile?.phone || '');
  }, [profile, user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      getDocs(query(collection(db, 'orders'), where('userId', '==', user.uid), limit(50))),
      getDocs(query(collection(db, 'subscriptions'), where('userId', '==', user.uid), limit(25))),
      getDocs(query(collection(db, 'monthlyBills'), where('userId', '==', user.uid), limit(25))),
    ])
      .then(([oSnap, sSnap, bSnap]) => {
        setOrders(oSnap.docs.map((d) => ({ ...(d.data() as Order), id: d.id })));
        setSubs(sSnap.docs.map((d) => ({ ...(d.data() as Subscription), id: d.id })));
        setBills(bSnap.docs.map((d) => ({ ...(d.data() as MonthlyBill), id: d.id })));
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-6 py-24 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mb-3">Customer Portal</p>
        <h1 className="font-display text-4xl font-semibold text-white mb-4">Sign In to Your Account</h1>
        <p className="text-sm text-white/65 mb-8">
          Track orders, download invoices, manage monthly water & microgreens subscriptions, and view outstanding bills.
        </p>
        <button
          onClick={loginWithGoogle}
          className="px-7 py-3 bg-[#D4AF37] text-[#101010] text-sm font-semibold hover:bg-[#e2c155] cursor-pointer"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: displayName.trim().slice(0, 120),
        phone: phone.trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
      notify('Profile updated.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      notify('Could not update profile.', 'error');
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAddrLine.trim().length < 5) return;
    const next: SavedAddress[] = [
      ...(profile?.addresses || []).slice(0, 9),
      {
        id: `addr-${Date.now()}`,
        label: newAddrLabel.trim() || 'Home',
        line: newAddrLine.trim(),
        pinCode: newAddrPin.trim(),
      },
    ];
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        addresses: next,
        updatedAt: serverTimestamp(),
      });
      setNewAddrLine('');
      await refreshProfile();
      notify('Address saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const removeAddress = async (id: string) => {
    const next = (profile?.addresses || []).filter((a) => a.id !== id);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        addresses: next,
        updatedAt: serverTimestamp(),
      });
      await refreshProfile();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const reorder = (order: Order) => {
    order.items.forEach((item) => {
      const match = products.find((p) => p.id === item.productId);
      if (match) {
        addToCart(match, item.variantLabel, item.price, item.quantity);
      }
    });
    navigate('checkout');
  };

  const cancelPendingOrder = async (order: Order) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: 'cancelled' } : o)));
      notify(`Order ${order.orderNumber} cancelled.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const updateSubStatus = async (sub: Subscription, status: 'active' | 'paused' | 'cancelled') => {
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setSubs((prev) => prev.map((s) => (s.id === sub.id ? { ...s, status } : s)));
      notify(`Subscription marked ${status}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
    }
  };

  const requestExtraCan = async (sub: Subscription) => {
    const nextCount = (sub.extraCansRequested || 0) + 1;
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        extraCansRequested: nextCount,
        updatedAt: serverTimestamp(),
      });
      setSubs((prev) =>
        prev.map((s) => (s.id === sub.id ? { ...s, extraCansRequested: nextCount } : s))
      );
      notify('Additional 20L can requested.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
    }
  };

  const totalOutstanding = bills.reduce((sum, b) => sum + (b.outstanding || 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/10 mb-8">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] mb-1">My Account</p>
          <h1 className="font-display text-4xl font-semibold text-white">
            {profile?.displayName || user.displayName || 'Customer'}
          </h1>
          <p className="text-xs text-white/55 mt-1">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {role === 'admin' && (
            <button onClick={() => navigate('admin')} className="px-4 py-2 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer">
              Open Admin Dashboard
            </button>
          )}
          {role === 'delivery' && (
            <button onClick={() => navigate('delivery')} className="px-4 py-2 bg-[#1478C8] text-white text-xs font-semibold cursor-pointer">
              Open Delivery Dashboard
            </button>
          )}
          <button
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-white/20 text-xs text-white/80 hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          ['Orders Placed', orders.length],
          ['Active Subscriptions', subs.filter((s) => s.status === 'active').length],
          ['Saved Addresses', (profile?.addresses || []).length],
          ['Outstanding Balance', `₹${totalOutstanding}`],
        ].map(([label, val]) => (
          <div key={label as string} className="bg-[#171717] border border-white/10 p-5">
            <p className="text-xs text-white/55 mb-1">{label}</p>
            <p className="text-2xl font-semibold text-white tabular-nums">{val}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-6 border-b border-white/10 pb-4">
        {[
          { id: 'orders', label: 'Orders & Invoices' },
          { id: 'subscriptions', label: 'Subscriptions' },
          { id: 'bills', label: 'Monthly Bills' },
          { id: 'profile', label: 'Profile & Addresses' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2 text-xs font-medium border cursor-pointer ${
              tab === item.id
                ? 'bg-[#D4AF37] text-[#101010] border-[#D4AF37]'
                : 'border-white/15 text-white/75 hover:border-white/35'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-white/60">Loading account records...</p>
      ) : tab === 'orders' ? (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-[#171717] border border-white/10 p-10 text-center text-sm text-white/65">
              No orders yet. <button onClick={() => navigate('shop')} className="text-[#D4AF37] underline cursor-pointer">Browse products</button>
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="bg-[#171717] border border-white/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-white/55">
                    <span className="font-mono text-[#D4AF37]">{order.orderNumber}</span>
                    <span>·</span>
                    <span>{formatTimestamp(order.createdAt)}</span>
                    <span>·</span>
                    <span className="capitalize text-white/85">{order.status.replace(/_/g, ' ')}</span>
                    <span>·</span>
                    <span className="uppercase">{order.paymentMethod} ({order.paymentStatus.replace(/_/g, ' ')})</span>
                  </div>
                  <p className="text-white/80 text-xs">
                    {order.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                  </p>
                  <p className="text-xs text-white/50">{order.address}, PIN {order.pinCode}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-lg font-semibold text-white tabular-nums">₹{order.total}</span>
                  <button
                    onClick={() => setInvoiceOrder(order)}
                    className="px-3 py-1.5 border border-white/20 text-xs text-white hover:border-[#D4AF37] cursor-pointer"
                  >
                    Invoice
                  </button>
                  <button
                    onClick={() => reorder(order)}
                    className="px-3 py-1.5 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer"
                  >
                    Reorder
                  </button>
                  {order.status === 'pending' && (
                    <button
                      onClick={() => cancelPendingOrder(order)}
                      className="px-3 py-1.5 border border-red-500/40 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'subscriptions' ? (
        <div className="space-y-4">
          {subs.length === 0 ? (
            <div className="bg-[#171717] border border-white/10 p-10 text-center text-sm text-white/65">
              No active subscriptions.{' '}
              <button onClick={() => navigate('subscriptions')} className="text-[#D4AF37] underline cursor-pointer">
                Start a monthly water or weekly microgreens plan
              </button>
            </div>
          ) : (
            subs.map((sub) => (
              <div key={sub.id} className="bg-[#171717] border border-white/10 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-[#D4AF37]">
                    {sub.type === 'water' ? '20L Water Delivery Plan' : 'Weekly Fresh Microgreens'} · {sub.status.toUpperCase()}
                  </p>
                  <p className="text-sm font-medium text-white">
                    {sub.frequency.replace('_', ' ')} · Qty {sub.quantity} · Starts {sub.startDate}
                  </p>
                  {sub.varieties && sub.varieties.length > 0 && (
                    <p className="text-xs text-white/65">Varieties: {sub.varieties.join(', ')}</p>
                  )}
                  <p className="text-xs text-white/50">{sub.address}</p>
                  {sub.type === 'water' && (sub.extraCansRequested || 0) > 0 && (
                    <p className="text-xs text-[#6db6f0]">Extra cans requested: {sub.extraCansRequested}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-semibold text-white tabular-nums mr-2">
                    Est. ₹{sub.estimatedMonthlyBill}/mo
                  </span>
                  {sub.status !== 'cancelled' && (
                    <>
                      {sub.type === 'water' && (
                        <button
                          onClick={() => requestExtraCan(sub)}
                          className="px-3 py-1.5 border border-[#1478C8] text-xs text-[#6db6f0] cursor-pointer"
                        >
                          +1 Extra Can
                        </button>
                      )}
                      {sub.status === 'active' ? (
                        <button
                          onClick={() => updateSubStatus(sub, 'paused')}
                          className="px-3 py-1.5 border border-white/20 text-xs text-white cursor-pointer"
                        >
                          Pause
                        </button>
                      ) : (
                        <button
                          onClick={() => updateSubStatus(sub, 'active')}
                          className="px-3 py-1.5 bg-[#285C36] text-xs text-white cursor-pointer"
                        >
                          Resume
                        </button>
                      )}
                      <button
                        onClick={() => updateSubStatus(sub, 'cancelled')}
                        className="px-3 py-1.5 border border-red-500/40 text-xs text-red-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'bills' ? (
        <div className="bg-[#171717] border border-white/10 overflow-x-auto">
          {bills.length === 0 ? (
            <p className="p-10 text-center text-sm text-white/60">No monthly water billing statements issued yet.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="border-b border-white/10 text-xs text-white/55">
                <tr>
                  <th className="p-4">Month</th>
                  <th className="p-4 text-right">Cans Delivered</th>
                  <th className="p-4 text-right">Bill Amount</th>
                  <th className="p-4 text-right">Paid</th>
                  <th className="p-4 text-right">Outstanding</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {bills.map((bill) => (
                  <tr key={bill.id}>
                    <td className="p-4 font-medium text-white">{bill.monthLabel}</td>
                    <td className="p-4 text-right tabular-nums">{bill.cansDelivered}</td>
                    <td className="p-4 text-right tabular-nums">₹{bill.amount}</td>
                    <td className="p-4 text-right tabular-nums text-[#65c07d]">₹{bill.paidAmount}</td>
                    <td className="p-4 text-right tabular-nums text-[#D4AF37]">₹{bill.outstanding}</td>
                    <td className="p-4 uppercase text-xs">{bill.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form onSubmit={saveProfile} className="bg-[#171717] border border-white/10 p-6 space-y-4">
            <h2 className="font-semibold text-white">Personal Information</h2>
            <div>
              <label className="block text-xs text-white/60 mb-1.5">Display Name</label>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1.5">Mobile Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#101010] border border-white/15 text-sm text-white"
              />
            </div>
            <button type="submit" className="px-6 py-2.5 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer">
              Save Profile
            </button>
          </form>

          <div className="bg-[#171717] border border-white/10 p-6 space-y-5">
            <h2 className="font-semibold text-white">Saved Delivery Addresses</h2>
            <div className="space-y-2.5">
              {(profile?.addresses || []).map((addr) => (
                <div key={addr.id} className="flex items-start justify-between gap-3 p-3 bg-[#101010] border border-white/10 text-xs">
                  <div>
                    <p className="font-semibold text-white">{addr.label} · {addr.pinCode}</p>
                    <p className="text-white/70 mt-0.5">{addr.line}</p>
                  </div>
                  <button
                    onClick={() => removeAddress(addr.id)}
                    className="text-white/40 hover:text-red-400 cursor-pointer"
                    aria-label="Remove address"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={addAddress} className="space-y-3 border-t border-white/10 pt-4">
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={newAddrLabel}
                  onChange={(e) => setNewAddrLabel(e.target.value)}
                  placeholder="Label (Home/Office)"
                  className="px-3 py-2 bg-[#101010] border border-white/15 text-xs text-white"
                />
                <input
                  maxLength={6}
                  value={newAddrPin}
                  onChange={(e) => setNewAddrPin(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="PIN Code"
                  className="px-3 py-2 bg-[#101010] border border-white/15 text-xs text-white tabular-nums"
                />
              </div>
              <input
                required
                value={newAddrLine}
                onChange={(e) => setNewAddrLine(e.target.value)}
                placeholder="Complete delivery address"
                className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-xs text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-white/20 text-xs text-white hover:border-[#D4AF37] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Address</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} settings={storeSettings} onClose={() => setInvoiceOrder(null)} />
      )}
    </div>
  );
}
