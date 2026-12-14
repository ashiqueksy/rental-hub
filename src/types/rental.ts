export type EquipmentCategory = 'PS5' | 'VR' | 'Projector' | 'Speaker' | 'Accessory';

export type EquipmentStatus = 'available' | 'rented' | 'reserved' | 'maintenance';

export type EquipmentCondition = 'excellent' | 'good' | 'needs_service';

export interface EquipmentItem {
  id: string;
  ownerId: string;
  assetTag: string;
  name: string;
  category: EquipmentCategory;
  model: string;
  serialNumber: string;
  dailyRate: number;
  weekendRate: number;
  weeklyRate: number;
  securityDeposit: number;
  status: EquipmentStatus;
  condition: EquipmentCondition;
  accessories: string[];
  imageUrl: string;
  photoMediaId?: string;
  notes: string;
  totalRentals: number;
  createdAt: string;
  updatedAt: string;
}

export interface RentalBundle {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  equipmentIds: string[];
  discountPercent: number;
  bundleDailyRate: number;
  bundleDeposit: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type IdProofType = 'Aadhaar' | 'Driving License' | 'Passport' | 'Voter ID';

export type CustomerTrustStatus = 'trusted' | 'standard' | 'flagged';

export interface Customer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  idProofType: IdProofType;
  idProofNumber: string;
  kycVerified: boolean;
  kycPhotoMediaId?: string;
  trustStatus: CustomerTrustStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type DeliveryMode = 'pickup' | 'delivery';
export type PaymentMethod = 'UPI' | 'Cash' | 'Card' | 'Bank Transfer';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type DepositStatus = 'pending' | 'held' | 'refunded' | 'partial_deducted';
export type BookingStatus = 'reserved' | 'active' | 'returned' | 'cancelled';

export interface Booking {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  equipmentIds: string[];
  equipmentNames: string[];
  bundleName: string;
  startDate: string;
  endDate: string;
  rentalDays: number;
  deliveryMode: DeliveryMode;
  deliveryAddress: string;
  rentalSubtotal: number;
  discountAmount: number;
  deliveryFee: number;
  taxAmount: number;
  lateFee: number;
  damageFee: number;
  totalAmount: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  securityDeposit: number;
  depositStatus: DepositStatus;
  depositRefunded: number;
  status: BookingStatus;
  accessoriesChecked: boolean;
  idVerifiedAtHandover: boolean;
  returnNotes: string;
  createdAt: string;
  updatedAt: string;
}

export type MaintenancePriority = 'low' | 'medium' | 'high';
export type MaintenanceStatus = 'open' | 'in_progress' | 'resolved';

export interface MaintenanceTicket {
  id: string;
  ownerId: string;
  equipmentId: string;
  equipmentName: string;
  issueTitle: string;
  description: string;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  estimatedCost: number;
  reportedDate: string;
  resolvedDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessSettings {
  ownerId: string;
  businessName: string;
  ownerName: string;
  phone: string;
  address: string;
  gstNumber: string;
  currencySymbol: string;
  taxRatePercent: number;
  defaultLateFeePerDay: number;
  defaultDeliveryFee: number;
  whatsappTemplate: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentReceipt {
  id: string;
  ownerId: string;
  bookingId: string;
  amount: number;
  method: PaymentMethod;
  note: string;
  createdAt: string;
}

export type MediaKind = 'equipment' | 'kyc';

export interface MediaAsset {
  id: string;
  ownerId: string;
  kind: MediaKind;
  dataUrl: string;
  createdAt: string;
}

export type AppSection =
  | 'dashboard'
  | 'inventory'
  | 'bookings'
  | 'customers'
  | 'billing'
  | 'maintenance'
  | 'settings';
