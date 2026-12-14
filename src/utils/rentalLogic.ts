import type {
  Booking,
  BusinessSettings,
  EquipmentCategory,
  EquipmentItem,
  EquipmentStatus,
  MaintenanceTicket,
  PaymentReceipt,
  PaymentStatus,
  RentalBundle,
} from '../types/rental';

export const CATEGORY_LIST: EquipmentCategory[] = [
  'PS5',
  'VR',
  'Projector',
  'Speaker',
  'Accessory',
];

export function getTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function calculateRentalDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

/**
 * Tiered pricing calculator:
 * - >= 7 days: uses weeklyRate prorated by weeks + remaining days
 * - 3 to 6 days: uses weekendRate (3-day package rate) + remaining days
 * - 1 to 2 days: uses dailyRate * days
 */
export function calculateEquipmentRentalPrice(
  item: Pick<EquipmentItem, 'dailyRate' | 'weekendRate' | 'weeklyRate'>,
  days: number,
): number {
  if (days <= 0) return 0;
  if (days >= 7 && item.weeklyRate > 0) {
    const fullWeeks = Math.floor(days / 7);
    const remDays = days % 7;
    const remCost =
      remDays >= 3 && item.weekendRate > 0
        ? item.weekendRate + (remDays - 3) * item.dailyRate
        : remDays * item.dailyRate;
    return Math.round(fullWeeks * item.weeklyRate + remCost);
  }
  if (days >= 3 && item.weekendRate > 0) {
    const extraDays = days - 3;
    return Math.round(item.weekendRate + extraDays * item.dailyRate);
  }
  return Math.round(days * item.dailyRate);
}

export interface BookingPricingInput {
  items: Pick<EquipmentItem, 'dailyRate' | 'weekendRate' | 'weeklyRate' | 'securityDeposit'>[];
  days: number;
  bundle?: Pick<RentalBundle, 'bundleDailyRate' | 'bundleDeposit' | 'discountPercent'> | null;
  discountAmount?: number;
  deliveryFee?: number;
  taxRatePercent: number;
  lateFee?: number;
  damageFee?: number;
}

export interface BookingPricingResult {
  rentalSubtotal: number;
  discountAmount: number;
  deliveryFee: number;
  taxAmount: number;
  lateFee: number;
  damageFee: number;
  totalAmount: number;
  securityDeposit: number;
}

export function calculateBookingTotals(input: BookingPricingInput): BookingPricingResult {
  const days = Math.max(1, input.days);
  const rawSubtotal = input.items.reduce(
    (sum, item) => sum + calculateEquipmentRentalPrice(item, days),
    0,
  );
  const rawDeposit = input.items.reduce((sum, item) => sum + item.securityDeposit, 0);

  let discountAmount = Math.max(0, Math.round(input.discountAmount ?? 0));
  let securityDeposit = Math.round(rawDeposit);

  if (input.bundle) {
    const bundleDiscount = Math.round(rawSubtotal * (input.bundle.discountPercent / 100));
    if (discountAmount === 0) {
      discountAmount = bundleDiscount;
    }
    if (input.bundle.bundleDeposit > 0) {
      securityDeposit = Math.round(input.bundle.bundleDeposit);
    }
  }

  discountAmount = Math.min(discountAmount, rawSubtotal);
  const deliveryFee = Math.max(0, Math.round(input.deliveryFee ?? 0));
  const lateFee = Math.max(0, Math.round(input.lateFee ?? 0));
  const damageFee = Math.max(0, Math.round(input.damageFee ?? 0));

  const taxableBase = Math.max(0, rawSubtotal - discountAmount + deliveryFee);
  const taxAmount = Math.round((taxableBase * Math.max(0, input.taxRatePercent)) / 100);
  const totalAmount = taxableBase + taxAmount + lateFee + damageFee;

  return {
    rentalSubtotal: rawSubtotal,
    discountAmount,
    deliveryFee,
    taxAmount,
    lateFee,
    damageFee,
    totalAmount,
    securityDeposit,
  };
}

