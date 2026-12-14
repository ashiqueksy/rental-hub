import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, UserPlus, X } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { DeliveryMode, IdProofType, PaymentMethod } from '../types/rental';
import {
  addDaysIso,
  calculateBookingTotals,
  calculateRentalDays,
  derivePaymentStatus,
  findConflictingEquipment,
  formatCurrency,
  getTodayIso,
  validateBookingInput,
  validateCustomerInput,
} from '../utils/rentalLogic';

interface BookingModalProps {
  open: boolean;
  preselectedEquipmentId?: string | null;
  preselectedBundleId?: string | null;
  onClose: () => void;
}

export function BookingModal({
  open,
  preselectedEquipmentId,
  preselectedBundleId,
  onClose,
}: BookingModalProps) {
  const { equipment, bundles, customers, bookings, settings, createBooking, addCustomer } =
    useRental();
  const sym = settings.currencySymbol;
  const today = getTodayIso();

  const [customerId, setCustomerId] = useState('');
  const [selectedEqIds, setSelectedEqIds] = useState<string[]>([]);
  const [selectedBundleId, setSelectedBundleId] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addDaysIso(today, 2));
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [manualDiscount, setManualDiscount] = useState(0);
  const [amountPaid, setAmountPaid] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [handoverNow, setHandoverNow] = useState(false);
  const [depositCollected, setDepositCollected] = useState(false);
  const [accessoriesChecked, setAccessoriesChecked] = useState(false);
  const [idVerified, setIdVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Inline quick customer form
  const [showQuickCust, setShowQuickCust] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcIdType, setQcIdType] = useState<IdProofType>('Aadhaar');
  const [qcIdNum, setQcIdNum] = useState('');
  const [qcAddress, setQcAddress] = useState('');
  const [qcErr, setQcErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowQuickCust(false);
    setStartDate(today);
    setEndDate(addDaysIso(today, 2));
    setDeliveryMode('pickup');
    setDeliveryAddress('');
    setManualDiscount(0);
    setAmountPaid(0);
    setHandoverNow(false);
    setDepositCollected(false);
    setAccessoriesChecked(false);
    setIdVerified(false);
    setCustomerId(customers[0]?.id ?? '');

    if (preselectedBundleId) {
      const bnd = bundles.find((b) => b.id === preselectedBundleId);
      setSelectedBundleId(preselectedBundleId);
      setSelectedEqIds(bnd ? bnd.equipmentIds : []);
    } else if (preselectedEquipmentId) {
      setSelectedBundleId('');
      setSelectedEqIds([preselectedEquipmentId]);
    } else {
      setSelectedBundleId('');
      setSelectedEqIds([]);
    }
  }, [open, preselectedEquipmentId, preselectedBundleId, bundles, customers, today]);

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const selectedBundle = bundles.find((b) => b.id === selectedBundleId) ?? null;
  const selectedItems = useMemo(
    () => equipment.filter((e) => selectedEqIds.includes(e.id)),
    [equipment, selectedEqIds],
  );

  const rentalDays = calculateRentalDays(startDate, endDate);
  const deliveryFee = deliveryMode === 'delivery' ? settings.defaultDeliveryFee : 0;

  const pricing = useMemo(
    () =>
      calculateBookingTotals({
        items: selectedItems,
        days: Math.max(1, rentalDays),
        bundle: selectedBundle,
        discountAmount: manualDiscount > 0 ? manualDiscount : undefined,
        deliveryFee,
        taxRatePercent: settings.taxRatePercent,
      }),
    [selectedItems, rentalDays, selectedBundle, manualDiscount, deliveryFee, settings.taxRatePercent],
  );

  const conflicts = useMemo(
    () => findConflictingEquipment(selectedEqIds, startDate, endDate, bookings),
    [selectedEqIds, startDate, endDate, bookings],
  );

  if (!open) return null;

  const handleApplyBundle = (bndId: string) => {
    setSelectedBundleId(bndId);
    if (!bndId) return;
    const bnd = bundles.find((b) => b.id === bndId);
    if (bnd) {
      setSelectedEqIds(bnd.equipmentIds);
      setManualDiscount(0);
    }
  };

  const toggleEquipment = (id: string) => {
    setSelectedBundleId('');
    setSelectedEqIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleQuickCreateCustomer = async () => {
    const err = validateCustomerInput({
      name: qcName,
      phone: qcPhone,
      idProofNumber: qcIdNum,
    });
    if (err) {
      setQcErr(err);
      return;
    }
    setQcErr(null);
    const created = await addCustomer({
      name: qcName.trim(),
      phone: qcPhone.trim(),
      email: '',
      address: qcAddress.trim(),
      idProofType: qcIdType,
      idProofNumber: qcIdNum.trim(),
      kycVerified: true,
      trustStatus: 'standard',
      notes: '',
    });
    setCustomerId(created.id);
    if (created.address && deliveryMode === 'delivery') {
      setDeliveryAddress(created.address);
    }
    setQcName('');
    setQcPhone('');
    setQcIdNum('');
    setQcAddress('');
    setShowQuickCust(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateBookingInput({
      customerId,
      equipmentIds: selectedEqIds,
      startDate,
      endDate,
      deliveryMode,
      deliveryAddress,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }
    if (conflicts.length > 0) {
      setError('Resolve the date scheduling conflict before confirming this booking.');
      return;
    }
    if (!selectedCustomer) {
      setError('Select a valid customer.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const paid = Math.min(pricing.totalAmount, Math.max(0, Math.round(amountPaid)));
      await createBooking({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        equipmentIds: selectedItems.map((i) => i.id),
        equipmentNames: selectedItems.map((i) => i.name),
        bundleName: selectedBundle ? selectedBundle.name : '',
        startDate,
        endDate,
        rentalDays: Math.max(1, rentalDays),
        deliveryMode,
        deliveryAddress: deliveryMode === 'delivery' ? deliveryAddress.trim() : '',
        rentalSubtotal: pricing.rentalSubtotal,
        discountAmount: pricing.discountAmount,
        deliveryFee: pricing.deliveryFee,
        taxAmount: pricing.taxAmount,
        lateFee: 0,
        damageFee: 0,
        totalAmount: pricing.totalAmount,
        amountPaid: paid,
        paymentMethod,
        paymentStatus: derivePaymentStatus(pricing.totalAmount, paid),
        securityDeposit: pricing.securityDeposit,
        depositStatus: depositCollected ? 'held' : 'pending',
        depositRefunded: 0,
        status: handoverNow ? 'active' : 'reserved',
        accessoriesChecked,
        idVerifiedAtHandover: idVerified,
        returnNotes: '',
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
      aria-labelledby="new-booking-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <div>
            <h2 id="new-booking-title" className="text-base font-semibold text-slate-900">
              Create Rental Booking
            </h2>
            <p className="text-xs text-slate-500">
              Live conflict detection, tiered pricing, and refundable deposit calculation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form Column */}
          <div className="lg:col-span-7 space-y-5">
            {error && (
              <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Customer Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="bk-customer" className="text-xs font-medium text-slate-700">
                  Customer *
                </label>
                <button
                  type="button"
                  onClick={() => setShowQuickCust((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showQuickCust ? 'Cancel New Customer' : 'Quick Add Customer'}
                </button>
              </div>

              {!showQuickCust ? (
                <select
                  id="bk-customer"
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    const c = customers.find((x) => x.id === e.target.value);
                    if (c && deliveryMode === 'delivery' && !deliveryAddress) {
                      setDeliveryAddress(c.address);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone}) {c.kycVerified ? '— KYC Verified' : '— KYC Pending'}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  {qcErr && <p className="text-xs text-red-700 font-medium">{qcErr}</p>}
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={qcName}
                      onChange={(e) => setQcName(e.target.value)}
                      placeholder="Full name *"
                      aria-label="New customer full name"
                      className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={qcPhone}
                      onChange={(e) => setQcPhone(e.target.value)}
                      placeholder="Phone (+91...) *"
                      aria-label="New customer phone"
                      className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={qcIdType}
                      onChange={(e) => setQcIdType(e.target.value as IdProofType)}
                      aria-label="New customer ID type"
                      className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="Aadhaar">Aadhaar</option>
                      <option value="Driving License">Driving License</option>
                      <option value="Passport">Passport</option>
                      <option value="Voter ID">Voter ID</option>
                    </select>
                    <input
                      type="text"
                      value={qcIdNum}
                      onChange={(e) => setQcIdNum(e.target.value)}
                      placeholder="ID Proof Number *"
                      aria-label="New customer ID proof number"
                      className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <input
                    type="text"
                    value={qcAddress}
                    onChange={(e) => setQcAddress(e.target.value)}
                    placeholder="Delivery address (optional)"
                    aria-label="New customer address"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => void handleQuickCreateCustomer()}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                  >
                    Save &amp; Select Customer
                  </button>
                </div>
              )}
            </div>

            {/* Rental Dates */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="bk-start" className="block text-xs font-medium text-slate-700 mb-1">
                  Start Date *
                </label>
                <input
                  id="bk-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="bk-end" className="block text-xs font-medium text-slate-700 mb-1">
                  Return Date *
                </label>
                <input
                  id="bk-end"
                  type="date"
                  required
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {/* Optional Combo Package Picker */}
            {bundles.length > 0 && (
              <div>
                <label htmlFor="bk-bundle" className="block text-xs font-medium text-slate-700 mb-1">
                  Apply Combo Package (Optional)
                </label>
                <select
                  id="bk-bundle"
                  value={selectedBundleId}
                  onChange={(e) => handleApplyBundle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Custom equipment selection</option>
                  {bundles.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} — Save {b.discountPercent}% ({formatCurrency(b.bundleDailyRate, sym)}/d)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Equipment Checklist */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  Select Equipment ({selectedEqIds.length} chosen)
                </span>
                <span className="text-slate-500">
                  {rentalDays >= 7
                    ? 'Weekly tier active'
                    : rentalDays >= 3
                      ? '3-day weekend tier active'
                      : 'Daily rate active'}
                </span>
              </div>

              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-52 overflow-y-auto">
                {equipment.map((unit) => {
                  const checked = selectedEqIds.includes(unit.id);
                  const unitConflict = conflicts.find((c) => c.equipmentId === unit.id);
                  const isMaintenance = unit.status === 'maintenance';
                  return (
                    <label
                      key={unit.id}
                      className={`flex items-center justify-between px-3 py-2.5 text-xs ${
                        isMaintenance ? 'opacity-50 cursor-not-allowed bg-slate-50' : 'hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          disabled={isMaintenance}
                          checked={checked}
                          onChange={() => toggleEquipment(unit.id)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{unit.name}</div>
                          <div className="text-slate-500 font-mono">
                            {unit.assetTag} · {unit.category}
                            {isMaintenance ? ' · In Maintenance' : ''}
                            {unitConflict ? ` · Conflict (${unitConflict.invoiceNumber})` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono font-medium text-slate-800 shrink-0 ml-2">
                        {formatCurrency(unit.dailyRate, sym)}/d
                      </span>
                    </label>
                  );
                })}
              </div>

              {conflicts.length > 0 && (
                <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg space-y-1">
                  <div className="font-semibold">Date Overlap Detected</div>
                  {conflicts.map((c) => (
                    <div key={`${c.equipmentId}-${c.bookingId}`}>
                      Already booked on {c.invoiceNumber} ({c.customerName}) from {c.startDate} to{' '}
                      {c.endDate}. Choose another unit or different dates.
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Delivery Mode */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('pickup')}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    deliveryMode === 'pickup'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Store Self-Pickup ({sym}0)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeliveryMode('delivery');
                    if (selectedCustomer && !deliveryAddress) {
                      setDeliveryAddress(selectedCustomer.address);
                    }
                  }}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    deliveryMode === 'delivery'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  Doorstep Delivery (+{formatCurrency(settings.defaultDeliveryFee, sym)})
                </button>
              </div>

              {deliveryMode === 'delivery' && (
                <div>
                  <label htmlFor="bk-addr" className="block text-xs font-medium text-slate-700 mb-1">
                    Delivery Address *
                  </label>
                  <input
                    id="bk-addr"
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Flat / Street / Landmark"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right Summary & Settlement Column */}
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Rental Quote ({Math.max(1, rentalDays)} day{rentalDays > 1 ? 's' : ''})
              </h3>

              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Equipment Rental</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrency(pricing.rentalSubtotal, sym)}
                  </dd>
                </div>
                {pricing.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Discount</dt>
                    <dd className="font-mono font-medium tabular-nums">
                      -{formatCurrency(pricing.discountAmount, sym)}
                    </dd>
                  </div>
                )}
                {pricing.deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Delivery &amp; Setup</dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(pricing.deliveryFee, sym)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-slate-600">GST / Tax ({settings.taxRatePercent}%)</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrency(pricing.taxAmount, sym)}
                  </dd>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-slate-200 text-sm font-semibold text-slate-900">
                  <dt>Total Payable</dt>
                  <dd className="font-mono tabular-nums">
                    {formatCurrency(pricing.totalAmount, sym)}
                  </dd>
                </div>
                <div className="flex justify-between pt-1 text-xs text-blue-700 font-medium">
                  <dt>Refundable Security Deposit</dt>
                  <dd className="font-mono tabular-nums">
                    {formatCurrency(pricing.securityDeposit, sym)}
                  </dd>
                </div>
              </dl>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-200">
                <div>
                  <label htmlFor="bk-disc" className="block text-xs font-medium text-slate-700 mb-1">
                    Manual Discount ({sym})
                  </label>
                  <input
                    id="bk-disc"
                    type="number"
                    min={0}
                    value={manualDiscount}
                    onChange={(e) => setManualDiscount(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="bk-paym" className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    id="bk-paym"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="bk-paid" className="text-xs font-medium text-slate-700">
                    Advance / Payment Collected ({sym})
                  </label>
                  <button
                    type="button"
                    onClick={() => setAmountPaid(pricing.totalAmount)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    Mark Full Paid
                  </button>
                </div>
                <input
                  id="bk-paid"
                  type="number"
                  min={0}
                  max={pricing.totalAmount}
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>

              {/* Handover Checklist */}
              <div className="space-y-2 pt-3 border-t border-slate-200 text-xs text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={handoverNow}
                    onChange={(e) => setHandoverNow(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-medium text-slate-900">Handover immediately (mark Active)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={depositCollected}
                    onChange={(e) => setDepositCollected(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Security deposit collected ({formatCurrency(pricing.securityDeposit, sym)})</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accessoriesChecked}
                    onChange={(e) => setAccessoriesChecked(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Controllers, cables &amp; accessories verified</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={idVerified}
                    onChange={(e) => setIdVerified(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Original KYC ID verified</span>
                </label>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || conflicts.length > 0}
                className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                {handoverNow ? 'Confirm & Dispatch' : 'Confirm Booking'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
