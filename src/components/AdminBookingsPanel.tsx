import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Edit3,
  Eye,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, formatTimestamp, handleFirestoreError } from '../lib/firebase';
import {
  DeliveryStaff,
  OperationType,
  Order,
  OrderStatus,
  PaymentStatus,
  StoreSettings,
} from '../types';
import { InvoiceModal } from './InvoiceModal';

interface SupabaseOrderRow {
  id: string;
  order_number: string;
  firebase_order_id?: string | null;
  firebase_user_id?: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  address: string;
  pin_code: string;
  area_name?: string | null;
  delivery_date?: string | null;
  time_slot?: string | null;
  items: Order['items'];
  subtotal: number;
  delivery_charge?: number;
  deposit_total?: number;
  tax_amount?: number;
  discount?: number;
  coupon_code?: string | null;
  total: number;
  payment_method: Order['paymentMethod'];
  payment_status: PaymentStatus;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  status: OrderStatus;
  notes?: string | null;
  created_at: string;
}

export interface UnifiedBooking {
  key: string;
  source: 'firestore' | 'supabase' | 'synced';
  firestoreId?: string;
  supabaseId?: string;
  order: Order;
}

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'packed',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'pending',
  'cod',
  'verification_pending',
  'paid',
  'refunded',
  'failed',
];

function mapSupabaseRow(row: SupabaseOrderRow): Order {
  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.firebase_user_id || 'guest',
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email || '',
    address: row.address,
    pinCode: row.pin_code,
    areaName: row.area_name || 'Bengaluru',
    deliveryDate: row.delivery_date || '',
    timeSlot: row.time_slot || '',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal) || 0,
    deliveryCharge: Number(row.delivery_charge) || 0,
    depositTotal: Number(row.deposit_total) || 0,
    taxAmount: Number(row.tax_amount) || 0,
    discount: Number(row.discount) || 0,
    couponCode: row.coupon_code || '',
    total: Number(row.total) || 0,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    razorpayOrderId: row.razorpay_order_id || undefined,
    razorpayPaymentId: row.razorpay_payment_id || undefined,
    status: row.status,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.created_at,
  };
}

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

function statusTextColor(status: OrderStatus): string {
  switch (status) {
    case 'delivered':
      return 'text-[#65c07d]';
    case 'cancelled':
      return 'text-red-400';
    case 'out_for_delivery':
      return 'text-[#6db6f0]';
    case 'confirmed':
    case 'packed':
      return 'text-[#D4AF37]';
    default:
      return 'text-white/80';
  }
}