export function derivePaymentStatus(totalAmount: number, amountPaid: number): PaymentStatus {
  if (amountPaid <= 0) return 'unpaid';
  if (amountPaid >= totalAmount) return 'paid';
  return 'partial';
}

export function calculateDepositSettlement(
  securityDeposit: number,
  extraCharges: number,
): {
  depositRefunded: number;
  deductedFromDeposit: number;
  remainingExtraDue: number;
  depositStatus: 'refunded' | 'partial_deducted';
} {
  const safeDeposit = Math.max(0, Math.round(securityDeposit));
  const safeExtra = Math.max(0, Math.round(extraCharges));
  const deductedFromDeposit = Math.min(safeDeposit, safeExtra);
  const depositRefunded = safeDeposit - deductedFromDeposit;
  const remainingExtraDue = Math.max(0, safeExtra - safeDeposit);
  const depositStatus = deductedFromDeposit > 0 ? 'partial_deducted' : 'refunded';
  return {
    depositRefunded,
    deductedFromDeposit,
    remainingExtraDue,
    depositStatus,
  };
}

export function datesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  if (!startA || !endA || !startB || !endB) return false;
  return startA <= endB && startB <= endA;
}

export interface ConflictDetail {
  equipmentId: string;
  bookingId: string;
  invoiceNumber: string;
  customerName: string;
  startDate: string;
  endDate: string;
}

export function findConflictingEquipment(
  equipmentIds: string[],
  startDate: string,
  endDate: string,
  bookings: Booking[],
  excludeBookingId?: string,
): ConflictDetail[] {
  const conflicts: ConflictDetail[] = [];
  if (!startDate || !endDate || equipmentIds.length === 0) return conflicts;

  for (const booking of bookings) {
    if (booking.id === excludeBookingId) continue;
    if (booking.status === 'returned' || booking.status === 'cancelled') continue;
    if (!datesOverlap(startDate, endDate, booking.startDate, booking.endDate)) continue;

    for (const eqId of equipmentIds) {
      if (booking.equipmentIds.includes(eqId)) {
        conflicts.push({
          equipmentId: eqId,
          bookingId: booking.id,
          invoiceNumber: booking.invoiceNumber,
          customerName: booking.customerName,
          startDate: booking.startDate,
          endDate: booking.endDate,
        });
      }
    }
  }
  return conflicts;
}

export function calculateOverdueDays(endDate: string, todayIso: string): number {
  if (!endDate || !todayIso || todayIso <= endDate) return 0;
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(endMs) || Number.isNaN(todayMs)) return 0;
  return Math.max(0, Math.round((todayMs - endMs) / (1000 * 60 * 60 * 24)));
}

export function isBookingOverdue(booking: Booking, todayIso: string): boolean {
  return booking.status === 'active' && calculateOverdueDays(booking.endDate, todayIso) > 0;
}

/**
 * Deterministic multi-booking equipment status derivation:
 * 1. Open maintenance ticket (or explicit maintenance status) -> 'maintenance'
 * 2. Any active booking including this unit -> 'rented'
 * 3. Any reserved booking starting today or earlier -> 'reserved'
 *    (Future reservations for later dates stay on the calendar & block conflicts without
 *     prematurely locking today's availability badge.)
 * 4. Otherwise -> 'available'
 */
