import { useEffect, useState } from 'react';
import { ExternalLink, Phone } from 'lucide-react';
import { collection, doc, getDocs, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { useApp } from '../context/AppContext';
import { db, formatTimestamp, handleFirestoreError } from '../lib/firebase';
import { buildGoogleMapsDirectionsUrl } from '../lib/mapsConfig';
import { OperationType, Order } from '../types';

export function DeliveryDashboard() {
  const { user, role, loginWithGoogle, notify } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [cashInputs, setCashInputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const loadAssigned = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const q =
        role === 'admin'
          ? query(collection(db, 'orders'), limit(50))
          : query(collection(db, 'orders'), where('assignedTo', '==', user.uid), limit(50));
      const snap = await getDocs(q);
      setOrders(snap.docs.map((d) => ({ ...(d.data() as Order), id: d.id })));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAssigned();
  }, [user, role]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center">
        <p className="text-xs uppercase tracking-[0.2em] text-[#1478C8] mb-3">Delivery Portal</p>
        <h1 className="font-display text-4xl font-semibold text-white mb-4">Delivery Staff Sign In</h1>
        <p className="text-sm text-white/65 mb-8">Sign in with your authorized delivery account to view assigned orders and routes.</p>
        <button onClick={loginWithGoogle} className="px-7 py-3 bg-[#1478C8] text-white text-sm font-semibold cursor-pointer">
          Sign In with Google
        </button>
      </div>
    );
  }

  if (role !== 'delivery' && role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto px-6 py-24 text-center">
        <h1 className="font-display text-3xl font-semibold text-white mb-3">Access Restricted</h1>
        <p className="text-sm text-white/65">
          Your account ({user.email}) is not registered as delivery staff. Ask the Sweetpot Products admin to add your UID ({user.uid}) in Admin → Delivery Staff.
        </p>
      </div>
    );
  }

  const updateOrderStatus = async (order: Order, nextStatus: 'out_for_delivery' | 'delivered') => {
    const collected = Number(cashInputs[order.id] ?? order.cashCollected ?? (order.paymentMethod === 'cod' && nextStatus === 'delivered' ? order.total : 0));
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        cashCollected: Number.isFinite(collected) ? collected : 0,
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus, cashCollected: collected } : o))
      );
      notify(`Order ${order.orderNumber} updated to ${nextStatus.replace(/_/g, ' ')}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      notify('Could not update delivery status.', 'error');
    }
  };

  const active = orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled');
  const completed = orders.filter((o) => o.status === 'delivered');

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs uppercase tracking-[0.2em] text-[#1478C8] mb-1">Field Operations</p>
        <h1 className="font-display text-4xl font-semibold text-white">Delivery Dashboard</h1>
        <p className="text-xs text-white/55 mt-1">
          {active.length} active · {completed.length} delivered
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-white/60">Loading assigned deliveries...</p>
      ) : active.length === 0 ? (
        <div className="bg-[#171717] border border-white/10 p-8 text-center text-sm text-white/60">
          No pending deliveries assigned right now.
        </div>
      ) : (
        <div className="space-y-4">
          {active.map((order) => (
            <div key={order.id} className="bg-[#171717] border border-white/10 p-5 space-y-4">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <p className="font-mono text-xs text-[#D4AF37]">{order.orderNumber}</p>
                  <h2 className="text-lg font-semibold text-white">{order.customerName}</h2>
                  <p className="text-xs text-white/65 mt-0.5">{order.address}, PIN {order.pinCode}</p>
                  <p className="text-xs text-white/50 mt-1">
                    {order.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-lg font-semibold text-white">₹{order.total}</p>
                  <p className="text-xs uppercase text-white/50">{order.paymentMethod}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <a
                  href={`tel:${order.customerPhone}`}
                  className="inline-flex items-center justify-center gap-2 py-2.5 border border-white/20 text-xs text-white"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{order.customerPhone}</span>
                </a>
                <a
                  href={buildGoogleMapsDirectionsUrl(`${order.address}, ${order.pinCode}, Bengaluru, Karnataka`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 py-2.5 bg-[#1478C8] text-white text-xs font-medium"
                >
                  <span>Directions</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-white/10">
                <input
                  type="number"
                  placeholder={`Cash collected (₹${order.paymentMethod === 'cod' ? order.total : 0})`}
                  value={cashInputs[order.id] ?? ''}
                  onChange={(e) => setCashInputs((prev) => ({ ...prev, [order.id]: e.target.value }))}
                  className="flex-1 px-3 py-2 bg-[#101010] border border-white/15 text-xs text-white tabular-nums"
                />
                {order.status !== 'out_for_delivery' && (
                  <button
                    onClick={() => updateOrderStatus(order, 'out_for_delivery')}
                    className="px-4 py-2 border border-[#D4AF37] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                  >
                    Out for Delivery
                  </button>
                )}
                <button
                  onClick={() => updateOrderStatus(order, 'delivered')}
                  className="px-4 py-2 bg-[#285C36] text-white text-xs font-semibold cursor-pointer"
                >
                  Mark Delivered
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {completed.length > 0 && (
        <section className="pt-6 border-t border-white/10">
          <h2 className="font-display text-2xl font-semibold text-white mb-4">Delivery History</h2>
          <div className="space-y-2">
            {completed.map((order) => (
              <div key={order.id} className="bg-[#171717] border border-white/10 px-4 py-3 flex justify-between items-center text-xs">
                <div>
                  <span className="font-mono text-[#D4AF37] mr-2">{order.orderNumber}</span>
                  <span className="text-white">{order.customerName}</span>
                  <span className="text-white/45 ml-2">{formatTimestamp(order.updatedAt)}</span>
                </div>
                <span className="tabular-nums text-[#65c07d]">Cash: ₹{order.cashCollected || 0}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
