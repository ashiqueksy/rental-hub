import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Copy,
  MessageCircle,
  PackagePlus,
  RotateCcw,
  Truck,
  Wrench,
} from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { AppSection, Booking } from '../types/rental';
import {
  buildWhatsAppUrl,
  calculateOverdueDays,
  computeDashboardMetrics,
  formatCurrency,
  formatWhatsAppMessage,
  getEffectiveBookingFinancials,
  getTodayIso,
} from '../utils/rentalLogic';
import { BookingStatusText, PaymentStatusText } from './StatusText';

interface DashboardViewProps {
  onNavigate: (section: AppSection) => void;
  onOpenNewBooking: () => void;
  onSelectReturnBooking: (booking: Booking) => void;
  onSelectHandoverBooking: (booking: Booking) => void;
  onSelectExtendBooking: (booking: Booking) => void;
}

export function DashboardView({
  onNavigate,
  onSelectReturnBooking,
  onSelectHandoverBooking,
  onSelectExtendBooking,
}: DashboardViewProps) {
  const {
    equipment,
    bookings,
    payments,
    maintenance,
    settings,
    isCloudMode,
    seedCloudWorkspace,
    showToast,
  } = useRental();
  const today = getTodayIso();
  const metrics = computeDashboardMetrics(equipment, bookings, maintenance, today, payments);
  const sym = settings.currencySymbol;

  const urgentQueue = bookings
    .filter((b) => {
      if (b.status === 'active' && b.endDate <= today) return true;
      if (b.status === 'reserved' && b.startDate <= today) return true;
      return false;
    })
    .sort((a, b) => a.endDate.localeCompare(b.endDate));

  const recentOrders = bookings.slice(0, 6);

  const handleCopyReminder = async (booking: Booking) => {
    const text = formatWhatsAppMessage(booking, settings, 'reminder', payments);
    try {
      await navigator.clipboard.writeText(text);
      showToast(`WhatsApp reminder copied for ${booking.customerName}`);
    } catch {
      showToast('Reminder text prepared — clipboard access unavailable');
    }
  };

  // Empty cloud workspace onboarding prompt
  if (isCloudMode && equipment.length === 0 && bookings.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8 space-y-5">
        <h2 className="text-xl font-semibold text-slate-900">
          Your Cloud Rental Workspace Is Ready
        </h2>
        <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
          Start with a pre-configured PS5, VR, 4K Projector, and Party Speaker starter fleet to
          explore bookings and invoicing, or add your first equipment unit manually.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => void seedCloudWorkspace()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <PackagePlus className="w-4 h-4" />
            Load Starter Fleet
          </button>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Add First Equipment
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top 4-Column Flat KPI Strip */}
      <section aria-label="Key business metrics">
        <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Active Rentals</p>
            <p className="text-3xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {metrics.activeRentals}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
              <span>{metrics.reservedBookings} reserved</span>
              <span aria-hidden="true">·</span>
              <span className={metrics.overdueCount > 0 ? 'text-red-700 font-semibold' : 'text-emerald-700'}>
                {metrics.overdueCount > 0 ? `${metrics.overdueCount} overdue` : 'All on schedule'}
              </span>
            </div>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Revenue Collected</p>
            <p className="text-3xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {formatCurrency(metrics.totalRevenueCollected, sym)}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
              <span className="tabular-nums">
                {formatCurrency(metrics.pendingReceivables, sym)} pending balance
              </span>
            </div>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Security Deposits Held</p>
            <p className="text-3xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {formatCurrency(metrics.depositsHeld, sym)}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
              <span>Refundable liability</span>
              <span aria-hidden="true">·</span>
              <span>{metrics.dueTodayCount} due today</span>
            </div>
          </div>

          <div className="p-6 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Fleet Utilization</p>
            <p className="text-3xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums">
              {metrics.fleetUtilizationPercent}%
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
              <span>{equipment.length} total units</span>
              <span aria-hidden="true">·</span>
              <span className={metrics.maintenanceOpenCount > 0 ? 'text-amber-700 font-medium' : ''}>
                {metrics.maintenanceOpenCount} in service
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Operations Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Action Queue: Overdue, Returns Due Today, Pickups Today */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Today&apos;s Dispatch &amp; Return Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Overdue check-ins, scheduled returns, and pickups requiring handover
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('bookings')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              View All Bookings
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentQueue.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
              <p className="text-sm font-medium text-slate-900">All dispatches and returns are clear</p>
              <p className="text-xs text-slate-500">
                No overdue gear or pending handovers for {today}.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {urgentQueue.map((booking) => {
                const overdueDays = calculateOverdueDays(booking.endDate, today);
                const isPickup = booking.status === 'reserved';
                const fin = getEffectiveBookingFinancials(booking, payments);
                const whatsappHref = buildWhatsAppUrl(
                  booking.customerPhone,
                  formatWhatsAppMessage(booking, settings, 'reminder', payments),
                );

                return (
                  <li
                    key={booking.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {booking.customerName}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {booking.invoiceNumber}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <BookingStatusText status={booking.status} overdueDays={overdueDays} />
                      </div>
                      <p className="text-xs text-slate-600 truncate">
                        {booking.equipmentNames.join(', ')}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                        <span>
                          {isPickup ? `Pickup ${booking.startDate}` : `Due ${booking.endDate}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Deposit {formatCurrency(booking.securityDeposit, sym)}</span>
                        {fin.balance > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-medium">
                              Bal {formatCurrency(fin.balance, sym)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Send WhatsApp reminder to ${booking.customerName}`}
                        title="Send directly on WhatsApp"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>

                      <button
                        type="button"
                        onClick={() => void handleCopyReminder(booking)}
                        aria-label={`Copy WhatsApp reminder for ${booking.customerName}`}
                        title="Copy Reminder Text"
                        className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectExtendBooking(booking)}
                        aria-label={`Extend rental dates for ${booking.invoiceNumber}`}
                        title="Extend Rental Dates"
                        className="p-1.5 text-slate-600 hover:text-blue-700 bg-white border border-slate-300 rounded-lg hover:bg-blue-50 transition-colors"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                      </button>

                      {isPickup ? (
                        <button
                          type="button"
                          onClick={() => onSelectHandoverBooking(booking)}
                          aria-label={`Dispatch order ${booking.invoiceNumber}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          Dispatch
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectReturnBooking(booking)}
                          aria-label={`Process return for ${booking.invoiceNumber}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Return Check-in
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Fleet Category Breakdown */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Fleet by Category</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live stock readiness and collected revenue share
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Manage Fleet
            </button>
          </div>

          <div className="p-6 space-y-5">
            {metrics.categoryMetrics.map((cat) => (
              <div key={cat.category} className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900">{cat.category}</span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {cat.availableUnits} ready / {cat.totalUnits} total
                    </span>
                  </div>
                  <span className="text-xs font-mono font-medium text-slate-700 tabular-nums">
                    {formatCurrency(cat.revenue, sym)}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-300"
                    style={{ width: `${cat.utilizationPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                  <span>{cat.utilizationPercent}% booked or rented</span>
                  {cat.maintenanceUnits > 0 ? (
                    <span className="text-red-700 font-medium">
                      {cat.maintenanceUnits} in maintenance
                    </span>
                  ) : (
                    <span>All healthy</span>
                  )}
                </div>
              </div>
            ))}

            <div className="pt-4 border-t border-slate-200 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <PackagePlus className="w-3.5 h-3.5" />
                Fleet &amp; Combos
              </button>
              <button
                type="button"
                onClick={() => onNavigate('maintenance')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" />
                Service Log ({metrics.maintenanceOpenCount})
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Recent Rental Orders Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-slate-500" />
            <h2 className="text-base font-semibold text-slate-900">Recent Rental Orders</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
          >
            Open Billing Ledger
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Invoice</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Equipment</th>
                <th className="py-3 px-4">Dates</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-6 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {recentOrders.map((b) => {
                const overdue = calculateOverdueDays(b.endDate, today);
                const fin = getEffectiveBookingFinancials(b, payments);
                return (
                  <tr key={b.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {b.invoiceNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{b.customerName}</div>
                      <div className="text-xs text-slate-500 font-mono">{b.customerPhone}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-[260px]">
                      <div className="truncate text-slate-700">{b.equipmentNames.join(', ')}</div>
                      {b.bundleName && (
                        <div className="text-xs text-blue-700 truncate">{b.bundleName}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {b.startDate} → {b.endDate} ({b.rentalDays}d)
                    </td>
                    <td className="py-3.5 px-4">
                      <BookingStatusText status={b.status} overdueDays={overdue} />
                    </td>
                    <td className="py-3.5 px-4">
                      <PaymentStatusText status={fin.paymentStatus} />
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      {formatCurrency(b.totalAmount, sym)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