export function deriveEquipmentStatus(
  unit: Pick<EquipmentItem, 'id' | 'status'>,
  bookings: Booking[],
  maintenance: MaintenanceTicket[],
  todayIso: string,
  options?: { ignoreUnitMaintenanceFlag?: boolean },
): EquipmentStatus {
  const hasOpenTicket = maintenance.some(
    (m) => m.equipmentId === unit.id && m.status !== 'resolved',
  );
  if (hasOpenTicket || (!options?.ignoreUnitMaintenanceFlag && unit.status === 'maintenance')) {
    return 'maintenance';
  }

  const hasActiveBooking = bookings.some(
    (b) => b.status === 'active' && b.equipmentIds.includes(unit.id),
  );
  if (hasActiveBooking) {
    return 'rented';
  }

  const hasCurrentReservation = bookings.some(
    (b) =>
      b.status === 'reserved' &&
      b.equipmentIds.includes(unit.id) &&
      b.startDate <= todayIso &&
      b.endDate >= todayIso,
  );
  if (hasCurrentReservation) {
    return 'reserved';
  }

  return 'available';
}

export interface EffectiveBookingFinancials {
  amountPaid: number;
  settlementPaid: number;
  balance: number;
  paymentStatus: PaymentStatus;
}

export function getEffectiveBookingFinancials(
  booking: Pick<Booking, 'id' | 'totalAmount' | 'amountPaid'>,
  payments: PaymentReceipt[] = [],
): EffectiveBookingFinancials {
  const settlementPaid = payments
    .filter((p) => p.bookingId === booking.id)
    .reduce((sum, p) => sum + Math.max(0, Math.round(p.amount)), 0);
  const amountPaid = Math.min(booking.totalAmount, booking.amountPaid + settlementPaid);
  const balance = Math.max(0, booking.totalAmount - amountPaid);
  const paymentStatus = derivePaymentStatus(booking.totalAmount, amountPaid);
  return {
    amountPaid,
    settlementPaid,
    balance,
    paymentStatus,
  };
}

export interface CategoryMetric {
  category: EquipmentCategory;
  totalUnits: number;
  availableUnits: number;
  rentedOrReservedUnits: number;
  maintenanceUnits: number;
  utilizationPercent: number;
  revenue: number;
}

export interface DashboardMetrics {
  activeRentals: number;
  reservedBookings: number;
  overdueCount: number;
  dueTodayCount: number;
  pickupsTodayCount: number;
  totalRevenueCollected: number;
  pendingReceivables: number;
  depositsHeld: number;
  maintenanceOpenCount: number;
  maintenanceCostTotal: number;
  fleetUtilizationPercent: number;
  categoryMetrics: CategoryMetric[];
}

