import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { Customer, CustomerTrustStatus, IdProofType } from '../types/rental';
import {
  formatCurrency,
  getEffectiveBookingFinancials,
  validateCustomerInput,
} from '../utils/rentalLogic';
import { ConfirmActionModal } from './ConfirmActionModal';
import { PhotoUploadField } from './PhotoUploadField';
import { BookingStatusText } from './StatusText';

const EMPTY_CUSTOMER = {
  name: '',
  phone: '',
  email: '',
  address: '',
  idProofType: 'Aadhaar' as IdProofType,
  idProofNumber: '',
  kycVerified: false,
  trustStatus: 'standard' as CustomerTrustStatus,
  notes: '',
};

export function CustomersView() {
  const {
    customers,
    bookings,
    payments,
    mediaMap,
    settings,
    uploadMedia,
    deleteMedia,
    addCustomer,
    updateCustomer,
    deleteCustomer,
  } = useRental();
  const sym = settings.currencySymbol;

  const [search, setSearch] = useState('');
  const [kycFilter, setKycFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState(EMPTY_CUSTOMER);
  const [kycPhotoDataUrl, setKycPhotoDataUrl] = useState<string | null>(null);
  const [removeExistingKycPhoto, setRemoveExistingKycPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (kycFilter === 'verified' && !c.kycVerified) return false;
      if (kycFilter === 'pending' && c.kycVerified) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.idProofNumber.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [customers, search, kycFilter]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;
  const selectedCustomerBookings = useMemo(
    () => (selectedCustomer ? bookings.filter((b) => b.customerId === selectedCustomer.id) : []),
    [selectedCustomer, bookings],
  );

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_CUSTOMER);
    setKycPhotoDataUrl(null);
    setRemoveExistingKycPhoto(false);
    setError(null);
    setShowModal(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: c.address,
      idProofType: c.idProofType,
      idProofNumber: c.idProofNumber,
      kycVerified: c.kycVerified,
      trustStatus: c.trustStatus,
      notes: c.notes,
    });
    setKycPhotoDataUrl(null);
    setRemoveExistingKycPhoto(false);
    setError(null);
    setShowModal(true);
  };

  const existingKycPhotoUrl =
    editing?.kycPhotoMediaId && !removeExistingKycPhoto
      ? (mediaMap[editing.kycPhotoMediaId] ?? null)
      : null;
  const effectiveKycPreview = kycPhotoDataUrl ?? existingKycPhotoUrl;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateCustomerInput({
      name: form.name,
      phone: form.phone,
      idProofNumber: form.idProofNumber,
    });
    if (err) {
      setError(err);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let nextKycMediaId: string | undefined;
      let oldMediaToCleanup: string | null = null;

      if (kycPhotoDataUrl) {
        nextKycMediaId = await uploadMedia('kyc', kycPhotoDataUrl);
        if (editing?.kycPhotoMediaId) {
          oldMediaToCleanup = editing.kycPhotoMediaId;
        }
      } else if (editing?.kycPhotoMediaId && removeExistingKycPhoto) {
        nextKycMediaId = '';
        oldMediaToCleanup = editing.kycPhotoMediaId;
      }

      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim().slice(0, 120),
        address: form.address.trim().slice(0, 300),
        idProofType: form.idProofType,
        idProofNumber: form.idProofNumber.trim().slice(0, 40),
        kycVerified: form.kycVerified,
        trustStatus: form.trustStatus,
        notes: form.notes.trim().slice(0, 400),
      };

      if (editing) {
        await updateCustomer(
          editing.id,
          nextKycMediaId !== undefined ? { ...payload, kycPhotoMediaId: nextKycMediaId } : payload,
        );
      } else {
        await addCustomer(
          nextKycMediaId ? { ...payload, kycPhotoMediaId: nextKycMediaId } : payload,
        );
      }

      if (oldMediaToCleanup) {
        await deleteMedia(oldMediaToCleanup).catch(() => {});
      }

      setShowModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const blockingDeleteBookings = useMemo(() => {
    if (!deleteTarget) return [];
    return bookings.filter(
      (b) => (b.status === 'active' || b.status === 'reserved') && b.customerId === deleteTarget.id,
    );
  }, [deleteTarget, bookings]);

  const handleConfirmDeleteCustomer = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (selectedCustomerId === deleteTarget.id) {
        setSelectedCustomerId(null);
      }
      await deleteCustomer(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              ['all', `All (${customers.length})`],
              ['verified', `KYC Verified (${customers.filter((c) => c.kycVerified).length})`],
              ['pending', `KYC Pending (${customers.filter((c) => !c.kycVerified).length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setKycFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                kycFilter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, ID..."
              aria-label="Search customers"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:border-blue-600 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Main Grid: Directory + Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div
          className={`${selectedCustomer ? 'xl:col-span-7' : 'xl:col-span-12'} bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Customer</th>
                  <th className="py-3 px-4">KYC Identity</th>
                  <th className="py-3 px-4">Rentals</th>
                  <th className="py-3 px-4 text-right">Total Spend</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((c) => {
                  const custBookings = bookings.filter((b) => b.customerId === c.id);
                  const totalSpend = custBookings.reduce(
                    (s, b) => s + getEffectiveBookingFinancials(b, payments).amountPaid,
                    0,
                  );
                  const activeDeposit = custBookings
                    .filter((b) => b.depositStatus === 'held')
                    .reduce((s, b) => s + b.securityDeposit, 0);
                  const isSelected = selectedCustomerId === c.id;
                  const hasKycPhoto = Boolean(c.kycPhotoMediaId && mediaMap[c.kycPhotoMediaId]);

                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-slate-50/80 transition-colors ${isSelected ? 'bg-blue-50/40' : ''}`}
                    >
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomerId(c.id)}
                          className="text-left group"
                        >
                          <div className="font-semibold text-slate-900 group-hover:text-blue-700">
                            {c.name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">{c.phone}</div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-mono text-slate-700">
                          {c.idProofType} · {c.idProofNumber}
                        </div>
                        <div className="text-xs mt-0.5 flex items-center gap-1.5">
                          {c.kycVerified ? (
                            <span className="text-emerald-700 font-semibold">KYC Verified</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">KYC Pending</span>
                          )}
                          {hasKycPhoto && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-blue-700 font-medium">ID Photo</span>
                            </>
                          )}
                          {c.trustStatus === 'flagged' && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-red-700 font-semibold">Flagged</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 tabular-nums">
                        <div>{custBookings.length} orders</div>
                        {activeDeposit > 0 && (
                          <div className="text-blue-700">
                            Dep {formatCurrency(activeDeposit, sym)}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(totalSpend, sym)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void updateCustomer(c.id, { kycVerified: !c.kycVerified })
                            }
                            aria-label={`Toggle KYC verification for ${c.name}`}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            {c.kycVerified ? 'Unverify' : 'Verify KYC'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            aria-label={`Edit customer ${c.name}`}
                            className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            aria-label={`Delete customer ${c.name}`}
                            className="p-1.5 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Customer History Drawer Card */}
        {selectedCustomer && (
          <aside className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{selectedCustomer.name}</h3>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {selectedCustomer.phone}
                  {selectedCustomer.email ? ` · ${selectedCustomer.email}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                aria-label="Close customer profile"
                className="p-1 text-slate-400 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-slate-200">
              <div>
                <dt className="text-slate-500">ID Proof</dt>
                <dd className="font-mono font-medium text-slate-900 mt-0.5">
                  {selectedCustomer.idProofType} · {selectedCustomer.idProofNumber}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Verification</dt>
                <dd className="mt-0.5 flex items-center gap-1 font-semibold">
                  {selectedCustomer.kycVerified ? (
                    <span className="text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                    </span>
                  ) : (
                    <span className="text-amber-700 inline-flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5" /> Pending Check
                    </span>
                  )}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Address</dt>
                <dd className="text-slate-800 mt-0.5">
                  {selectedCustomer.address || 'No address saved'}
                </dd>
              </div>
              {selectedCustomer.notes && (
                <div className="col-span-2">
                  <dt className="text-slate-500">Operator Notes</dt>
                  <dd className="text-slate-700 mt-0.5">{selectedCustomer.notes}</dd>
                </div>
              )}
            </dl>

            {selectedCustomer.kycPhotoMediaId && mediaMap[selectedCustomer.kycPhotoMediaId] && (
              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-900">KYC ID Proof Photo</h4>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxImageUrl(mediaMap[selectedCustomer.kycPhotoMediaId!])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View Full Size
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxImageUrl(mediaMap[selectedCustomer.kycPhotoMediaId!])}
                  className="block w-full rounded-lg border border-slate-200 overflow-hidden bg-slate-50 hover:border-slate-300 transition-colors"
                >
                  <img
                    src={mediaMap[selectedCustomer.kycPhotoMediaId]}
                    alt={`${selectedCustomer.name} ${selectedCustomer.idProofType} ID proof`}
                    className="w-full max-h-44 object-contain bg-slate-100"
                  />
                </button>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <h4 className="text-xs font-semibold text-slate-900">
                Rental History ({selectedCustomerBookings.length})
              </h4>
              {selectedCustomerBookings.length === 0 ? (
                <p className="text-xs text-slate-500">No rentals recorded yet.</p>
              ) : (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {selectedCustomerBookings.map((b) => (
                    <li key={b.id} className="p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-900">
                          {b.invoiceNumber}
                        </span>
                        <BookingStatusText status={b.status} />
                      </div>
                      <div className="text-slate-600 truncate">{b.equipmentNames.join(', ')}</div>
                      <div className="flex justify-between font-mono text-slate-500">
                        <span>
                          {b.startDate} → {b.endDate}
                        </span>
                        <span className="text-slate-900 font-medium">
                          {formatCurrency(b.totalAmount, sym)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cust-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="cust-modal-title" className="text-base font-semibold text-slate-900">
                {editing ? `Edit ${editing.name}` : 'Add Rental Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close customer modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {error && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="c-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="c-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Kiran Mathew"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="c-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    id="c-phone"
                    type="text"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98470 00000"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="c-idtype" className="block text-xs font-medium text-slate-700 mb-1">
                    ID Proof Type *
                  </label>
                  <select
                    id="c-idtype"
                    value={form.idProofType}
                    onChange={(e) => setForm({ ...form, idProofType: e.target.value as IdProofType })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="Aadhaar">Aadhaar</option>
                    <option value="Driving License">Driving License</option>
                    <option value="Passport">Passport</option>
                    <option value="Voter ID">Voter ID</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="c-idnum" className="block text-xs font-medium text-slate-700 mb-1">
                    ID Proof Number *
                  </label>
                  <input
                    id="c-idnum"
                    type="text"
                    required
                    value={form.idProofNumber}
                    onChange={(e) => setForm({ ...form, idProofNumber: e.target.value })}
                    placeholder="XXXX-XXXX-4821"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="c-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    id="c-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="customer@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="c-trust" className="block text-xs font-medium text-slate-700 mb-1">
                    Trust Level
                  </label>
                  <select
                    id="c-trust"
                    value={form.trustStatus}
                    onChange={(e) =>
                      setForm({ ...form, trustStatus: e.target.value as CustomerTrustStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="trusted">Trusted Repeat</option>
                    <option value="standard">Standard</option>
                    <option value="flagged">Flagged / Caution</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="c-addr" className="block text-xs font-medium text-slate-700 mb-1">
                  Address
                </label>
                <input
                  id="c-addr"
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Street, Locality, City"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.kycVerified}
                  onChange={(e) => setForm({ ...form, kycVerified: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Original ID proof physically verified</span>
              </label>

              <PhotoUploadField
                label="KYC ID Proof Photo (Optional)"
                hint={effectiveKycPreview ? 'ID photo attached' : 'No ID photo uploaded'}
                previewUrl={effectiveKycPreview}
                hasCustomPhoto={Boolean(effectiveKycPreview)}
                removeLabel="Remove ID Photo"
                onChangeDataUrl={(next) => {
                  if (next) {
                    setKycPhotoDataUrl(next);
                    setRemoveExistingKycPhoto(false);
                  } else {
                    setKycPhotoDataUrl(null);
                    setRemoveExistingKycPhoto(true);
                  }
                }}
              />

              <div>
                <label htmlFor="c-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  id="c-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : editing ? 'Save Customer' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* KYC ID Photo Lightbox */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="KYC ID Proof Full Preview"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                KYC ID Proof · {selectedCustomer?.name ?? 'Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setLightboxImageUrl(null)}
                aria-label="Close ID photo preview"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center">
              <img
                src={lightboxImageUrl}
                alt="Customer KYC ID proof full size"
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Customer Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : 'Delete Customer'}
        description={
          deleteTarget
            ? `This permanently deletes ${deleteTarget.name} (${deleteTarget.phone}) and any uploaded KYC ID photo from your directory.`
            : ''
        }
        confirmLabel="Delete Customer"
        blockedMessage={
          blockingDeleteBookings.length > 0
            ? `Cannot delete this customer while active or reserved booking(s) exist: ${blockingDeleteBookings
                .map((b) => b.invoiceNumber)
                .join(', ')}. Complete or cancel those bookings first.`
            : null
        }
        busy={deleting}
        onConfirm={handleConfirmDeleteCustomer}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