export function AdminBookingsPanel({
  user,
  firestoreOrders,
  staff,
  storeSettings,
  onFirestoreChanged,
  notify,
}: {
  user: User;
  firestoreOrders: Order[];
  staff: DeliveryStaff[];
  storeSettings: StoreSettings;
  onFirestoreChanged: () => Promise<void>;
  notify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const [supabaseOrders, setSupabaseOrders] = useState<SupabaseOrderRow[]>([]);
  const [supabaseReady, setSupabaseReady] = useState<boolean | null>(null);
  const [supabaseMessage, setSupabaseMessage] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'firestore' | 'supabase'>('all');

  const [editing, setEditing] = useState<UnifiedBooking | null>(null);
  const [viewing, setViewing] = useState<UnifiedBooking | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [confirmCancelKey, setConfirmCancelKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit form fields
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    address: '',
    pinCode: '',
    areaName: '',
    deliveryDate: '',
    timeSlot: '',
    deliveryCharge: 0,
    discount: 0,
    total: 0,
    status: 'pending' as OrderStatus,
    paymentStatus: 'pending' as PaymentStatus,
    assignedTo: '',
    notes: '',
  });

  const loadSupabaseOrders = useCallback(async () => {
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/supabase/orders', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = await res.json();
      if (res.status === 503 && data.configured === false) {
        setSupabaseReady(false);
        setSupabaseMessage(data.error || 'SUPABASE_SERVICE_ROLE_KEY not configured on server.');
        setSupabaseOrders([]);
        return;
      }
      if (!res.ok) {
        setSupabaseReady(false);
        setSupabaseMessage(data.error || 'Could not retrieve Supabase bookings.');
        return;
      }
      setSupabaseReady(true);
      setSupabaseMessage('');
      setSupabaseOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setSupabaseReady(false);
      setSupabaseMessage('Could not reach backend Supabase admin endpoint.');
    }
  }, [user]);

  useEffect(() => {
    void loadSupabaseOrders();
  }, [loadSupabaseOrders]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    await Promise.all([onFirestoreChanged(), loadSupabaseOrders()]);
    setRefreshing(false);
    notify('Bookings refreshed.', 'info');
  };

  // Merge Firestore and Supabase bookings, deduplicating by orderNumber when synced
  const unifiedBookings = useMemo<UnifiedBooking[]>(() => {
    const byOrderNumber: Record<string, UnifiedBooking> = {};
    const list: UnifiedBooking[] = [];

    for (const o of firestoreOrders) {
      const item: UnifiedBooking = {
        key: `fs:${o.id}`,
        source: 'firestore',
        firestoreId: o.id,
        order: o,
      };
      if (o.orderNumber) byOrderNumber[o.orderNumber] = item;
      list.push(item);
    }

    for (const row of supabaseOrders) {
      const existing = byOrderNumber[row.order_number];
      if (existing) {
        existing.source = 'synced';
        existing.supabaseId = row.id;
      } else {
        list.push({
          key: `sb:${row.id}`,
          source: 'supabase',
          supabaseId: row.id,
          order: mapSupabaseRow(row),
        });
      }
    }

    return list.sort((a, b) => {
      const ta =
        typeof a.order.createdAt === 'string'
          ? Date.parse(a.order.createdAt) || 0
          : (a.order.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
      const tb =
        typeof b.order.createdAt === 'string'
          ? Date.parse(b.order.createdAt) || 0
          : (b.order.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
      return tb - ta;
    });
  }, [firestoreOrders, supabaseOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedBookings.filter((b) => {
      if (statusFilter !== 'all' && b.order.status !== statusFilter) return false;
      if (sourceFilter === 'firestore' && b.source === 'supabase') return false;
      if (sourceFilter === 'supabase' && b.source === 'firestore') return false;
      if (!q) return true;
      return (
        b.order.orderNumber.toLowerCase().includes(q) ||
        b.order.customerName.toLowerCase().includes(q) ||
        b.order.customerPhone.toLowerCase().includes(q) ||
        b.order.pinCode.toLowerCase().includes(q) ||
        b.order.address.toLowerCase().includes(q) ||
        b.order.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [unifiedBookings, search, statusFilter, sourceFilter]);

  const kpis = useMemo(() => {
    const total = unifiedBookings.length;
    const pending = unifiedBookings.filter((b) => b.order.status === 'pending').length;
    const active = unifiedBookings.filter((b) =>
      ['confirmed', 'packed', 'out_for_delivery'].includes(b.order.status)
    ).length;
    const delivered = unifiedBookings.filter((b) => b.order.status === 'delivered').length;
    const cancelled = unifiedBookings.filter((b) => b.order.status === 'cancelled').length;
    const revenue = unifiedBookings
      .filter((b) => b.order.status !== 'cancelled')
      .reduce((sum, b) => sum + (b.order.total || 0), 0);
    return { total, pending, active, delivered, cancelled, revenue };
  }, [unifiedBookings]);

  const openEditor = (booking: UnifiedBooking) => {
    setEditing(booking);
    setForm({
      customerName: booking.order.customerName || '',
      customerPhone: booking.order.customerPhone || '',
      customerEmail: booking.order.customerEmail || '',
      address: booking.order.address || '',
      pinCode: booking.order.pinCode || '',
      areaName: booking.order.areaName || '',
      deliveryDate: booking.order.deliveryDate || '',
      timeSlot: booking.order.timeSlot || '',
      deliveryCharge: booking.order.deliveryCharge || 0,
      discount: booking.order.discount || 0,
      total: booking.order.total || 0,
      status: booking.order.status,
      paymentStatus: booking.order.paymentStatus,
      assignedTo: booking.order.assignedTo || '',
      notes: booking.order.notes || '',
    });
  };

  const persistBookingPatch = async (
    booking: UnifiedBooking,
    firestorePatch: Record<string, unknown>,
    supabasePatch: Record<string, unknown>
  ) => {
    const errors: string[] = [];

    if (booking.firestoreId) {
      try {
        await updateDoc(doc(db, 'orders', booking.firestoreId), {
          ...firestorePatch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        errors.push('Firestore update failed');
        handleFirestoreError(err, OperationType.UPDATE, `orders/${booking.firestoreId}`);
      }
    }

    if (booking.supabaseId) {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch(`/api/admin/supabase/orders/${encodeURIComponent(booking.supabaseId)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(supabasePatch),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          errors.push(data.error || 'Supabase update failed');
        }
      } catch {
        errors.push('Supabase request failed');
      }
    }

    if (errors.length > 0) {
      notify(errors.join(' · '), 'error');
      return false;
    }
    await Promise.all([onFirestoreChanged(), loadSupabaseOrders()]);
    return true;
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!/^[0-9]{6}$/.test(form.pinCode.trim())) {
      notify('Enter a valid 6-digit PIN code.', 'error');
      return;
    }
    setSaving(true);
    const assignedStaff = staff.find((s) => s.uid === form.assignedTo);
    const fsPatch: Record<string, unknown> = {
      customerName: form.customerName.trim().slice(0, 120),
      customerPhone: form.customerPhone.trim().slice(0, 20),
      customerEmail: form.customerEmail.trim().slice(0, 160),
      address: form.address.trim().slice(0, 500),
      pinCode: form.pinCode.trim(),
      areaName: form.areaName.trim().slice(0, 100),
      deliveryDate: form.deliveryDate.trim(),
      timeSlot: form.timeSlot.trim(),
      deliveryCharge: Math.max(0, Number(form.deliveryCharge) || 0),
      discount: Math.max(0, Number(form.discount) || 0),
      total: Math.max(0, Number(form.total) || 0),
      status: form.status,
      paymentStatus: form.paymentStatus,
      assignedTo: form.assignedTo,
      assignedName: assignedStaff?.name || '',
      notes: form.notes.trim().slice(0, 400),
    };
    const sbPatch: Record<string, unknown> = {
      customer_name: form.customerName.trim().slice(0, 120),
      customer_phone: form.customerPhone.trim().slice(0, 20),
      customer_email: form.customerEmail.trim().slice(0, 160) || null,
      address: form.address.trim().slice(0, 500),
      pin_code: form.pinCode.trim(),
      area_name: form.areaName.trim().slice(0, 100),
      delivery_date: form.deliveryDate.trim() || null,
      time_slot: form.timeSlot.trim() || null,
      delivery_charge: Math.max(0, Number(form.deliveryCharge) || 0),
      discount: Math.max(0, Number(form.discount) || 0),
      total: Math.max(0, Number(form.total) || 0),
      status: form.status,
      payment_status: form.paymentStatus,
      notes: form.notes.trim().slice(0, 400) || null,
    };
    const ok = await persistBookingPatch(editing, fsPatch, sbPatch);
    setSaving(false);
    if (ok) {
      setEditing(null);
      notify(`Booking ${editing.order.orderNumber} updated.`, 'success');
    }
  };

  const quickStatusChange = async (booking: UnifiedBooking, status: OrderStatus) => {
    const ok = await persistBookingPatch(booking, { status }, { status });
    if (ok) {
      setConfirmCancelKey(null);
      notify(
        status === 'cancelled'
          ? `Booking ${booking.order.orderNumber} cancelled.`
          : `Booking ${booking.order.orderNumber} marked ${formatStatusLabel(status)}.`,
        status === 'cancelled' ? 'info' : 'success'
      );
    }
  };

  const quickPaymentChange = async (booking: UnifiedBooking, paymentStatus: PaymentStatus) => {
    const ok = await persistBookingPatch(booking, { paymentStatus }, { payment_status: paymentStatus });
    if (ok) notify(`Payment updated to ${formatStatusLabel(paymentStatus)}.`, 'success');
  };

  const handleDeleteBooking = async (booking: UnifiedBooking) => {
    try {
      if (booking.firestoreId) {
        await deleteDoc(doc(db, 'orders', booking.firestoreId));
      }
      if (booking.supabaseId) {
        const idToken = await user.getIdToken();
        const res = await fetch(`/api/admin/supabase/orders/${encodeURIComponent(booking.supabaseId)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          notify(data.error || 'Failed to delete from Supabase.', 'error');
          return;
        }
      }
      setConfirmDeleteKey(null);
      await Promise.all([onFirestoreChanged(), loadSupabaseOrders()]);
      notify(`Booking ${booking.order.orderNumber} deleted.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${booking.firestoreId || booking.supabaseId}`);
      notify('Could not delete booking.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ['Total Bookings', kpis.total],
          ['Pending', kpis.pending],
          ['In Progress', kpis.active],
          ['Delivered', kpis.delivered],
          ['Cancelled', kpis.cancelled],
          ['Net Revenue', `₹${kpis.revenue}`],
        ].map(([label, val]) => (
          <div key={label as string} className="bg-[#171717] border border-white/10 p-4">
            <p className="text-[11px] text-white/55 mb-1">{label}</p>
            <p className="text-xl font-semibold text-white tabular-nums">{val}</p>
          </div>
        ))}
      </div>

      {/* Honest Supabase Admin Key Notice (if not configured yet) */}
      {supabaseReady === false && (
        <div className="bg-[#171717] border border-[#D4AF37]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-white/80 leading-relaxed">
            <span className="font-semibold text-[#D4AF37]">Supabase live admin sync:</span>{' '}
            {supabaseMessage} Firestore bookings are already fully manageable below.
          </div>
          <button
            type="button"
            onClick={() => void loadSupabaseOrders()}
            className="px-3 py-1.5 border border-white/20 text-white hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, phone, PIN, item..."
            className="w-full pl-9 pr-3 py-2 bg-[#171717] border border-white/15 text-xs text-white placeholder:text-white/35 focus:border-[#D4AF37] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            className="px-3 py-2 bg-[#171717] border border-white/15 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatStatusLabel(s)}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as 'all' | 'firestore' | 'supabase')}
            className="px-3 py-2 bg-[#171717] border border-white/15 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">All Sources</option>
            <option value="firestore">Firestore</option>
            <option value="supabase">Supabase</option>
          </select>

          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-white/20 text-xs text-white hover:border-[#D4AF37] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Bookings Table */}
      <div className="bg-[#171717] border border-white/10 overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-white/55">
            No bookings match the current filters.
          </div>
        ) : (
          <table className="w-full text-xs text-left min-w-[920px]">
            <thead className="border-b border-white/10 text-white/55">
              <tr>
                <th className="p-3.5">Booking</th>
                <th className="p-3.5">Customer & Delivery</th>
                <th className="p-3.5">Items</th>
                <th className="p-3.5 text-right">Total</th>
                <th className="p-3.5">Payment</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Source</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.map((booking) => {
                const o = booking.order;
                const isCancelling = confirmCancelKey === booking.key;
                const isDeleting = confirmDeleteKey === booking.key;
                return (
                  <tr key={booking.key} className="hover:bg-white/[0.02]">
                    <td className="p-3.5 align-top">
                      <p className="font-mono text-[#D4AF37] font-medium">{o.orderNumber}</p>
                      <p className="text-white/45 mt-0.5">{formatTimestamp(o.createdAt)}</p>
                      {o.deliveryDate && (
                        <p className="text-white/55 mt-0.5">Due: {o.deliveryDate}</p>
                      )}
                    </td>
                    <td className="p-3.5 align-top">
                      <p className="text-white font-medium">{o.customerName}</p>
                      <p className="text-white/60 tabular-nums">{o.customerPhone}</p>
                      <p className="text-white/45 max-w-[210px] truncate" title={o.address}>
                        {o.address} · {o.pinCode}
                      </p>
                    </td>
                    <td className="p-3.5 align-top max-w-[200px]">
                      <p className="text-white/75 line-clamp-2">
                        {o.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                      </p>
                      {o.assignedName && (
                        <p className="text-[11px] text-[#6db6f0] mt-0.5">Driver: {o.assignedName}</p>
                      )}
                    </td>
                    <td className="p-3.5 align-top text-right tabular-nums">
                      <p className="font-semibold text-white">₹{o.total}</p>
                      <p className="text-[11px] text-white/45 uppercase">{o.paymentMethod}</p>
                    </td>
                    <td className="p-3.5 align-top">
                      <select
                        value={o.paymentStatus}
                        onChange={(e) => void quickPaymentChange(booking, e.target.value as PaymentStatus)}
                        className="bg-[#101010] border border-white/15 px-2 py-1 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
                      >
                        {PAYMENT_STATUSES.map((ps) => (
                          <option key={ps} value={ps}>
                            {formatStatusLabel(ps)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3.5 align-top">
                      <select
                        value={o.status}
                        onChange={(e) => void quickStatusChange(booking, e.target.value as OrderStatus)}
                        className={`bg-[#101010] border border-white/15 px-2 py-1 text-xs focus:border-[#D4AF37] focus:outline-none ${statusTextColor(o.status)}`}
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st} className="text-white">
                            {formatStatusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3.5 align-top text-white/60 capitalize">
                      {booking.source === 'synced' ? 'Synced (FB+SB)' : booking.source}
                    </td>
                    <td className="p-3.5 align-top">
                      <div className="flex items-center justify-end gap-2">
                        {isCancelling ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void quickStatusChange(booking, 'cancelled')}
                              className="px-2 py-1 bg-red-600 text-white text-[11px] cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelKey(null)}
                              className="px-2 py-1 border border-white/20 text-white/75 text-[11px] cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : isDeleting ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteBooking(booking)}
                              className="px-2 py-1 bg-red-700 text-white text-[11px] cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-2 py-1 border border-white/20 text-white/75 text-[11px] cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setViewing(booking)}
                              className="p-1.5 text-white/65 hover:text-white cursor-pointer"
                              title="View details"
                              aria-label="View booking details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditor(booking)}
                              className="p-1.5 text-[#D4AF37] hover:text-[#e2c155] cursor-pointer"
                              title="Edit booking"
                              aria-label="Edit booking"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {o.status !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelKey(booking.key)}
                                className="p-1.5 text-amber-400 hover:text-amber-300 cursor-pointer"
                                title="Cancel booking"
                                aria-label="Cancel booking"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(booking.key)}
                              className="p-1.5 text-red-400 hover:text-red-300 cursor-pointer"
                              title="Delete booking"
                              aria-label="Delete booking"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* View Booking Details Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-[#141414] border border-white/15 max-w-2xl w-full p-6 sm:p-8 space-y-5 relative">
            <button
              onClick={() => setViewing(null)}
              className="absolute top-4 right-4 p-2 text-white/60 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs font-mono text-[#D4AF37]">
                {viewing.order.orderNumber} · {viewing.source === 'synced' ? 'Firestore + Supabase' : viewing.source}
              </p>
              <h2 className="font-display text-3xl font-semibold text-white mt-1">
                {viewing.order.customerName}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-y border-white/10 py-4">
              <div>
                <p className="text-white/50">Phone</p>
                <p className="text-white tabular-nums">{viewing.order.customerPhone}</p>
              </div>
              <div>
                <p className="text-white/50">Email</p>
                <p className="text-white">{viewing.order.customerEmail || '—'}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-white/50">Delivery Address</p>
                <p className="text-white">{viewing.order.address}, {viewing.order.areaName} — PIN {viewing.order.pinCode}</p>
              </div>
              <div>
                <p className="text-white/50">Delivery Slot</p>
                <p className="text-white">{viewing.order.deliveryDate || '—'} {viewing.order.timeSlot ? `· ${viewing.order.timeSlot}` : ''}</p>
              </div>
              <div>
                <p className="text-white/50">Status / Payment</p>
                <p className="text-white capitalize">
                  {formatStatusLabel(viewing.order.status)} · {viewing.order.paymentMethod.toUpperCase()} ({formatStatusLabel(viewing.order.paymentStatus)})
                </p>
              </div>
              {viewing.order.notes && (
                <div className="sm:col-span-2">
                  <p className="text-white/50">Customer Notes</p>
                  <p className="text-white/85">{viewing.order.notes}</p>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold text-white/70 mb-2">Ordered Items</h3>
              <ul className="divide-y divide-white/10 text-xs">
                {viewing.order.items.map((item, idx) => (
                  <li key={`${item.productId}-${idx}`} className="py-2 flex justify-between">
                    <span>{item.name} ({item.variantLabel}) × {item.quantity}</span>
                    <span className="tabular-nums text-white">₹{item.price * item.quantity}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between text-sm font-semibold text-white pt-3 mt-2 border-t border-white/15 tabular-nums">
                <span>Total Payable</span>
                <span>₹{viewing.order.total}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setInvoiceOrder(viewing.order);
                  setViewing(null);
                }}
                className="px-4 py-2 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer"
              >
                Print Invoice
              </button>
              <button
                type="button"
                onClick={() => {
                  openEditor(viewing);
                  setViewing(null);
                }}
                className="px-4 py-2 border border-white/20 text-xs text-white cursor-pointer"
              >
                Edit Booking
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Booking Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto no-print">
          <form
            onSubmit={saveEdit}
            className="bg-[#141414] border border-[#D4AF37]/50 max-w-2xl w-full p-6 sm:p-8 space-y-4 relative max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="absolute top-4 right-4 p-2 text-white/60 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs font-mono text-[#D4AF37]">Edit Booking · {editing.order.orderNumber}</p>
              <h2 className="font-display text-3xl font-semibold text-white mt-0.5">Update Order Details</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-white/55 mb-1">Customer Name</label>
                <input
                  required
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-white/55 mb-1">Phone</label>
                <input
                  required
                  value={form.customerPhone}
                  onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-white/55 mb-1">Address</label>
                <textarea
                  required
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-white/55 mb-1">PIN Code</label>
                <input
                  required
                  maxLength={6}
                  value={form.pinCode}
                  onChange={(e) => setForm({ ...form, pinCode: e.target.value.replace(/[^0-9]/g, '') })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-white/55 mb-1">Area Name</label>
                <input
                  value={form.areaName}
                  onChange={(e) => setForm({ ...form, areaName: e.target.value })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-white/55 mb-1">Delivery Date</label>
                <input
                  type="date"
                  value={form.deliveryDate}
                  onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-white/55 mb-1">Time Slot</label>
                <input
                  value={form.timeSlot}
                  onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                />
              </div>
              <div>
                <label className="block text-white/55 mb-1">Order Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as OrderStatus })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>{formatStatusLabel(s)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-white/55 mb-1">Payment Status</label>
                <select
                  value={form.paymentStatus}
                  onChange={(e) => setForm({ ...form, paymentStatus: e.target.value as PaymentStatus })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                >
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>{formatStatusLabel(ps)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-white/55 mb-1">Delivery Charge (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={form.deliveryCharge}
                  onChange={(e) => setForm({ ...form, deliveryCharge: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-white/55 mb-1">Final Total (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={form.total}
                  onChange={(e) => setForm({ ...form, total: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white tabular-nums"
                />
              </div>
              {editing.firestoreId && (
                <div className="sm:col-span-2">
                  <label className="block text-white/55 mb-1">Assign Delivery Staff</label>
                  <select
                    value={form.assignedTo}
                    onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                    className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                  >
                    <option value="">Unassigned</option>
                    {staff.map((st) => (
                      <option key={st.uid} value={st.uid}>{st.name} ({st.zone})</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-white/55 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-[#101010] border border-white/15 text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-[#D4AF37] text-[#101010] text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-5 py-2.5 border border-white/20 text-xs text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} settings={storeSettings} onClose={() => setInvoiceOrder(null)} />
      )}
    </div>
  );
}