export function computeDashboardMetrics(
  equipment: EquipmentItem[],
  bookings: Booking[],
  maintenance: MaintenanceTicket[],
  todayIso: string,
  payments: PaymentReceipt[] = [],
): DashboardMetrics {
  const activeBookings = bookings.filter((b) => b.status === 'active');
  const reservedBookings = bookings.filter((b) => b.status === 'reserved');
  const overdueCount = activeBookings.filter((b) => isBookingOverdue(b, todayIso)).length;
  const dueTodayCount = activeBookings.filter((b) => b.endDate === todayIso).length;
  const pickupsTodayCount = reservedBookings.filter((b) => b.startDate === todayIso).length;

  const nonCancelled = bookings.filter((b) => b.status !== 'cancelled');
  let totalRevenueCollected = 0;
  let pendingReceivables = 0;

  const eqMap = new Map(equipment.map((e) => [e.id, e]));
  const revenueByCategory = new Map<EquipmentCategory, number>();
  for (const cat of CATEGORY_LIST) revenueByCategory.set(cat, 0);

  for (const booking of nonCancelled) {
    const fin = getEffectiveBookingFinancials(booking, payments);
    totalRevenueCollected += fin.amountPaid;
    pendingReceivables += fin.balance;
    if (booking.equipmentIds.length === 0) continue;
    const share = fin.amountPaid / booking.equipmentIds.length;
    for (const eqId of booking.equipmentIds) {
      const unit = eqMap.get(eqId);
      if (unit) {
        revenueByCategory.set(unit.category, (revenueByCategory.get(unit.category) ?? 0) + share);
      }
    }
  }

  const depositsHeld = bookings
    .filter((b) => b.depositStatus === 'held')
    .reduce((sum, b) => sum + b.securityDeposit, 0);

  const maintenanceOpenCount = maintenance.filter((m) => m.status !== 'resolved').length;
  const maintenanceCostTotal = maintenance.reduce((sum, m) => sum + m.estimatedCost, 0);

  const activeUnits = equipment.filter((e) => e.status === 'rented' || e.status === 'reserved').length;
  const fleetUtilizationPercent =
    equipment.length > 0 ? Math.round((activeUnits / equipment.length) * 100) : 0;

  const categoryMetrics: CategoryMetric[] = CATEGORY_LIST.map((category) => {
    const units = equipment.filter((e) => e.category === category);
    const totalUnits = units.length;
    const availableUnits = units.filter((e) => e.status === 'available').length;
    const rentedOrReservedUnits = units.filter(
      (e) => e.status === 'rented' || e.status === 'reserved',
    ).length;
    const maintenanceUnits = units.filter((e) => e.status === 'maintenance').length;
    const utilizationPercent =
      totalUnits > 0 ? Math.round((rentedOrReservedUnits / totalUnits) * 100) : 0;

    return {
      category,
      totalUnits,
      availableUnits,
      rentedOrReservedUnits,
      maintenanceUnits,
      utilizationPercent,
      revenue: Math.round(revenueByCategory.get(category) ?? 0),
    };
  });

  return {
    activeRentals: activeBookings.length,
    reservedBookings: reservedBookings.length,
    overdueCount,
    dueTodayCount,
    pickupsTodayCount,
    totalRevenueCollected,
    pendingReceivables,
    depositsHeld,
    maintenanceOpenCount,
    maintenanceCostTotal,
    fleetUtilizationPercent,
    categoryMetrics,
  };
}

