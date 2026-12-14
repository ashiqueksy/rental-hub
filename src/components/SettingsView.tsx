import { useEffect, useState } from 'react';
import { Cloud, CloudOff, LogIn, LogOut, PackagePlus, RotateCcw, Save } from 'lucide-react';
import { useRental } from '../context/RentalContext';

export function SettingsView() {
  const {
    settings,
    user,
    isCloudMode,
    saveSettings,
    signInWithGoogle,
    signOutUser,
    seedCloudWorkspace,
    resetDemoData,
  } = useRental();

  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSettings({
        businessName: form.businessName.trim(),
        ownerName: form.ownerName.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        gstNumber: form.gstNumber.trim(),
        currencySymbol: form.currencySymbol.trim() || '₹',
        taxRatePercent: Math.min(50, Math.max(0, Number(form.taxRatePercent))),
        defaultLateFeePerDay: Math.max(0, Number(form.defaultLateFeePerDay)),
        defaultDeliveryFee: Math.max(0, Number(form.defaultDeliveryFee)),
        whatsappTemplate: form.whatsappTemplate.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Store Profile & Policies */}
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Business Profile &amp; Billing Policies
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Appears on printed invoices, WhatsApp receipts, and default booking calculations
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="st-bname" className="block text-xs font-medium text-slate-700 mb-1">
              Business Name *
            </label>
            <input
              id="st-bname"
              type="text"
              required
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="st-owner" className="block text-xs font-medium text-slate-700 mb-1">
              Owner / Manager Name *
            </label>
            <input
              id="st-owner"
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="st-phone" className="block text-xs font-medium text-slate-700 mb-1">
              Store Phone / WhatsApp *
            </label>
            <input
              id="st-phone"
              type="text"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="st-gst" className="block text-xs font-medium text-slate-700 mb-1">
              GST / Tax Registration Number
            </label>
            <input
              id="st-gst"
              type="text"
              value={form.gstNumber}
              onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="st-addr" className="block text-xs font-medium text-slate-700 mb-1">
            Store Address
          </label>
          <input
            id="st-addr"
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <label htmlFor="st-curr" className="block text-xs font-medium text-slate-700 mb-1">
              Currency
            </label>
            <input
              id="st-curr"
              type="text"
              maxLength={5}
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="st-tax" className="block text-xs font-medium text-slate-700 mb-1">
              GST / Tax (%)
            </label>
            <input
              id="st-tax"
              type="number"
              min={0}
              max={50}
              value={form.taxRatePercent}
              onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="st-late" className="block text-xs font-medium text-slate-700 mb-1">
              Late Fee / Day
            </label>
            <input
              id="st-late"
              type="number"
              min={0}
              value={form.defaultLateFeePerDay}
              onChange={(e) => setForm({ ...form, defaultLateFeePerDay: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="st-del" className="block text-xs font-medium text-slate-700 mb-1">
              Delivery Fee
            </label>
            <input
              id="st-del"
              type="number"
              min={0}
              value={form.defaultDeliveryFee}
              onChange={(e) => setForm({ ...form, defaultDeliveryFee: Number(e.target.value) })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label htmlFor="st-wa" className="block text-xs font-medium text-slate-700 mb-1">
            Invoice Footer &amp; WhatsApp Policy Note
          </label>
          <textarea
            id="st-wa"
            rows={3}
            value={form.whatsappTemplate}
            onChange={(e) => setForm({ ...form, whatsappTemplate: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            Save Settings
          </button>
        </div>
      </form>

      {/* Cloud Sync & Data Controls */}
      <section className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-base font-semibold text-slate-900">Cloud Sync &amp; Workspace</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Sync inventory, bookings, and KYC across devices using Firebase
          </p>
        </div>

        {isCloudMode && user ? (
          <div className="space-y-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-700">
                <Cloud className="w-4 h-4" />
                Cloud Sync Active
              </div>
              <div className="font-medium text-slate-900 pt-1">{user.displayName}</div>
              <div className="font-mono text-slate-500">{user.email}</div>
            </div>

            <button
              type="button"
              onClick={() => void seedCloudWorkspace()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <PackagePlus className="w-4 h-4" />
              Seed Starter Fleet to Cloud
            </button>

            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-700">
                <CloudOff className="w-4 h-4" />
                Local Browser Mode
              </div>
              <p className="text-slate-600 leading-relaxed pt-1">
                Changes are saved in this browser. Sign in with Google to back up your rental shop
                in Firestore across desktop and mobile.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              <LogIn className="w-4 h-4" />
              Sign In with Google
            </button>

            <button
              type="button"
              onClick={resetDemoData}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <RotateCcw className="w-4 h-4" />
              Restore Sample Fleet Data
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
