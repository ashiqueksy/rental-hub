import { useState } from 'react';
import {
  CalendarCheck2,
  Cloud,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Package,
  Plus,
  ReceiptIndianRupee,
  Settings,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { BillingView } from './components/BillingView';
import { BookingModal } from './components/BookingModal';
import { BookingsView } from './components/BookingsView';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExtendBookingModal } from './components/ExtendBookingModal';
import { HandoverModal, ReturnInspectionModal } from './components/HandoverReturnModals';
import { InventoryView } from './components/InventoryView';
import { LoginView } from './components/LoginView';
import { MaintenanceView } from './components/MaintenanceView';
import { SettingsView } from './components/SettingsView';
import { RentalProvider, useRental } from './context/RentalContext';
import type { AppSection, Booking } from './types/rental';

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory & Combos', icon: Package },
  { id: 'bookings', label: 'Bookings & Schedule', icon: CalendarCheck2 },
  { id: 'customers', label: 'Customers & KYC', icon: Users },
  { id: 'billing', label: 'Billing & Invoices', icon: ReceiptIndianRupee },
  { id: 'maintenance', label: 'Maintenance Log', icon: Wrench },
  { id: 'settings', label: 'Business Settings', icon: Settings },
];

const SECTION_LABELS: Record<AppSection, string> = {
  dashboard: 'Overview',
  inventory: 'Inventory & Combos',
  bookings: 'Bookings & Schedule',
  customers: 'Customers & KYC',
  billing: 'Billing & Invoices',
  maintenance: 'Maintenance Log',
  settings: 'Business Settings',
};

function WorkspaceShell() {
  const {
    user,
    authBusy,
    isCloudMode,
    isLoggedOut,
    loadingCloud,
    settings,
    toastMessage,
    signInWithGoogle,
    signOutUser,
  } = useRental();

  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Global modals
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [preselectedEqId, setPreselectedEqId] = useState<string | null>(null);
  const [preselectedBundleId, setPreselectedBundleId] = useState<string | null>(null);
  const [handoverBooking, setHandoverBooking] = useState<Booking | null>(null);
  const [returnBooking, setReturnBooking] = useState<Booking | null>(null);
  const [extendBookingTarget, setExtendBookingTarget] = useState<Booking | null>(null);
  const [invoiceBooking, setInvoiceBooking] = useState<Booking | null>(null);

  const openNewBooking = (eqId: string | null = null, bundleId: string | null = null) => {
    setPreselectedEqId(eqId);
    setPreselectedBundleId(bundleId);
    setBookingModalOpen(true);
  };

  const handleNav = (id: AppSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  const handleOpenInvoiceFromBookings = (booking: Booking) => {
    setActiveSection('billing');
    setInvoiceBooking(booking);
  };

  if (isLoggedOut && !user) {
    return <LoginView />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              handleNav('dashboard');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            GearVault
          </a>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNav(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Account & Log In / Log Out Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          {isCloudMode && user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full border border-slate-200 shrink-0 object-cover"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'G').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <Cloud className="w-3 h-3 shrink-0" />
                    <span>Cloud Synced</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {user.displayName || settings.ownerName}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signOutUser()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                Log Out
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-xs text-slate-500">
                <span className="font-medium text-slate-800">Local Demo Mode</span>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                {authBusy ? 'Signing In...' : 'Log In with Google'}
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signOutUser()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Log Out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left, Single Primary Action Right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 truncate hidden sm:inline">
                {settings.businessName}
              </span>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {SECTION_LABELS[activeSection]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openNewBooking()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Booking
          </button>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {loadingCloud ? (
            <div className="space-y-4">
              <div className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  onNavigate={handleNav}
                  onOpenNewBooking={() => openNewBooking()}
                  onSelectHandoverBooking={(b) => setHandoverBooking(b)}
                  onSelectReturnBooking={(b) => setReturnBooking(b)}
                  onSelectExtendBooking={(b) => setExtendBookingTarget(b)}
                />
              )}
              {activeSection === 'inventory' && (
                <InventoryView
                  onQuickBookEquipment={(eqId) => openNewBooking(eqId, null)}
                  onQuickBookBundle={(bndId) => openNewBooking(null, bndId)}
                />
              )}
              {activeSection === 'bookings' && (
                <BookingsView
                  onOpenNewBooking={() => openNewBooking()}
                  onSelectHandover={(b) => setHandoverBooking(b)}
                  onSelectReturn={(b) => setReturnBooking(b)}
                  onSelectExtend={(b) => setExtendBookingTarget(b)}
                  onViewInvoice={handleOpenInvoiceFromBookings}
                />
              )}
              {activeSection === 'customers' && <CustomersView />}
              {activeSection === 'billing' && (
                <BillingView
                  externalInvoiceBooking={invoiceBooking}
                  onClearExternalInvoice={() => setInvoiceBooking(null)}
                />
              )}
              {activeSection === 'maintenance' && <MaintenanceView />}
              {activeSection === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      {/* Global Booking, Handover, and Return Inspection Modals */}
      <BookingModal
        open={bookingModalOpen}
        preselectedEquipmentId={preselectedEqId}
        preselectedBundleId={preselectedBundleId}
        onClose={() => setBookingModalOpen(false)}
      />

      <HandoverModal booking={handoverBooking} onClose={() => setHandoverBooking(null)} />

      <ReturnInspectionModal booking={returnBooking} onClose={() => setReturnBooking(null)} />

      <ExtendBookingModal
        booking={extendBookingTarget}
        onClose={() => setExtendBookingTarget(null)}
      />

      {/* Action Confirmation Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-lg shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RentalProvider>
        <WorkspaceShell />
      </RentalProvider>
    </ErrorBoundary>
  );
}