export function formatCurrency(amount: number, symbol: string = '₹'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${symbol}${safe.toLocaleString('en-IN')}`;
}

/**
 * Monotonic collision-free invoice number generator.
 * Accepts either an array of existing invoice numbers (preferred) or a legacy count.
 */
export function generateInvoiceNumber(
  existingInvoicesOrCount: string[] | number,
  now: Date = new Date(),
): string {
  const yr = String(now.getFullYear()).slice(-2);
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `GV-${yr}${mo}-`;

  if (typeof existingInvoicesOrCount === 'number') {
    const seq = String(existingInvoicesOrCount + 101).padStart(4, '0');
    return `${prefix}${seq}`;
  }

  let maxSeq = 100;
  for (const inv of existingInvoicesOrCount) {
    const match = inv.match(/-(\d+)$/);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(4, '0');
  return `${prefix}${nextSeq}`;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    digits = `91${digits}`;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = `91${digits.slice(1)}`;
  }
  const encoded = encodeURIComponent(message);
  return digits.length >= 10
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function formatWhatsAppMessage(
  booking: Booking,
  settings: BusinessSettings,
  mode: 'receipt' | 'reminder' = 'receipt',
  payments: PaymentReceipt[] = [],
): string {
  const sym = settings.currencySymbol || '₹';
  const fin = getEffectiveBookingFinancials(booking, payments);
  const itemsText = booking.equipmentNames.join(', ');

  if (mode === 'reminder') {
    return [
      `Hello ${booking.customerName},`,
      `Friendly reminder from ${settings.businessName}: your rental (${booking.invoiceNumber}) for ${itemsText} is due for return on ${booking.endDate}.`,
      fin.balance > 0 ? `Balance Due: ${formatCurrency(fin.balance, sym)}` : `Payment Status: Settled`,
      `Refundable Deposit Held: ${formatCurrency(booking.securityDeposit, sym)}`,
      `Please reply to schedule drop-off or extension. Contact: ${settings.phone}`,
    ].join('\n');
  }

  return [
    `${settings.businessName} — Rental Confirmation (${booking.invoiceNumber})`,
    `Customer: ${booking.customerName} (${booking.customerPhone})`,
    `Gear: ${itemsText}`,
    `Dates: ${booking.startDate} to ${booking.endDate} (${booking.rentalDays} day${booking.rentalDays > 1 ? 's' : ''})`,
    `Total Rental: ${formatCurrency(booking.totalAmount, sym)} | Paid: ${formatCurrency(fin.amountPaid, sym)} | Balance: ${formatCurrency(fin.balance, sym)}`,
    `Refundable Security Deposit: ${formatCurrency(booking.securityDeposit, sym)}`,
    settings.whatsappTemplate || 'Thank you for renting with us!',
  ].join('\n');
}

// -----------------------------------------------------------------------------
// Form Validators (Synchronized with firebase-blueprint.json boundaries)
// -----------------------------------------------------------------------------

export function validateEquipmentInput(input: {
  assetTag: string;
  name: string;
  model: string;
  serialNumber: string;
  dailyRate: number;
  weekendRate: number;
  weeklyRate: number;
  securityDeposit: number;
}): string | null {
  if (input.assetTag.trim().length < 2 || input.assetTag.trim().length > 32) {
    return 'Asset tag must be between 2 and 32 characters.';
  }
  if (input.name.trim().length < 2 || input.name.trim().length > 120) {
    return 'Equipment name must be between 2 and 120 characters.';
  }
  if (input.model.trim().length < 1 || input.model.trim().length > 100) {
    return 'Model is required (max 100 characters).';
  }
  if (input.serialNumber.trim().length < 2 || input.serialNumber.trim().length > 64) {
    return 'Serial number must be between 2 and 64 characters.';
  }
  if (input.dailyRate <= 0 || !Number.isFinite(input.dailyRate)) {
    return 'Daily rate must be greater than 0.';
  }
  if (input.weekendRate < 0 || input.weeklyRate < 0 || input.securityDeposit < 0) {
    return 'Rates and security deposit cannot be negative.';
  }
  return null;
}

export function validateCustomerInput(input: {
  name: string;
  phone: string;
  idProofNumber: string;
}): string | null {
  if (input.name.trim().length < 2 || input.name.trim().length > 100) {
    return 'Customer name must be between 2 and 100 characters.';
  }
  if (input.phone.trim().length < 7 || input.phone.trim().length > 24) {
    return 'Enter a valid phone number (7–24 characters).';
  }
  if (input.idProofNumber.trim().length < 4 || input.idProofNumber.trim().length > 40) {
    return 'ID proof number must be between 4 and 40 characters for KYC.';
  }
  return null;
}

export function validateBookingInput(input: {
  customerId: string;
  equipmentIds: string[];
  startDate: string;
  endDate: string;
  deliveryMode: 'pickup' | 'delivery';
  deliveryAddress: string;
}): string | null {
  if (!input.customerId) return 'Select a customer for this booking.';
  if (input.equipmentIds.length === 0) return 'Select at least one piece of equipment or bundle.';
  if (input.equipmentIds.length > 12) return 'A single booking can include up to 12 items.';
  if (!input.startDate || !input.endDate) return 'Start date and end date are required.';
  if (input.endDate < input.startDate) return 'End date cannot be earlier than start date.';
  if (input.deliveryMode === 'delivery' && input.deliveryAddress.trim().length < 5) {
    return 'Enter a delivery address when delivery mode is selected.';
  }
  return null;
}

export function validateMaintenanceInput(input: {
  equipmentId: string;
  issueTitle: string;
  estimatedCost: number;
}): string | null {
  if (!input.equipmentId) return 'Select the equipment unit that requires service.';
  if (input.issueTitle.trim().length < 2 || input.issueTitle.trim().length > 120) {
    return 'Issue title must be between 2 and 120 characters.';
  }
  if (input.estimatedCost < 0 || !Number.isFinite(input.estimatedCost)) {
    return 'Estimated cost cannot be negative.';
  }
  return null;
}
