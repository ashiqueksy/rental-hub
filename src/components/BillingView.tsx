import { useMemo, useState } from 'react';
import { Copy, CreditCard, FileText, MessageCircle, Printer, X } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { Booking, PaymentMethod } from '../types/rental';
import {
  buildWhatsAppUrl,
  computeDashboardMetrics,
  formatCurrency,
  formatWhatsAppMessage,
  getEffectiveBookingFinancials,
  getTodayIso,
} from '../utils/rentalLogic';
import { DepositStatusText, PaymentStatusText } from './StatusText';

interface BillingViewProps {
  externalInvoiceBooking: Booking | null;
  onClearExternalInvoice: () => void;
}

export function BillingView({
  externalInvoiceBooking,
  onClearExternalInvoice,
}: BillingViewProps) {
  const { equipment, bookings, payments, maintenance, settings, recordPayment, showToast } =
    useRental();
  const sym = settings.currencySymbol;
  const metrics = computeDashboardMetrics(equipment, bookings, maintenance, getTodayIso(), payments);

  const [filter, setFilter] = useState<'all' | 'due' | 'paid'>('all');
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [collectDeposit, setCollectDeposit] = useState(false);
  const [payNote, setPayNote] = useState('');

  const [invoiceModalBooking, setInvoiceModalBooking] = useState<Booking | null>(null);
  const rawActiveInvoice = externalInvoiceBooking ?? invoiceModalBooking;
  const activeInvoice = rawActiveInvoice
    ? (bookings.find((b) => b.id === rawActiveInvoice.id) ?? rawActiveInvoice)
    : null;

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (b.status === 'cancelled') return false;
      const fin = getEffectiveBookingFinancials(b, payments);
      if (filter === 'due') return fin.paymentStatus !== 'paid';
      if (filter === 'paid') return fin.paymentStatus === 'paid';
      return true;
    });
  }, [bookings, payments, filter]);

  const openPaymentModal = (booking: Booking) => {
    const fin = getEffectiveBookingFinancials(booking, payments);
    setPayingBooking(booking);
    setPayAmount(fin.balance);
    setPayMethod(booking.paymentMethod);
    setCollectDeposit(booking.status !== 'returned' && booking.depositStatus === 'pending');
    setPayNote('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBooking || payAmount <= 0) return;
    await recordPayment(payingBooking.id, payAmount, payMethod, collectDeposit, payNote);
    setPayingBooking(null);
  };

  const handleCopyWhatsApp = async (booking: Booking) => {
    const text = formatWhatsAppMessage(booking, settings, 'receipt', payments);
    try {
      await navigator.clipboard.writeText(text);
      showToast(`WhatsApp receipt copied for ${booking.invoiceNumber}`);
    } catch {
      showToast('Receipt prepared');
    }
  };

  const payingFinancials = payingBooking
    ? getEffectiveBookingFinancials(payingBooking, payments)
    : null;

  const activeInvoiceFinancials = activeInvoice
    ? getEffectiveBookingFinancials(activeInvoice, payments)
    : null;

  const activeInvoiceSettlements = activeInvoice
    ? payments.filter((p) => p.bookingId === activeInvoice.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Financial KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Collected</p>
          <p className="text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {formatCurrency(metrics.totalRevenueCollected, sym)}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Pending Receivables</p>
          <p className="text-2xl font-semibold font-mono text-amber-700 tabular-nums">
            {formatCurrency(metrics.pendingReceivables, sym)}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Deposits Held</p>
          <p className="text-2xl font-semibold font-mono text-blue-700 tabular-nums">
            {formatCurrency(metrics.depositsHeld, sym)}
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Service &amp; Repair Spend</p>
          <p className="text-2xl font-semibold font-mono text-slate-900 tabular-nums">
            {formatCurrency(metrics.maintenanceCostTotal, sym)}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {(
          [
            ['all', 'All Invoices'],
            ['due', 'Balance Due'],
            ['paid', 'Settled'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              filter === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Invoice #</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Rental Period</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4">Deposit</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.map((b) => {
                const fin = getEffectiveBookingFinancials(b, payments);
                return (
                  <tr key={b.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      <div>{b.invoiceNumber}</div>
                      <PaymentStatusText status={fin.paymentStatus} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{b.customerName}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[200px]">
                        {b.equipmentNames.join(', ')}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {b.startDate} → {b.endDate}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(b.totalAmount, sym)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                      {formatCurrency(fin.amountPaid, sym)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      <span className={fin.balance > 0 ? 'text-amber-700' : 'text-slate-400'}>
                        {formatCurrency(fin.balance, sym)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono text-xs text-slate-800 tabular-nums">
                        {formatCurrency(b.securityDeposit, sym)}
                      </div>
                      <DepositStatusText status={b.depositStatus} />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {fin.balance > 0 && (
                          <button
                            type="button"
                            onClick={() => openPaymentModal(b)}
                            aria-label={`Record payment for ${b.invoiceNumber}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInvoiceModalBooking(b)}
                          aria-label={`Open invoice ${b.invoiceNumber}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Invoice
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {payingBooking && payingFinancials && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="pay-modal-title" className="text-base font-semibold text-slate-900">
                Record Payment · {payingBooking.invoiceNumber}
              </h2>
              <button
                type="button"
                onClick={() => setPayingBooking(null)}
                aria-label="Close payment modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-6 space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs flex justify-between">
                <span className="text-slate-600">Outstanding Balance</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(payingFinancials.balance, sym)}
                </span>
              </div>

              {payingBooking.status === 'returned' && (
                <div className="p-3 text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg leading-relaxed">
                  This rental is returned and locked. Saving records an immutable post-return
                  settlement receipt against {payingBooking.invoiceNumber}.
                </div>
              )}

              <div>
                <label htmlFor="pay-amt" className="block text-xs font-medium text-slate-700 mb-1">
                  Amount Received ({sym}) *
                </label>
                <input
                  id="pay-amt"
                  type="number"
                  min={1}
                  max={Math.max(1, payingFinancials.balance)}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="pay-mode" className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  id="pay-mode"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>

              {payingBooking.status === 'returned' && (
                <div>
                  <label
                    htmlFor="pay-note"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Settlement Note (Optional)
                  </label>
                  <input
                    id="pay-note"
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="e.g., UPI Ref #482190 balance cleared"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              {payingBooking.status !== 'returned' && payingBooking.depositStatus === 'pending' && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={collectDeposit}
                    onChange={(e) => setCollectDeposit(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>
                    Also mark security deposit ({formatCurrency(payingBooking.securityDeposit, sym)}
                    ) as Held
                  </span>
                </label>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPayingBooking(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable / Shareable Invoice Preview Modal */}
      {activeInvoice && activeInvoiceFinancials && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-preview-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="no-print px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 id="invoice-preview-title" className="text-base font-semibold text-slate-900">
                Rental Invoice · {activeInvoice.invoiceNumber}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={buildWhatsAppUrl(
                    activeInvoice.customerPhone,
                    formatWhatsAppMessage(activeInvoice, settings, 'receipt', payments),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Send WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyWhatsApp(activeInvoice)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Text
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceModalBooking(null);
                    onClearExternalInvoice();
                  }}
                  aria-label="Close invoice preview"
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div id="printable-invoice" className="p-8 space-y-6 text-sm">
              <div className="flex items-start justify-between gap-6 border-b border-slate-200 pb-6">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">{settings.businessName}</h3>
                  <p className="text-xs text-slate-600 mt-1">{settings.address}</p>
                  <p className="text-xs font-mono text-slate-600 mt-0.5">
                    Phone: {settings.phone}
                    {settings.gstNumber ? ` · GSTIN: ${settings.gstNumber}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Tax Invoice / Rental Slip</div>
                  <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {activeInvoice.invoiceNumber}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {activeInvoice.startDate} to {activeInvoice.endDate} ({activeInvoice.rentalDays}
                    d)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 text-xs">
                <div>
                  <div className="text-slate-500 font-medium">Billed To</div>
                  <div className="font-semibold text-slate-900 text-sm mt-1">
                    {activeInvoice.customerName}
                  </div>
                  <div className="font-mono text-slate-600 mt-0.5">
                    {activeInvoice.customerPhone}
                  </div>
                  {activeInvoice.deliveryAddress && (
                    <div className="text-slate-600 mt-0.5">{activeInvoice.deliveryAddress}</div>
                  )}
                </div>
                <div className="text-right space-y-1">
                  <div>
                    <span className="text-slate-500">Payment Mode: </span>
                    <span className="font-medium text-slate-900">
                      {activeInvoice.paymentMethod}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Fulfillment: </span>
                    <span className="font-medium text-slate-900 capitalize">
                      {activeInvoice.deliveryMode}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Payment Status: </span>
                    <PaymentStatusText status={activeInvoiceFinancials.paymentStatus} />
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 px-4">Rented Equipment</th>
                      <th className="py-2.5 px-4 text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeInvoice.equipmentNames.map((name, idx) => (
                      <tr key={`${name}-${idx}`}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{name}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                          {activeInvoice.rentalDays} day{activeInvoice.rentalDays > 1 ? 's' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end">
                <dl className="w-full max-w-xs space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Rental Subtotal</dt>
                    <dd className="font-mono text-slate-900 tabular-nums">
                      {formatCurrency(activeInvoice.rentalSubtotal, sym)}
                    </dd>
                  </div>
                  {activeInvoice.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <dt>Discount</dt>
                      <dd className="font-mono tabular-nums">
                        -{formatCurrency(activeInvoice.discountAmount, sym)}
                      </dd>
                    </div>
                  )}
                  {activeInvoice.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-slate-600">Delivery &amp; Setup</dt>
                      <dd className="font-mono text-slate-900 tabular-nums">
                        {formatCurrency(activeInvoice.deliveryFee, sym)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-slate-600">GST / Tax</dt>
                    <dd className="font-mono text-slate-900 tabular-nums">
                      {formatCurrency(activeInvoice.taxAmount, sym)}
                    </dd>
                  </div>
                  {activeInvoice.lateFee > 0 && (
                    <div className="flex justify-between text-red-700">
                      <dt>Late Return Fee</dt>
                      <dd className="font-mono tabular-nums">
                        {formatCurrency(activeInvoice.lateFee, sym)}
                      </dd>
                    </div>
                  )}
                  {activeInvoice.damageFee > 0 && (
                    <div className="flex justify-between text-red-700">
                      <dt>Damage / Missing Item Fee</dt>
                      <dd className="font-mono tabular-nums">
                        {formatCurrency(activeInvoice.damageFee, sym)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                    <dt>Grand Total</dt>
                    <dd className="font-mono tabular-nums">
                      {formatCurrency(activeInvoice.totalAmount, sym)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <dt>Amount Paid</dt>
                    <dd className="font-mono tabular-nums">
                      {formatCurrency(activeInvoiceFinancials.amountPaid, sym)}
                    </dd>
                  </div>
                  <div className="flex justify-between font-semibold text-slate-900">
                    <dt>Balance Due</dt>
                    <dd className="font-mono tabular-nums">
                      {formatCurrency(activeInvoiceFinancials.balance, sym)}
                    </dd>
                  </div>
                </dl>
              </div>

              {activeInvoiceSettlements.length > 0 && (
                <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-lg text-xs space-y-2">
                  <div className="font-semibold text-emerald-900">
                    Post-Return Settlement Receipts ({activeInvoiceSettlements.length})
                  </div>
                  <ul className="space-y-1">
                    {activeInvoiceSettlements.map((r) => (
                      <li
                        key={r.id}
                        className="flex items-center justify-between gap-2 text-emerald-800"
                      >
                        <span className="truncate">
                          {r.method} · {r.note || 'Post-return payment'}
                        </span>
                        <span className="font-mono font-semibold shrink-0 tabular-nums">
                          +{formatCurrency(r.amount, sym)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">Security Deposit: </span>
                  <span className="font-mono">
                    {formatCurrency(activeInvoice.securityDeposit, sym)}
                  </span>
                  {activeInvoice.depositRefunded > 0 && (
                    <span className="text-emerald-700 font-mono ml-2">
                      (Refunded {formatCurrency(activeInvoice.depositRefunded, sym)})
                    </span>
                  )}
                </div>
                <DepositStatusText status={activeInvoice.depositStatus} />
              </div>

              <p className="text-[11px] text-slate-500 border-t border-slate-200 pt-4">
                {settings.whatsappTemplate}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
