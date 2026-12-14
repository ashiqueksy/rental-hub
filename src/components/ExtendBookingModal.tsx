import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarPlus, X } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { Booking } from '../types/rental';
import {
  addDaysIso,
  calculateBookingTotals,
  calculateRentalDays,
  findConflictingEquipment,
  formatCurrency,
  getEffectiveBookingFinancials,
} from '../utils/rentalLogic';

interface ExtendBookingModalProps {
  booking: Booking | null;
  onClose: () => void;
}

export function ExtendBookingModal({ booking, onClose }: ExtendBookingModalProps) {
  const { equipment, bundles, bookings, payments, settings, extendBooking } = useRental();
  const sym = settings.currencySymbol;

  const [newEndDate, setNewEndDate] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setNewEndDate(addDaysIso(booking.endDate, 1));
    setDeliveryAddress(booking.deliveryAddress);
    setError(null);
  }, [booking]);

  const effectiveFinancials = useMemo(
    () => (booking ? getEffectiveBookingFinancials(booking, payments) : null),
    [booking, payments],
  );

  const conflicts = useMemo(() => {
    if (!booking || !newEndDate) return [];
    return findConflictingEquipment(
      booking.equipmentIds,
      booking.startDate,
      newEndDate,
      bookings,
      booking.id,
    );
  }, [booking, newEndDate, bookings]);

  const recalculated = useMemo(() => {
    if (!booking || !newEndDate || newEndDate < booking.startDate) return null;
    const rentalDays = calculateRentalDays(booking.startDate, newEndDate);
    const items = equipment.filter((e) => booking.equipmentIds.includes(e.id));

    if (items.length === booking.equipmentIds.length && items.length > 0) {
      const matchedBundle = booking.bundleName
        ? (bundles.find((b) => b.name === booking.bundleName) ?? null)
        : null;

      const totals = calculateBookingTotals({
        items,
        days: Math.max(1, rentalDays),
        bundle: matchedBundle,
        discountAmount: matchedBundle ? undefined : booking.discountAmount,
        deliveryFee: booking.deliveryFee,
        taxRatePercent: settings.taxRatePercent,
        lateFee: booking.lateFee,
        damageFee: booking.damageFee,
      });

      return {
        rentalDays: Math.max(1, rentalDays),
        rentalSubtotal: totals.rentalSubtotal,
        discountAmount: totals.discountAmount,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
      };
    }

    // Fallback proportional calculation if a historical equipment record is no longer in inventory
    const baseDays = Math.max(1, booking.rentalDays);
    const rentalSubtotal = Math.round((booking.rentalSubtotal / baseDays) * Math.max(1, rentalDays));
    const discountAmount = Math.min(booking.discountAmount, rentalSubtotal);
    const taxableBase = Math.max(0, rentalSubtotal - discountAmount + booking.deliveryFee);
    const taxAmount = Math.round((taxableBase * Math.max(0, settings.taxRatePercent)) / 100);
    const totalAmount = taxableBase + taxAmount + booking.lateFee + booking.damageFee;

    return {
      rentalDays: Math.max(1, rentalDays),
      rentalSubtotal,
      discountAmount,
      taxAmount,
      totalAmount,
    };
  }, [booking, newEndDate, equipment, bundles, settings.taxRatePercent]);

  if (!booking || !effectiveFinancials) return null;

  const deltaTotal = recalculated ? recalculated.totalAmount - booking.totalAmount : 0;
  const newBalance = recalculated
    ? Math.max(0, recalculated.totalAmount - effectiveFinancials.amountPaid)
    : effectiveFinancials.balance;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recalculated) {
      setError('Choose a valid return date.');
      return;
    }
    if (newEndDate < booking.endDate) {
      setError('Extended return date cannot be earlier than the current return date.');
      return;
    }
    if (
      newEndDate === booking.endDate &&
      deliveryAddress.trim() === booking.deliveryAddress.trim()
    ) {
      setError('Select a later return date to extend this booking.');
      return;
    }
    if (booking.deliveryMode === 'delivery' && deliveryAddress.trim().length < 5) {
      setError('Enter a valid delivery address.');
      return;
    }
    if (conflicts.length > 0) {
      setError('Equipment has an overlapping booking on the extended dates.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await extendBooking(booking.id, {
        endDate: newEndDate,
        rentalDays: recalculated.rentalDays,
        rentalSubtotal: recalculated.rentalSubtotal,
        discountAmount: recalculated.discountAmount,
        taxAmount: recalculated.taxAmount,
        totalAmount: recalculated.totalAmount,
        deliveryAddress:
          booking.deliveryMode === 'delivery' ? deliveryAddress.trim() : booking.deliveryAddress,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="extend-booking-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarPlus className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h2 id="extend-booking-title" className="text-base font-semibold text-slate-900 truncate">
                Extend Rental · {booking.invoiceNumber}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {booking.customerName} · {booking.equipmentNames.join(', ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close extend booking modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Current Period Summary */}
          <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
            <div>
              <div className="text-slate-500">Current Period</div>
              <div className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                {booking.startDate} → {booking.endDate} ({booking.rentalDays}d)
              </div>
            </div>
            <div className="text-right">
              <div className="text-slate-500">Current Total</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {formatCurrency(booking.totalAmount, sym)}
              </div>
            </div>
          </div>

          {/* New Return Date + Quick Add Chips */}
          <div className="space-y-2">
            <label htmlFor="ext-end-date" className="block text-xs font-medium text-slate-700">
              New Return Date *
            </label>
            <input
              id="ext-end-date"
              type="date"
              required
              min={booking.endDate}
              value={newEndDate}
              onChange={(e) => {
                setNewEndDate(e.target.value);
                setError(null);
              }}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {[1, 2, 3, 7].map((days) => {
                const target = addDaysIso(booking.endDate, days);
                const active = newEndDate === target;
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      setNewEndDate(target);
                      setError(null);
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    +{days} day{days > 1 ? 's' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {booking.deliveryMode === 'delivery' && (
            <div>
              <label htmlFor="ext-addr" className="block text-xs font-medium text-slate-700 mb-1">
                Delivery / Pickup Address
              </label>
              <input
                id="ext-addr"
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          )}

          {conflicts.length > 0 && (
            <div className="p-3.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg space-y-1">
              <div className="font-semibold">Date Conflict Detected</div>
              {conflicts.map((c) => (
                <div key={`${c.equipmentId}-${c.bookingId}`}>
                  Conflicts with {c.invoiceNumber} ({c.customerName}) from {c.startDate} to{' '}
                  {c.endDate}. Pick an earlier return date.
                </div>
              ))}
            </div>
          )}

          {/* Live Recalculated Totals */}
          {recalculated && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Updated Duration</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {recalculated.rentalDays} day{recalculated.rentalDays > 1 ? 's' : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Updated Rental Subtotal</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {formatCurrency(recalculated.rentalSubtotal, sym)}
                </span>
              </div>
              {recalculated.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(recalculated.discountAmount, sym)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">GST / Tax ({settings.taxRatePercent}%)</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {formatCurrency(recalculated.taxAmount, sym)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-semibold text-slate-900">
                <span>New Grand Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(recalculated.totalAmount, sym)}
                  {deltaTotal !== 0 && (
                    <span
                      className={`ml-1.5 text-xs font-medium ${
                        deltaTotal > 0 ? 'text-blue-700' : 'text-emerald-700'
                      }`}
                    >
                      ({deltaTotal > 0 ? '+' : ''}
                      {formatCurrency(deltaTotal, sym)})
                    </span>
                  )}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Already Paid</span>
                <span className="font-mono text-emerald-700 tabular-nums">
                  {formatCurrency(effectiveFinancials.amountPaid, sym)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-amber-700">
                <span>Updated Balance Due</span>
                <span className="font-mono tabular-nums">{formatCurrency(newBalance, sym)}</span>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || conflicts.length > 0 || !recalculated}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? 'Updating...' : 'Confirm Extension'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
