import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Order, Subscription } from '../types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabasePublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

export interface SupabaseWriteResult {
  ok: boolean;
  tableMissing?: boolean;
  error?: string;
}

function classifyError(error: { code?: string; message?: string } | null): SupabaseWriteResult {
  if (!error) return { ok: true };
  if (error.code === 'PGRST205' || error.message?.includes('schema cache')) {
    return {
      ok: false,
      tableMissing: true,
      error: 'Supabase table not found yet. Run supabase/schema.sql in Supabase SQL Editor.',
    };
  }
  return { ok: false, error: error.message || 'Failed to save record to Supabase.' };
}

export async function saveOrderToSupabase(order: {
  orderNumber: string;
  firebaseOrderId?: string;
  firebaseUserId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address: string;
  pinCode: string;
  areaName?: string;
  deliveryDate?: string;
  timeSlot?: string;
  items: Order['items'];
  subtotal: number;
  deliveryCharge: number;
  depositTotal: number;
  taxAmount: number;
  discount: number;
  couponCode?: string;
  total: number;
  paymentMethod: Order['paymentMethod'];
  paymentStatus: 'pending' | 'cod' | 'verification_pending';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  notes?: string;
}): Promise<SupabaseWriteResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    // Insert without .select() so insert-only RLS policies work without exposing PII reads.
    const { error } = await supabase.from('orders').insert({
      order_number: order.orderNumber,
      firebase_order_id: order.firebaseOrderId || null,
      firebase_user_id: order.firebaseUserId || null,
      customer_name: order.customerName.trim().slice(0, 120),
      customer_phone: order.customerPhone.trim().slice(0, 20),
      customer_email: order.customerEmail?.trim().slice(0, 160) || null,
      address: order.address.trim().slice(0, 500),
      pin_code: order.pinCode.trim().slice(0, 6),
      area_name: order.areaName?.trim().slice(0, 100) || 'Bengaluru',
      delivery_date: order.deliveryDate || null,
      time_slot: order.timeSlot || null,
      items: order.items,
      subtotal: order.subtotal,
      delivery_charge: order.deliveryCharge,
      deposit_total: order.depositTotal,
      tax_amount: order.taxAmount,
      discount: order.discount,
      coupon_code: order.couponCode || null,
      total: order.total,
      payment_method: order.paymentMethod,
      payment_status: order.paymentStatus,
      razorpay_order_id: order.razorpayOrderId || null,
      razorpay_payment_id: order.razorpayPaymentId || null,
      status: 'pending',
      notes: order.notes?.trim().slice(0, 400) || null,
    });
    return classifyError(error);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Supabase connection error.' };
  }
}

export async function saveSubscriptionToSupabase(sub: {
  firebaseSubId?: string;
  firebaseUserId?: string;
  customerName: string;
  customerPhone?: string;
  type: Subscription['type'];
  frequency: Subscription['frequency'];
  quantity: number;
  varieties?: string[];
  sizeLabel?: string;
  deliveryDay?: string;
  startDate: string;
  address: string;
  pinCode?: string;
  estimatedMonthlyBill: number;
}): Promise<SupabaseWriteResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('subscriptions').insert({
      firebase_sub_id: sub.firebaseSubId || null,
      firebase_user_id: sub.firebaseUserId || null,
      customer_name: sub.customerName.trim().slice(0, 120),
      customer_phone: sub.customerPhone?.trim().slice(0, 20) || null,
      type: sub.type,
      frequency: sub.frequency,
      quantity: sub.quantity,
      varieties: sub.varieties || [],
      size_label: sub.sizeLabel || null,
      delivery_day: sub.deliveryDay || null,
      start_date: sub.startDate,
      address: sub.address.trim().slice(0, 500),
      pin_code: sub.pinCode?.trim().slice(0, 10) || null,
      estimated_monthly_bill: sub.estimatedMonthlyBill,
      status: 'active',
    });
    return classifyError(error);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Supabase connection error.' };
  }
}

export async function saveEnquiryToSupabase(enquiry: {
  name: string;
  phone: string;
  email?: string;
  message: string;
}): Promise<SupabaseWriteResult> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  try {
    const { error } = await supabase.from('enquiries').insert({
      name: enquiry.name.trim().slice(0, 120),
      phone: enquiry.phone.trim().slice(0, 20),
      email: enquiry.email?.trim().slice(0, 160) || null,
      message: enquiry.message.trim().slice(0, 1200),
      status: 'new',
    });
    return classifyError(error);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Supabase connection error.' };
  }
}
