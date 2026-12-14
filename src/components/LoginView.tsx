import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import { CATEGORY_IMAGE_MAP } from '../data/seedData';
import { EquipmentImage } from './EquipmentImage';

export function LoginView() {
  const { signInWithGoogle, enterDemoMode, authBusy, toastMessage } = useRental();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Left Studio Visual Showcase Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-1/2 bg-slate-900 text-white p-12 flex-col justify-between">
        <div>
          <span className="text-xl font-bold tracking-tight">GearVault</span>
        </div>

        <div className="space-y-8 max-w-lg">
          <div className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight leading-tight">
              Run your PS5, VR, projector, and speaker rental shop from one console.
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Track serial numbers, prevent double-bookings across dates, manage KYC and security
              deposits, and send printable invoices or WhatsApp receipts in seconds.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-800">
              <EquipmentImage
                src={CATEGORY_IMAGE_MAP.PS5}
                alt="PlayStation 5 rental console"
                category="PS5"
                className="w-full h-full"
              />
            </div>
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-slate-800">
              <EquipmentImage
                src={CATEGORY_IMAGE_MAP.VR}
                alt="Virtual reality rental headset"
                category="VR"
                className="w-full h-full"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Protected by Firebase Authentication and owner-scoped Firestore rules</span>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <div className="lg:hidden text-lg font-bold tracking-tight text-slate-900">
              GearVault
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Sign in to your rental workspace
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Use your Google account to sync inventory, bookings, customer KYC, and invoices across
              desktop and mobile.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{authBusy ? 'Opening Google Sign-In...' : 'Log In with Google'}</span>
            </button>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-400">or preview locally</span>
              </div>
            </div>

            <button
              type="button"
              onClick={enterDemoMode}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              <span>Continue in Demo Mode</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-100">
            Demo mode stores changes in this browser only. Log in with Google anytime from the
            sidebar to enable real-time cloud backup.
          </p>
        </div>
      </div>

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
