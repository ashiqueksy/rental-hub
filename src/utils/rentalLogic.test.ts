import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppUrl,
  calculateBookingTotals,
  calculateDepositSettlement,
  calculateEquipmentRentalPrice,
  calculateOverdueDays,
  calculateRentalDays,
  computeDashboardMetrics,
  deriveEquipmentStatus,
  derivePaymentStatus,
  findConflictingEquipment,
  formatWhatsAppMessage,
  generateInvoiceNumber,
  getEffectiveBookingFinancials,
  validateBookingInput,
  validateCustomerInput,
  validateEquipmentInput,
} from './rentalLogic';
import type {
  Booking,
  BusinessSettings,
  EquipmentItem,
  MaintenanceTicket,
  PaymentReceipt,
} from '../types/rental';

const samplePs5: EquipmentItem = {
  id: 'eq_ps5_1',
  ownerId: 'owner_1',
  assetTag: 'PS5-001',
  name: 'PlayStation 5 Slim Disc',
  category: 'PS5',
  model: 'CFI-2000A01',
  serialNumber: 'SN-PS5-8821',
  dailyRate: 1200,
  weekendRate: 3000,
  weeklyRate: 6200,
  securityDeposit: 5000,
  status: 'available',
  condition: 'excellent',
  accessories: ['2x DualSense Controllers', 'HDMI 2.1 Cable', 'Power Cord'],
  imageUrl: '',
  notes: '',
  totalRentals: 14,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const sampleProjector: EquipmentItem = {
  ...samplePs5,
  id: 'eq_proj_1',
  assetTag: 'PRJ-001',
  name: 'BenQ X3000i 4K Gaming Projector',
  category: 'Projector',
  dailyRate: 1800,
  weekendRate: 4600,
  weeklyRate: 9500,
  securityDeposit: 6000,
  status: 'rented',
};

test('calculateRentalDays counts inclusive days and rejects reversed ranges', () => {
  assert.equal(calculateRentalDays('2026-12-02', '2026-12-02'), 1);
  assert.equal(calculateRentalDays('2026-12-02', '2026-12-04'), 3);
  assert.equal(calculateRentalDays('2026-12-05', '2026-12-02'), 0);
});

test('calculateEquipmentRentalPrice applies daily, 3-day weekend, and weekly tiers', () => {
  assert.equal(calculateEquipmentRentalPrice(samplePs5, 1), 1200);
  assert.equal(calculateEquipmentRentalPrice(samplePs5, 2), 2400);
  assert.equal(calculateEquipmentRentalPrice(samplePs5, 3), 3000);
  assert.equal(calculateEquipmentRentalPrice(samplePs5, 4), 4200);
  assert.equal(calculateEquipmentRentalPrice(samplePs5, 7), 6200);
  assert.equal(calculateEquipmentRentalPrice(samplePs5, 10), 9200); // 6200 + 3000
});

test('calculateBookingTotals calculates bundle discount, delivery, GST tax, and deposit', () => {
  const totals = calculateBookingTotals({
    items: [samplePs5, sampleProjector],
    days: 3,
    bundle: { bundleDailyRate: 2600, bundleDeposit: 9000, discountPercent: 10 },
    deliveryFee: 300,
    taxRatePercent: 18,
  });

  // Subtotal: 3000 + 4600 = 7600
  // 10% bundle discount = 760
  // Taxable = 7600 - 760 + 300 = 7140
  // 18% GST = Math.round(1285.2) = 1285
  // Total = 8425, Deposit overridden by bundleDeposit = 9000
  assert.equal(totals.rentalSubtotal, 7600);
  assert.equal(totals.discountAmount, 760);
  assert.equal(totals.taxAmount, 1285);
  assert.equal(totals.totalAmount, 8425);
  assert.equal(totals.securityDeposit, 9000);
});

test('calculateDepositSettlement deducts late and damage charges accurately', () => {
  const clean = calculateDepositSettlement(5000, 0);
  assert.equal(clean.depositRefunded, 5000);
  assert.equal(clean.depositStatus, 'refunded');

  const partial = calculateDepositSettlement(5000, 1500);
  assert.equal(partial.depositRefunded, 3500);
  assert.equal(partial.deductedFromDeposit, 1500);
  assert.equal(partial.remainingExtraDue, 0);
  assert.equal(partial.depositStatus, 'partial_deducted');

  const exceeded = calculateDepositSettlement(5000, 7200);
  assert.equal(exceeded.depositRefunded, 0);
  assert.equal(exceeded.deductedFromDeposit, 5000);
  assert.equal(exceeded.remainingExtraDue, 2200);
});

test('findConflictingEquipment detects overlapping active/reserved bookings and ignores returned/cancelled', () => {
  const bookings: Booking[] = [
    {
      id: 'bk_1',
      ownerId: 'owner_1',
      invoiceNumber: 'GV-2612-0101',
      customerId: 'cust_1',
      customerName: 'Arjun Nair',
      customerPhone: '+91 98470 11223',
      equipmentIds: ['eq_ps5_1'],
      equipmentNames: ['PlayStation 5 Slim Disc'],
      bundleName: '',
      startDate: '2026-12-04',
      endDate: '2026-12-06',
      rentalDays: 3,
      deliveryMode: 'pickup',
      deliveryAddress: '',
      rentalSubtotal: 3000,
      discountAmount: 0,
      deliveryFee: 0,
      taxAmount: 540,
      lateFee: 0,
      damageFee: 0,
      totalAmount: 3540,
      amountPaid: 3540,
      paymentMethod: 'UPI',
      paymentStatus: 'paid',
      securityDeposit: 5000,
      depositStatus: 'held',
      depositRefunded: 0,
      status: 'active',
      accessoriesChecked: true,
      idVerifiedAtHandover: true,
      returnNotes: '',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'bk_2',
      ownerId: 'owner_1',
      invoiceNumber: 'GV-2612-0102',
      customerId: 'cust_2',
      customerName: 'Sneha Menon',
      customerPhone: '+91 98470 33445',
      equipmentIds: ['eq_ps5_1'],
      equipmentNames: ['PlayStation 5 Slim Disc'],
      bundleName: '',
      startDate: '2026-12-07',
      endDate: '2026-12-09',
      rentalDays: 3,
      deliveryMode: 'pickup',
      deliveryAddress: '',
      rentalSubtotal: 3000,
      discountAmount: 0,
      deliveryFee: 0,
      taxAmount: 540,
      lateFee: 0,
      damageFee: 0,
      totalAmount: 3540,
      amountPaid: 0,
      paymentMethod: 'Cash',
      paymentStatus: 'unpaid',
      securityDeposit: 5000,
      depositStatus: 'refunded',
      depositRefunded: 5000,
      status: 'cancelled',
      accessoriesChecked: false,
      idVerifiedAtHandover: false,
      returnNotes: '',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  // Overlaps bk_1
  const overlap = findConflictingEquipment(['eq_ps5_1'], '2026-12-05', '2026-12-07', bookings);
  assert.equal(overlap.length, 1);
  assert.equal(overlap[0].invoiceNumber, 'GV-2612-0101');

  // Overlaps only cancelled bk_2 -> no conflict
  const noConflict = findConflictingEquipment(['eq_ps5_1'], '2026-12-07', '2026-12-08', bookings);
  assert.equal(noConflict.length, 0);
});

test('computeDashboardMetrics aggregates active rentals, overdue items, deposits, and utilization', () => {
  const bookings: Booking[] = [
    {
      id: 'bk_active_overdue',
      ownerId: 'owner_1',
      invoiceNumber: 'GV-2611-0098',
      customerId: 'cust_1',
      customerName: 'Rahul Varma',
      customerPhone: '+91 98950 10001',
      equipmentIds: ['eq_proj_1'],
      equipmentNames: ['BenQ X3000i 4K Gaming Projector'],
      bundleName: '',
      startDate: '2026-11-28',
      endDate: '2026-11-30',
      rentalDays: 3,
      deliveryMode: 'delivery',
      deliveryAddress: 'Kochi',
      rentalSubtotal: 4600,
      discountAmount: 0,
      deliveryFee: 300,
      taxAmount: 882,
      lateFee: 0,
      damageFee: 0,
      totalAmount: 5782,
      amountPaid: 3000,
      paymentMethod: 'UPI',
      paymentStatus: 'partial',
      securityDeposit: 6000,
      depositStatus: 'held',
      depositRefunded: 0,
      status: 'active',
      accessoriesChecked: true,
      idVerifiedAtHandover: true,
      returnNotes: '',
      createdAt: '2026-11-28T00:00:00Z',
      updatedAt: '2026-11-28T00:00:00Z',
    },
  ];
  const tickets: MaintenanceTicket[] = [
    {
      id: 'mt_1',
      ownerId: 'owner_1',
      equipmentId: 'eq_ps5_1',
      equipmentName: 'PlayStation 5 Slim Disc',
      issueTitle: 'Controller drift calibration',
      description: 'Right analog stick calibration',
      priority: 'medium',
      status: 'open',
      estimatedCost: 450,
      reportedDate: '2026-12-01',
      resolvedDate: '',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  assert.equal(calculateOverdueDays('2026-11-30', '2026-12-02'), 2);
  const metrics = computeDashboardMetrics([samplePs5, sampleProjector], bookings, tickets, '2026-12-02');
  assert.equal(metrics.activeRentals, 1);
  assert.equal(metrics.overdueCount, 1);
  assert.equal(metrics.depositsHeld, 6000);
  assert.equal(metrics.totalRevenueCollected, 3000);
  assert.equal(metrics.pendingReceivables, 2782);
  assert.equal(metrics.fleetUtilizationPercent, 50);
  assert.equal(metrics.maintenanceOpenCount, 1);
  assert.equal(derivePaymentStatus(5782, 3000), 'partial');
});

test('form validators reject invalid or incomplete inputs and formatWhatsAppMessage includes totals', () => {
  assert.ok(
    validateEquipmentInput({
      assetTag: '',
      name: 'PS5',
      model: 'CFI',
      serialNumber: '1234',
      dailyRate: 1000,
      weekendRate: 2500,
      weeklyRate: 5000,
      securityDeposit: 4000,
    }),
  );
  assert.ok(validateCustomerInput({ name: 'A', phone: '123', idProofNumber: '12' }));
  assert.ok(
    validateBookingInput({
      customerId: 'c1',
      equipmentIds: ['eq1'],
      startDate: '2026-12-05',
      endDate: '2026-12-02',
      deliveryMode: 'pickup',
      deliveryAddress: '',
    }),
  );

  const settings: BusinessSettings = {
    ownerId: 'owner_1',
    businessName: 'Kochi PlayVault Rentals',
    ownerName: 'Ashique',
    phone: '+91 98470 55667',
    address: 'MG Road, Kochi',
    gstNumber: '32ABCDE1234F1Z5',
    currencySymbol: '₹',
    taxRatePercent: 18,
    defaultLateFeePerDay: 500,
    defaultDeliveryFee: 250,
    whatsappTemplate: 'Please return with all original cables & controllers.',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };

  const msg = formatWhatsAppMessage(
    {
      id: 'b1',
      ownerId: 'owner_1',
      invoiceNumber: 'GV-2612-0105',
      customerId: 'c1',
      customerName: 'Faisal K',
      customerPhone: '+91 98950 22334',
      equipmentIds: ['eq_ps5_1'],
      equipmentNames: ['PlayStation 5 Slim Disc'],
      bundleName: '',
      startDate: '2026-12-02',
      endDate: '2026-12-04',
      rentalDays: 3,
      deliveryMode: 'pickup',
      deliveryAddress: '',
      rentalSubtotal: 3000,
      discountAmount: 0,
      deliveryFee: 0,
      taxAmount: 540,
      lateFee: 0,
      damageFee: 0,
      totalAmount: 3540,
      amountPaid: 1500,
      paymentMethod: 'UPI',
      paymentStatus: 'partial',
      securityDeposit: 5000,
      depositStatus: 'held',
      depositRefunded: 0,
      status: 'active',
      accessoriesChecked: true,
      idVerifiedAtHandover: true,
      returnNotes: '',
      createdAt: '2026-12-02T00:00:00Z',
      updatedAt: '2026-12-02T00:00:00Z',
    },
    settings,
    'receipt',
  );
  assert.ok(msg.includes('GV-2612-0105'));
  assert.ok(msg.includes('₹3,540'));
  assert.ok(msg.includes('₹5,000'));
});

test('generateInvoiceNumber increments monotonically above highest existing sequence', () => {
  const fixedDate = new Date('2026-12-14T10:00:00Z');
  assert.equal(generateInvoiceNumber([], fixedDate), 'GV-2612-0101');
  assert.equal(
    generateInvoiceNumber(['GV-2612-0101', 'GV-2612-0109', 'GV-2611-0104'], fixedDate),
    'GV-2612-0110',
  );
});

test('deriveEquipmentStatus keeps future reservations available today and respects overlapping active orders', () => {
  const futureBooking: Booking = {
    id: 'bk_future',
    ownerId: 'owner_1',
    invoiceNumber: 'GV-2612-0120',
    customerId: 'cust_1',
    customerName: 'Nikhil',
    customerPhone: '+91 98470 00001',
    equipmentIds: ['eq_ps5_1'],
    equipmentNames: ['PlayStation 5 Slim Disc'],
    bundleName: '',
    startDate: '2026-12-20',
    endDate: '2026-12-22',
    rentalDays: 3,
    deliveryMode: 'pickup',
    deliveryAddress: '',
    rentalSubtotal: 3000,
    discountAmount: 0,
    deliveryFee: 0,
    taxAmount: 540,
    lateFee: 0,
    damageFee: 0,
    totalAmount: 3540,
    amountPaid: 0,
    paymentMethod: 'UPI',
    paymentStatus: 'unpaid',
    securityDeposit: 5000,
    depositStatus: 'pending',
    depositRefunded: 0,
    status: 'reserved',
    accessoriesChecked: false,
    idVerifiedAtHandover: false,
    returnNotes: '',
    createdAt: '2026-12-14T00:00:00Z',
    updatedAt: '2026-12-14T00:00:00Z',
  };

  // Future reservation should not mark console reserved today
  assert.equal(
    deriveEquipmentStatus(samplePs5, [futureBooking], [], '2026-12-14'),
    'available',
  );

  // Reservation active today marks reserved
  assert.equal(
    deriveEquipmentStatus(samplePs5, [futureBooking], [], '2026-12-20'),
    'reserved',
  );

  // Active booking overrides reservation
  const activeBooking: Booking = { ...futureBooking, id: 'bk_act', status: 'active' };
  assert.equal(
    deriveEquipmentStatus(samplePs5, [futureBooking, activeBooking], [], '2026-12-14'),
    'rented',
  );
});

test('getEffectiveBookingFinancials aggregates post-return payments and buildWhatsAppUrl normalizes numbers', () => {
  const payments: PaymentReceipt[] = [
    {
      id: 'pay_1',
      ownerId: 'owner_1',
      bookingId: 'bk_ret',
      amount: 1200,
      method: 'UPI',
      note: 'Damage fee balance settled',
      createdAt: '2026-12-14T00:00:00Z',
    },
  ];
  const fin = getEffectiveBookingFinancials(
    { id: 'bk_ret', totalAmount: 5200, amountPaid: 4000 },
    payments,
  );
  assert.equal(fin.amountPaid, 5200);
  assert.equal(fin.balance, 0);
  assert.equal(fin.paymentStatus, 'paid');

  const url10 = buildWhatsAppUrl('98470 11223', 'Hi there');
  assert.equal(url10, 'https://wa.me/919847011223?text=Hi%20there');
  const urlIntl = buildWhatsAppUrl('+91 98470-11223', 'Hello');
  assert.equal(urlIntl, 'https://wa.me/919847011223?text=Hello');
});
