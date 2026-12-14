import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  List,
  MessageCircle,
  RotateCcw,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { Booking, BookingStatus } from '../types/rental';
import {
  addDaysIso,
  buildWhatsAppUrl,
  calculateOverdueDays,
  formatCurrency,
  formatWhatsAppMessage,
  getEffectiveBookingFinancials,
  getTodayIso,
  isBookingOverdue,
} from '../utils/rentalLogic';
import { ConfirmActionModal } from './ConfirmActionModal';
import { BookingStatusText, DepositStatusText, PaymentStatusText } from './StatusText';

interface BookingsViewProps {
  onOpenNewBooking: () => void;
  onSelectHandover: (booking: Booking) => void;
  onSelectReturn: (booking: Booking) => void;
  onSelectExtend: (booking: Booking) => void;
  onViewInvoice: (booking: Booking) => void;
}

export function BookingsView({
  onSelectHandover,
  onSelectReturn,
  onSelectExtend,
  onViewInvoice,
}: BookingsViewProps) {
  const { bookings, payments, equipment, settings, cancelBooking, showToast } = useRental();
  const sym = settings.currencySymbol;
  const today = getTodayIso();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | BookingStatus>('all');
  const [search, setSearch] = useState('');
  const [calendarStart, setCalendarStart] = useState(addDaysIso(today, -1));
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter === 'overdue') {
        if (!isBookingOverdue(b, today)) return false;
      } else if (statusFilter !== 'all' && b.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        b.invoiceNumber.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.customerPhone.toLowerCase().includes(q) ||
        b.equipmentNames.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [bookings, statusFilter, search, today]);

  const calendarDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(calendarStart, i)),
    [calendarStart],
  );

  const handleCopyWhatsApp = async (booking: Booking) => {
    const msg = formatWhatsAppMessage(booking, settings, 'receipt', payments);
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`WhatsApp confirmation copied for ${booking.invoiceNumber}`);
    } catch {
      showToast('Confirmation prepared');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await cancelBooking(cancelTarget.id, 'Cancelled by operator');
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Orders Ledger
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'calendar'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            7-Day Availability Schedule
          </button>
        </div>

        {viewMode === 'list' && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice, customer, gear..."
              aria-label="Search bookings"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:border-blue-600 focus:outline-none"
            />
          </div>
        )}
      </div>

      {viewMode === 'list' ? (
        <>
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(
              [
                ['all', 'All Orders'],
                ['active', 'Active'],
                ['reserved', 'Reserved'],
                ['overdue', 'Overdue'],
                ['returned', 'Returned'],
                ['cancelled', 'Cancelled'],
              ] as const
            ).map(([key, label]) => {
              const count = bookings.filter((b) => {
                if (key === 'all') return true;
                if (key === 'overdue') return isBookingOverdue(b, today);
                return b.status === key;
              }).length;
              const active = statusFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredBookings.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900">No bookings in this view</p>
                <p className="text-xs text-slate-500">
                  Create a new rental booking or adjust your status filter.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">Invoice &amp; Mode</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Equipment</th>
                      <th className="py-3 px-4">Period</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Billing &amp; Deposit</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredBookings.map((b) => {
                      const overdueDays = calculateOverdueDays(b.endDate, today);
                      const fin = getEffectiveBookingFinancials(b, payments);
                      const whatsappHref = buildWhatsAppUrl(
                        b.customerPhone,
                        formatWhatsAppMessage(b, settings, 'receipt', payments),
                      );

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3.5 px-5 whitespace-nowrap">
                            <div className="font-mono text-xs font-semibold text-slate-900">
                              {b.invoiceNumber}
                            </div>
                            <div className="text-xs text-slate-500 capitalize">
                              {b.deliveryMode === 'delivery' ? 'Doorstep Delivery' : 'Store Pickup'}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-medium text-slate-900">{b.customerName}</div>
                            <div className="text-xs text-slate-500 font-mono">
                              {b.customerPhone}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 max-w-[240px]">
                            <div className="text-xs text-slate-800 leading-snug">
                              {b.equipmentNames.join(', ')}
                            </div>
                            {b.bundleName && (
                              <div className="text-[11px] text-blue-700 mt-0.5">{b.bundleName}</div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                            <div>{b.startDate}</div>
                            <div className="text-slate-400">
                              to {b.endDate} ({b.rentalDays}d)
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <BookingStatusText status={b.status} overdueDays={overdueDays} />
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(b.totalAmount, sym)}
                              </span>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <PaymentStatusText status={fin.paymentStatus} />
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 tabular-nums">
                              <span>Dep {formatCurrency(b.securityDeposit, sym)}</span>
                              <span aria-hidden="true">·</span>
                              <DepositStatusText status={b.depositStatus} />
                            </div>
                            {fin.balance > 0 && b.status !== 'cancelled' && (
                              <div className="text-[11px] font-mono text-amber-700 mt-0.5">
                                Bal {formatCurrency(fin.balance, sym)}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {b.status === 'reserved' && (
                                <button
                                  type="button"
                                  onClick={() => onSelectHandover(b)}
                                  aria-label={`Dispatch ${b.invoiceNumber}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  Dispatch
                                </button>
                              )}
                              {b.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => onSelectReturn(b)}
                                  aria-label={`Return check-in for ${b.invoiceNumber}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Return
                                </button>
                              )}
                              {(b.status === 'active' || b.status === 'reserved') && (
                                <button
                                  type="button"
                                  onClick={() => onSelectExtend(b)}
                                  aria-label={`Extend dates for ${b.invoiceNumber}`}
                                  className="p-1.5 text-slate-600 hover:text-blue-700 border border-slate-200 rounded-lg hover:bg-blue-50"
                                  title="Extend Rental Dates"
                                >
                                  <CalendarPlus className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onViewInvoice(b)}
                                aria-label={`View invoice ${b.invoiceNumber}`}
                                className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50"
                                title="View / Print Invoice"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Send WhatsApp confirmation to ${b.customerName}`}
                                className="p-1.5 text-emerald-700 hover:text-emerald-800 border border-emerald-200 rounded-lg hover:bg-emerald-50"
                                title="Send on WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleCopyWhatsApp(b)}
                                aria-label={`Copy WhatsApp receipt for ${b.invoiceNumber}`}
                                className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50"
                                title="Copy WhatsApp Summary"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              {b.status === 'reserved' && (
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(b)}
                                  aria-label={`Cancel reservation ${b.invoiceNumber}`}
                                  className="p-1.5 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg hover:bg-red-50"
                                  title="Cancel Reservation"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* 7-Day Visual Fleet Availability Matrix */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Equipment Availability Timeline
              </h3>
              <p className="text-xs text-slate-500">
                Instantly check which PS5, VR, Projector, or Speaker units are open across the week
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" aria-hidden="true" />
                  Active
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-200 border border-amber-300 inline-block" aria-hidden="true" />
                  Reserved
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-100 border border-red-200 inline-block" aria-hidden="true" />
                  In Service
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalendarStart((d) => addDaysIso(d, -7))}
                  aria-label="Previous week"
                  className="p-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarStart(addDaysIso(today, -1))}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarStart((d) => addDaysIso(d, 7))}
                  aria-label="Next week"
                  className="p-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5 w-60">Equipment Unit</th>
                  {calendarDays.map((day) => (
                    <th
                      key={day}
                      className={`py-3 px-3 text-center font-mono ${
                        day === today ? 'bg-blue-50/70 text-blue-700 font-semibold' : ''
                      }`}
                    >
                      {day.slice(5)}
                      {day === today ? ' (Today)' : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {equipment.map((unit) => (
                  <tr key={unit.id}>
                    <td className="py-3 px-5 border-r border-slate-200">
                      <div className="font-medium text-slate-900 truncate max-w-[210px]">
                        {unit.name}
                      </div>
                      <div className="font-mono text-slate-500">
                        {unit.assetTag} · {unit.category}
                      </div>
                    </td>
                    {calendarDays.map((day) => {
                      if (unit.status === 'maintenance' && day >= today) {
                        return (
                          <td
                            key={day}
                            className="p-1.5 border-r border-slate-100 text-center bg-red-50/70 text-red-700 font-medium"
                          >
                            Service
                          </td>
                        );
                      }
                      const match = bookings.find(
                        (b) =>
                          (b.status === 'active' || b.status === 'reserved') &&
                          b.equipmentIds.includes(unit.id) &&
                          day >= b.startDate &&
                          day <= b.endDate,
                      );
                      if (!match) {
                        return (
                          <td
                            key={day}
                            className="p-1.5 border-r border-slate-100 text-center text-slate-400"
                          >
                            Free
                          </td>
                        );
                      }
                      const isActive = match.status === 'active';
                      return (
                        <td
                          key={day}
                          className={`p-1.5 border-r border-slate-100 text-center font-medium ${
                            isActive
                              ? 'bg-blue-600 text-white'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                          title={`${match.invoiceNumber} — ${match.customerName}`}
                        >
                          <div className="truncate max-w-[100px] mx-auto">
                            {match.customerName.split(' ')[0]}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* Cancel Reservation Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(cancelTarget)}
        title={cancelTarget ? `Cancel ${cancelTarget.invoiceNumber}?` : 'Cancel Reservation'}
        description={
          cancelTarget
            ? `This cancels the reservation for ${cancelTarget.customerName} (${cancelTarget.equipmentNames.join(', ')}).${
                cancelTarget.depositStatus === 'held'
                  ? ` The held security deposit of ${formatCurrency(cancelTarget.securityDeposit, sym)} will be marked as refunded.`
                  : ''
              } Equipment availability will update automatically.`
            : ''
        }
        confirmLabel="Cancel Reservation"
        busy={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
