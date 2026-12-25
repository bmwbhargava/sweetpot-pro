import { Printer, X } from 'lucide-react';
import { formatTimestamp } from '../lib/firebase';
import { BUSINESS_INFO } from '../lib/seedData';
import { Order, StoreSettings } from '../types';

export function InvoiceModal({
  order,
  settings,
  onClose,
}: {
  order: Order;
  settings: StoreSettings;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white text-[#101010] max-w-2xl w-full p-8 print-surface relative">
        <div className="flex items-center justify-between gap-4 pb-4 mb-6 border-b border-neutral-200 no-print">
          <h2 className="text-lg font-semibold">Invoice #{order.orderNumber}</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#101010] text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button onClick={onClose} className="p-2 text-neutral-600 hover:text-black cursor-pointer" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex justify-between items-start gap-6 pb-6 border-b border-neutral-200">
          <div>
            <p className="font-display text-3xl font-bold tracking-wider">{BUSINESS_INFO.name}</p>
            <p className="text-xs text-neutral-500 mt-0.5">{BUSINESS_INFO.tagline}</p>
            <p className="text-xs text-neutral-600 mt-2">{BUSINESS_INFO.fullAddress}</p>
            <p className="text-xs text-neutral-600">
              Phone: {BUSINESS_INFO.phones.join(' / ')} · {BUSINESS_INFO.email}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              FSSAI Licence: {settings.fssaiNumber || 'Pending verification'}
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold text-sm">Order Invoice</p>
            <p className="font-mono mt-1">{order.orderNumber}</p>
            <p className="text-neutral-500 mt-1">Date: {formatTimestamp(order.createdAt)}</p>
            <p className="text-neutral-500">Status: {order.status.replace(/_/g, ' ')}</p>
            <p className="text-neutral-500">Payment: {order.paymentMethod.toUpperCase()} ({order.paymentStatus.replace(/_/g, ' ')})</p>
          </div>
        </div>

        <div className="py-5 border-b border-neutral-200 text-xs">
          <p className="font-semibold text-neutral-700 mb-1">Bill / Deliver To</p>
          <p className="font-medium text-sm">{order.customerName}</p>
          <p className="text-neutral-600">{order.address}</p>
          <p className="text-neutral-600">PIN: {order.pinCode} · Phone: {order.customerPhone}</p>
          {order.deliveryDate && (
            <p className="text-neutral-500 mt-1">
              Preferred Delivery: {order.deliveryDate} {order.timeSlot ? `(${order.timeSlot})` : ''}
            </p>
          )}
        </div>

        <table className="w-full text-xs my-6 border-collapse">
          <thead>
            <tr className="border-b border-neutral-300 text-left text-neutral-500">
              <th className="py-2">Item</th>
              <th className="py-2">Pack</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Rate</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {order.items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`}>
                <td className="py-2.5 font-medium">{item.name}</td>
                <td className="py-2.5 text-neutral-600">{item.variantLabel}</td>
                <td className="py-2.5 text-right tabular-nums">{item.quantity}</td>
                <td className="py-2.5 text-right tabular-nums">₹{item.price}</td>
                <td className="py-2.5 text-right tabular-nums font-medium">₹{item.price * item.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto max-w-xs space-y-1.5 text-xs pt-3 border-t border-neutral-200">
          <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">₹{order.subtotal}</span></div>
          {order.depositTotal ? <div className="flex justify-between"><span>Refundable Can Deposit</span><span className="tabular-nums">₹{order.depositTotal}</span></div> : null}
          <div className="flex justify-between"><span>Delivery Charge</span><span className="tabular-nums">₹{order.deliveryCharge || 0}</span></div>
          {order.taxAmount ? <div className="flex justify-between"><span>Taxes (GST)</span><span className="tabular-nums">₹{order.taxAmount}</span></div> : null}
          {order.discount ? <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="tabular-nums">−₹{order.discount}</span></div> : null}
          <div className="flex justify-between text-base font-bold pt-2 border-t border-neutral-300">
            <span>Total</span>
            <span className="tabular-nums">₹{order.total}</span>
          </div>
        </div>

        <p className="text-[11px] text-neutral-400 text-center mt-8 pt-4 border-t border-neutral-200">
          Thank you for choosing {BUSINESS_INFO.name} — {BUSINESS_INFO.domain}
        </p>
      </div>
    </div>
  );
}
