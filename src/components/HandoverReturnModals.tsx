import { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Truck, X } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { Booking } from '../types/rental';
import {
  calculateDepositSettlement,
  calculateOverdueDays,
  formatCurrency,
  getTodayIso,
} from '../utils/rentalLogic';

interface HandoverModalProps {
  booking: Booking | null;
  onClose: () => void;
}

export function HandoverModal({ booking, onClose }: HandoverModalProps) {
  const { settings, handoverBooking } = useRental();
  const sym = settings.currencySymbol;

  const [depositCollected, setDepositCollected] = useState(true);
  const [accessoriesChecked, setAccessoriesChecked] = useState(true);
  const [idVerified, setIdVerified] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setDepositCollected(booking.depositStatus === 'held' || true);
    setAccessoriesChecked(true);
    setIdVerified(true);
  }, [booking]);

  if (!booking) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await handoverBooking(booking.id, {
        depositCollected,
        accessoriesChecked,
        idVerifiedAtHandover: idVerified,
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
      aria-labelledby="handover-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-blue-600" />
            <h2 id="handover-modal-title" className="text-base font-semibold text-slate-900">
              Dispatch Handover · {booking.invoiceNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dispatch modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-5">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-xs">
            <div className="font-semibold text-slate-900 text-sm">{booking.customerName}</div>
            <div className="text-slate-600">{booking.equipmentNames.join(', ')}</div>
            <div className="font-mono text-slate-500">
              {booking.startDate} → {booking.endDate} · Security Deposit:{' '}
              {formatCurrency(booking.securityDeposit, sym)}
            </div>
          </div>

          <div className="space-y-3 text-sm text-slate-700">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={idVerified}
                onChange={(e) => setIdVerified(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>Original KYC ID proof verified against customer record</span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={accessoriesChecked}
                onChange={(e) => setAccessoriesChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>All controllers, HDMI/power cables, mics, and carry cases sealed</span>
            </label>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={depositCollected}
                onChange={(e) => setDepositCollected(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <span>
                Security deposit ({formatCurrency(booking.securityDeposit, sym)}) collected &amp;
                held
              </span>
            </label>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              Confirm Dispatch
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ReturnInspectionModalProps {
  booking: Booking | null;
  onClose: () => void;
}

export function ReturnInspectionModal({ booking, onClose }: ReturnInspectionModalProps) {
  const { settings, returnBooking } = useRental();
  const sym = settings.currencySymbol;
  const today = getTodayIso();

  const [lateFee, setLateFee] = useState(0);
  const [damageFee, setDamageFee] = useState(0);
  const [extraPayment, setExtraPayment] = useState(0);
  const [accessoriesChecked, setAccessoriesChecked] = useState(true);
  const [returnNotes, setReturnNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!booking) return;
    const overdue = calculateOverdueDays(booking.endDate, today);
    const suggestedLate = overdue * settings.defaultLateFeePerDay;
    const currentBalance = Math.max(0, booking.totalAmount - booking.amountPaid);
    setLateFee(suggestedLate);
    setDamageFee(0);
    setExtraPayment(currentBalance);
    setAccessoriesChecked(true);
    setReturnNotes('');
  }, [booking, settings.defaultLateFeePerDay, today]);

  if (!booking) return null;

  const overdueDays = calculateOverdueDays(booking.endDate, today);
  const extraCharges = Math.max(0, Math.round(lateFee + damageFee));
  const settlement = calculateDepositSettlement(booking.securityDeposit, extraCharges);
  const previousBalance = Math.max(0, booking.totalAmount - booking.amountPaid);

  const handleCompleteReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await returnBooking(booking.id, {
        lateFee,
        damageFee,
        extraPaymentCollected: extraPayment,
        accessoriesChecked,
        returnNotes:
          returnNotes.trim() ||
          `Returned cleanly. Deposit refunded: ${formatCurrency(settlement.depositRefunded, sym)}.`,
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
      aria-labelledby="return-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-slate-900" />
            <h2 id="return-modal-title" className="text-base font-semibold text-slate-900">
              Return Inspection &amp; Deposit Refund · {booking.invoiceNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close return inspection modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCompleteReturn} className="p-6 space-y-5">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm text-slate-900">{booking.customerName}</span>
              {overdueDays > 0 ? (
                <span className="font-semibold text-red-700">{overdueDays} day(s) overdue</span>
              ) : (
                <span className="font-semibold text-emerald-700">Returned on time</span>
              )}
            </div>
            <div className="text-slate-600">{booking.equipmentNames.join(', ')}</div>
            <div className="font-mono text-slate-500">
              Due {booking.endDate} · Security Deposit Held:{' '}
              {formatCurrency(booking.securityDeposit, sym)}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ret-late" className="block text-xs font-medium text-slate-700 mb-1">
                Late Fee ({sym})
              </label>
              <input
                id="ret-late"
                type="number"
                min={0}
                value={lateFee}
                onChange={(e) => setLateFee(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ret-dmg" className="block text-xs font-medium text-slate-700 mb-1">
                Damage / Missing Fee ({sym})
              </label>
              <input
                id="ret-dmg"
                type="number"
                min={0}
                value={damageFee}
                onChange={(e) => setDamageFee(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="ret-bal" className="block text-xs font-medium text-slate-700 mb-1">
                Balance Collected ({sym})
              </label>
              <input
                id="ret-bal"
                type="number"
                min={0}
                value={extraPayment}
                onChange={(e) => setExtraPayment(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
              {previousBalance > 0 && (
                <p className="text-[11px] text-amber-700 mt-1 font-mono">
                  Pending rent: {formatCurrency(previousBalance, sym)}
                </p>
              )}
            </div>
          </div>

          {/* Deposit Refund Summary */}
          <div className="p-4 border border-slate-200 rounded-lg space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Security Deposit Held</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {formatCurrency(booking.securityDeposit, sym)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Deducted for Late / Damage Fees</span>
              <span className="font-mono font-medium text-red-700 tabular-nums">
                -{formatCurrency(settlement.deductedFromDeposit, sym)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-semibold">
              <span className="text-slate-900">Net Deposit Refund to Customer</span>
              <span className="font-mono text-emerald-700 tabular-nums">
                {formatCurrency(settlement.depositRefunded, sym)}
              </span>
            </div>
            {settlement.remainingExtraDue > 0 && (
              <div className="flex justify-between text-red-700 font-medium">
                <span>Additional Charge Beyond Deposit</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(settlement.remainingExtraDue, sym)}
                </span>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={accessoriesChecked}
              onChange={(e) => setAccessoriesChecked(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>All controllers, cables, remotes, and cases inspected and returned</span>
          </label>

          <div>
            <label htmlFor="ret-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Inspection &amp; Refund Notes
            </label>
            <textarea
              id="ret-notes"
              rows={2}
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              placeholder="e.g., Console tested, controllers clean, deposit refunded via UPI."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              Complete Return &amp; Restock
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
