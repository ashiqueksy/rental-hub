import type {
  BookingStatus,
  DepositStatus,
  EquipmentStatus,
  MaintenancePriority,
  MaintenanceStatus,
  PaymentStatus,
} from '../types/rental';

export function EquipmentStatusText({ status }: { status: EquipmentStatus }) {
  const map: Record<EquipmentStatus, { label: string; cls: string }> = {
    available: { label: 'Available', cls: 'text-emerald-700' },
    rented: { label: 'Rented Out', cls: 'text-blue-700' },
    reserved: { label: 'Reserved', cls: 'text-amber-700' },
    maintenance: { label: 'In Service', cls: 'text-red-700' },
  };
  const cfg = map[status];
  return <span className={`text-xs font-semibold whitespace-nowrap ${cfg.cls}`}>{cfg.label}</span>;
}

export function BookingStatusText({
  status,
  overdueDays = 0,
}: {
  status: BookingStatus;
  overdueDays?: number;
}) {
  if (status === 'active' && overdueDays > 0) {
    return (
      <span className="text-xs font-semibold text-red-700 whitespace-nowrap">
        Overdue · {overdueDays}d late
      </span>
    );
  }
  const map: Record<BookingStatus, { label: string; cls: string }> = {
    reserved: { label: 'Reserved', cls: 'text-amber-700' },
    active: { label: 'Active Rental', cls: 'text-blue-700' },
    returned: { label: 'Returned', cls: 'text-emerald-700' },
    cancelled: { label: 'Cancelled', cls: 'text-slate-500' },
  };
  const cfg = map[status];
  return <span className={`text-xs font-semibold whitespace-nowrap ${cfg.cls}`}>{cfg.label}</span>;
}

export function PaymentStatusText({ status }: { status: PaymentStatus }) {
  const map: Record<PaymentStatus, { label: string; cls: string }> = {
    paid: { label: 'Paid', cls: 'text-emerald-700' },
    partial: { label: 'Partial', cls: 'text-amber-700' },
    unpaid: { label: 'Unpaid', cls: 'text-red-700' },
  };
  const cfg = map[status];
  return <span className={`text-xs font-semibold whitespace-nowrap ${cfg.cls}`}>{cfg.label}</span>;
}

export function DepositStatusText({ status }: { status: DepositStatus }) {
  const map: Record<DepositStatus, { label: string; cls: string }> = {
    pending: { label: 'Deposit Pending', cls: 'text-slate-500' },
    held: { label: 'Deposit Held', cls: 'text-blue-700' },
    refunded: { label: 'Refunded', cls: 'text-emerald-700' },
    partial_deducted: { label: 'Partially Deducted', cls: 'text-amber-700' },
  };
  const cfg = map[status];
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.cls}`}>{cfg.label}</span>;
}

export function MaintenanceStatusText({ status }: { status: MaintenanceStatus }) {
  const map: Record<MaintenanceStatus, { label: string; cls: string }> = {
    open: { label: 'Open', cls: 'text-red-700' },
    in_progress: { label: 'In Repair', cls: 'text-amber-700' },
    resolved: { label: 'Resolved', cls: 'text-emerald-700' },
  };
  const cfg = map[status];
  return <span className={`text-xs font-semibold whitespace-nowrap ${cfg.cls}`}>{cfg.label}</span>;
}

export function PriorityText({ priority }: { priority: MaintenancePriority }) {
  const map: Record<MaintenancePriority, { label: string; cls: string }> = {
    high: { label: 'High Priority', cls: 'text-red-700' },
    medium: { label: 'Medium', cls: 'text-amber-700' },
    low: { label: 'Low', cls: 'text-slate-600' },
  };
  const cfg = map[priority];
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.cls}`}>{cfg.label}</span>;
}
