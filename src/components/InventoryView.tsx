import { useMemo, useState } from 'react';
import { Layers, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import { CATEGORY_IMAGE_MAP } from '../data/seedData';
import type {
  EquipmentCategory,
  EquipmentCondition,
  EquipmentItem,
  EquipmentStatus,
  RentalBundle,
} from '../types/rental';
import { CATEGORY_LIST, formatCurrency, validateEquipmentInput } from '../utils/rentalLogic';
import { ConfirmActionModal } from './ConfirmActionModal';
import { EquipmentImage } from './EquipmentImage';
import { PhotoUploadField } from './PhotoUploadField';
import { EquipmentStatusText } from './StatusText';

interface InventoryViewProps {
  onQuickBookEquipment: (equipmentId: string) => void;
  onQuickBookBundle: (bundleId: string) => void;
}

const EMPTY_FORM = {
  assetTag: '',
  name: '',
  category: 'PS5' as EquipmentCategory,
  model: '',
  serialNumber: '',
  dailyRate: 1200,
  weekendRate: 3000,
  weeklyRate: 6200,
  securityDeposit: 5000,
  status: 'available' as EquipmentStatus,
  condition: 'excellent' as EquipmentCondition,
  accessoriesText: '2x Controllers, HDMI 2.1 Cable, Power Cord, Carry Case',
  notes: '',
};

export function InventoryView({
  onQuickBookEquipment,
  onQuickBookBundle,
}: InventoryViewProps) {
  const {
    equipment,
    bundles,
    bookings,
    mediaMap,
    settings,
    uploadMedia,
    deleteMedia,
    addEquipment,
    updateEquipment,
    deleteEquipment,
    addBundle,
    deleteBundle,
  } = useRental();
  const sym = settings.currencySymbol;

  const [tab, setTab] = useState<'units' | 'bundles'>('units');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | EquipmentCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentStatus>('all');

  // Equipment modal state
  const [showEqModal, setShowEqModal] = useState(false);
  const [editingItem, setEditingItem] = useState<EquipmentItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Bundle modal state
  const [showBundleModal, setShowBundleModal] = useState(false);
  const [bundleName, setBundleName] = useState('');
  const [bundleDesc, setBundleDesc] = useState('');
  const [bundleEqIds, setBundleEqIds] = useState<string[]>([]);
  const [bundleDiscount, setBundleDiscount] = useState(12);
  const [bundleError, setBundleError] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<
    { type: 'equipment'; item: EquipmentItem } | { type: 'bundle'; bundle: RentalBundle } | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const filteredEquipment = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.assetTag.toLowerCase().includes(q) ||
        item.serialNumber.toLowerCase().includes(q) ||
        item.model.toLowerCase().includes(q)
      );
    });
  }, [equipment, search, categoryFilter, statusFilter]);

  const openAddEquipment = () => {
    setEditingItem(null);
    const nextNum = String(equipment.length + 1).padStart(3, '0');
    setForm({ ...EMPTY_FORM, assetTag: `PS5-${nextNum}` });
    setPhotoDataUrl(null);
    setRemoveExistingPhoto(false);
    setFormError(null);
    setShowEqModal(true);
  };

  const openEditEquipment = (item: EquipmentItem) => {
    setEditingItem(item);
    setForm({
      assetTag: item.assetTag,
      name: item.name,
      category: item.category,
      model: item.model,
      serialNumber: item.serialNumber,
      dailyRate: item.dailyRate,
      weekendRate: item.weekendRate,
      weeklyRate: item.weeklyRate,
      securityDeposit: item.securityDeposit,
      status: item.status,
      condition: item.condition,
      accessoriesText: item.accessories.join(', '),
      notes: item.notes,
    });
    setPhotoDataUrl(null);
    setRemoveExistingPhoto(false);
    setFormError(null);
    setShowEqModal(true);
  };

  const existingPhotoUrl =
    editingItem?.photoMediaId && !removeExistingPhoto
      ? (mediaMap[editingItem.photoMediaId] ?? null)
      : null;
  const effectivePhotoPreview = photoDataUrl ?? existingPhotoUrl ?? CATEGORY_IMAGE_MAP[form.category];
  const hasCustomPhoto = Boolean(photoDataUrl || existingPhotoUrl);

  const handleSaveEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateEquipmentInput({
      assetTag: form.assetTag,
      name: form.name,
      model: form.model,
      serialNumber: form.serialNumber,
      dailyRate: Number(form.dailyRate),
      weekendRate: Number(form.weekendRate),
      weeklyRate: Number(form.weeklyRate),
      securityDeposit: Number(form.securityDeposit),
    });
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    const accessories = form.accessoriesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    try {
      let nextPhotoMediaId: string | undefined;
      let oldMediaToCleanup: string | null = null;

      if (photoDataUrl) {
        nextPhotoMediaId = await uploadMedia('equipment', photoDataUrl);
        if (editingItem?.photoMediaId) {
          oldMediaToCleanup = editingItem.photoMediaId;
        }
      } else if (editingItem?.photoMediaId && removeExistingPhoto) {
        nextPhotoMediaId = '';
        oldMediaToCleanup = editingItem.photoMediaId;
      }

      const basePayload = {
        assetTag: form.assetTag.trim(),
        name: form.name.trim(),
        category: form.category,
        model: form.model.trim(),
        serialNumber: form.serialNumber.trim(),
        dailyRate: Number(form.dailyRate),
        weekendRate: Number(form.weekendRate),
        weeklyRate: Number(form.weeklyRate),
        securityDeposit: Number(form.securityDeposit),
        status: form.status,
        condition: form.condition,
        accessories,
        imageUrl: CATEGORY_IMAGE_MAP[form.category],
        notes: form.notes.trim().slice(0, 500),
      };

      if (editingItem) {
        await updateEquipment(
          editingItem.id,
          nextPhotoMediaId !== undefined
            ? { ...basePayload, photoMediaId: nextPhotoMediaId }
            : basePayload,
        );
      } else {
        await addEquipment(
          nextPhotoMediaId ? { ...basePayload, photoMediaId: nextPhotoMediaId } : basePayload,
        );
      }

      if (oldMediaToCleanup) {
        await deleteMedia(oldMediaToCleanup).catch(() => {});
      }

      setShowEqModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const blockingDeleteBookings = useMemo(() => {
    if (!deleteTarget || deleteTarget.type !== 'equipment') return [];
    return bookings.filter(
      (b) =>
        (b.status === 'active' || b.status === 'reserved') &&
        b.equipmentIds.includes(deleteTarget.item.id),
    );
  }, [deleteTarget, bookings]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'equipment') {
        await deleteEquipment(deleteTarget.item.id);
      } else {
        await deleteBundle(deleteTarget.bundle.id);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const selectedBundleUnits = equipment.filter((e) => bundleEqIds.includes(e.id));
  const computedBundleDaily = Math.round(
    selectedBundleUnits.reduce((s, u) => s + u.dailyRate, 0) * (1 - bundleDiscount / 100),
  );
  const computedBundleDeposit = Math.round(
    selectedBundleUnits.reduce((s, u) => s + u.securityDeposit, 0) * 0.85,
  );

  const handleSaveBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bundleName.trim().length < 2) {
      setBundleError('Package name must be at least 2 characters.');
      return;
    }
    if (bundleEqIds.length < 2) {
      setBundleError('Select at least 2 equipment units for a combo package.');
      return;
    }
    setBundleError(null);
    await addBundle({
      name: bundleName.trim(),
      description: bundleDesc.trim().slice(0, 300),
      equipmentIds: bundleEqIds.slice(0, 10),
      discountPercent: Math.min(100, Math.max(0, Number(bundleDiscount))),
      bundleDailyRate: computedBundleDaily,
      bundleDeposit: computedBundleDeposit,
      active: true,
    });
    setBundleName('');
    setBundleDesc('');
    setBundleEqIds([]);
    setShowBundleModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('units')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'units' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Equipment Units ({equipment.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('bundles')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'bundles' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Combo Packages ({bundles.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {tab === 'units' ? (
            <>
              <div className="relative flex-1 sm:flex-initial sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tag, model, serial..."
                  aria-label="Search equipment"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:border-blue-600 focus:outline-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | EquipmentStatus)}
                aria-label="Filter by equipment status"
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:border-blue-600 focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="available">Available</option>
                <option value="rented">Rented Out</option>
                <option value="reserved">Reserved</option>
                <option value="maintenance">In Service</option>
              </select>

              <button
                type="button"
                onClick={openAddEquipment}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Equipment
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setBundleError(null);
                setShowBundleModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-4 h-4" />
              New Combo Package
            </button>
          )}
        </div>
      </div>

      {tab === 'units' && (
        <>
          {/* Category Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(['All', ...CATEGORY_LIST] as const).map((cat) => {
              const count =
                cat === 'All'
                  ? equipment.length
                  : equipment.filter((e) => e.category === cat).length;
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          {filteredEquipment.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900">No equipment matches your filter</p>
              <p className="text-xs text-slate-500">
                Try clearing search filters or add a new PS5, VR, Projector, or Speaker unit.
              </p>
              <button
                type="button"
                onClick={openAddEquipment}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Equipment
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredEquipment.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden border-b border-slate-200">
                    <EquipmentImage
                      src={
                        item.photoMediaId && mediaMap[item.photoMediaId]
                          ? mediaMap[item.photoMediaId]
                          : item.imageUrl
                      }
                      alt={`${item.name} product photo`}
                      category={item.category}
                      className="w-full h-full"
                    />
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono font-medium text-slate-700">
                          {item.assetTag} · {item.category}
                        </span>
                        <EquipmentStatusText status={item.status} />
                      </div>

                      <div>
                        <h3 className="text-base font-semibold text-slate-900 leading-snug">
                          {item.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono">
                          {item.model} · SN {item.serialNumber}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                        <div>
                          <div className="text-slate-500">Daily</div>
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(item.dailyRate, sym)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">3-Day</div>
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(item.weekendRate, sym)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Deposit</div>
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(item.securityDeposit, sym)}
                          </div>
                        </div>
                      </div>

                      {item.accessories.length > 0 && (
                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                          Includes: {item.accessories.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onQuickBookEquipment(item.id)}
                        disabled={item.status === 'maintenance'}
                        className="flex-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap"
                      >
                        {item.status === 'maintenance' ? 'Under Service' : 'Book Unit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditEquipment(item)}
                        aria-label={`Edit ${item.name}`}
                        className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'equipment', item })}
                        aria-label={`Delete ${item.name}`}
                        className="p-2 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'bundles' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {bundles.map((bundle) => {
            const units = equipment.filter((e) => bundle.equipmentIds.includes(e.id));
            return (
              <article
                key={bundle.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-blue-700">
                      Save {bundle.discountPercent}% · {units.length} items
                    </span>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ type: 'bundle', bundle })}
                      aria-label={`Delete bundle ${bundle.name}`}
                      className="text-slate-400 hover:text-red-700 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{bundle.name}</h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {bundle.description}
                    </p>
                  </div>

                  <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-700">
                    {units.map((u) => (
                      <li key={u.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{u.name}</span>
                        <span className="font-mono text-slate-500 shrink-0">{u.assetTag}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-xs text-slate-500">Bundle Daily Rate</div>
                      <div className="text-lg font-semibold font-mono text-slate-900 tabular-nums">
                        {formatCurrency(bundle.bundleDailyRate, sym)}
                        <span className="text-xs font-sans font-normal text-slate-500"> /day</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Combo Deposit</div>
                      <div className="text-sm font-semibold font-mono text-slate-700 tabular-nums">
                        {formatCurrency(bundle.bundleDeposit, sym)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickBookBundle(bundle.id)}
                    className="w-full px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Book Combo Package
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Equipment Modal */}
      {showEqModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="eq-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="eq-modal-title" className="text-base font-semibold text-slate-900">
                {editingItem ? `Edit ${editingItem.name}` : 'Add Rental Equipment'}
              </h2>
              <button
                type="button"
                onClick={() => setShowEqModal(false)}
                aria-label="Close equipment modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEquipment} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="eq-tag" className="block text-xs font-medium text-slate-700 mb-1">
                    Asset Tag *
                  </label>
                  <input
                    id="eq-tag"
                    type="text"
                    required
                    value={form.assetTag}
                    onChange={(e) => setForm({ ...form, assetTag: e.target.value })}
                    placeholder="PS5-004"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="eq-cat" className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    id="eq-cat"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as EquipmentCategory })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {CATEGORY_LIST.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="eq-cond" className="block text-xs font-medium text-slate-700 mb-1">
                    Condition
                  </label>
                  <select
                    id="eq-cond"
                    value={form.condition}
                    onChange={(e) =>
                      setForm({ ...form, condition: e.target.value as EquipmentCondition })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="excellent">Excellent</option>
                    <option value="good">Good</option>
                    <option value="needs_service">Needs Service</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="eq-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Equipment Name *
                  </label>
                  <input
                    id="eq-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="PlayStation 5 Pro 2TB"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="eq-model" className="block text-xs font-medium text-slate-700 mb-1">
                    Model / Spec *
                  </label>
                  <input
                    id="eq-model"
                    type="text"
                    required
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                    placeholder="CFI-7000B01"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="eq-sn" className="block text-xs font-medium text-slate-700 mb-1">
                    Serial Number *
                  </label>
                  <input
                    id="eq-sn"
                    type="text"
                    required
                    value={form.serialNumber}
                    onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
                    placeholder="SN-PS5-991042"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="eq-status" className="block text-xs font-medium text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    id="eq-status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as EquipmentStatus })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="available">Available</option>
                    <option value="reserved">Reserved</option>
                    <option value="rented">Rented Out</option>
                    <option value="maintenance">In Service</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="eq-daily" className="block text-xs font-medium text-slate-700 mb-1">
                    Daily ({sym}) *
                  </label>
                  <input
                    id="eq-daily"
                    type="number"
                    min={1}
                    required
                    value={form.dailyRate}
                    onChange={(e) => setForm({ ...form, dailyRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="eq-wknd" className="block text-xs font-medium text-slate-700 mb-1">
                    3-Day ({sym})
                  </label>
                  <input
                    id="eq-wknd"
                    type="number"
                    min={0}
                    value={form.weekendRate}
                    onChange={(e) => setForm({ ...form, weekendRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="eq-wk" className="block text-xs font-medium text-slate-700 mb-1">
                    Weekly ({sym})
                  </label>
                  <input
                    id="eq-wk"
                    type="number"
                    min={0}
                    value={form.weeklyRate}
                    onChange={(e) => setForm({ ...form, weeklyRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="eq-dep" className="block text-xs font-medium text-slate-700 mb-1">
                    Deposit ({sym})
                  </label>
                  <input
                    id="eq-dep"
                    type="number"
                    min={0}
                    value={form.securityDeposit}
                    onChange={(e) => setForm({ ...form, securityDeposit: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="eq-acc" className="block text-xs font-medium text-slate-700 mb-1">
                  Included Accessories (comma separated)
                </label>
                <input
                  id="eq-acc"
                  type="text"
                  value={form.accessoriesText}
                  onChange={(e) => setForm({ ...form, accessoriesText: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <PhotoUploadField
                label="Equipment Photo (Optional)"
                hint={hasCustomPhoto ? 'Custom photo active' : 'Using default category photo'}
                previewUrl={effectivePhotoPreview}
                hasCustomPhoto={hasCustomPhoto}
                removeLabel="Use Default Photo"
                onChangeDataUrl={(next) => {
                  if (next) {
                    setPhotoDataUrl(next);
                    setRemoveExistingPhoto(false);
                  } else {
                    setPhotoDataUrl(null);
                    setRemoveExistingPhoto(true);
                  }
                }}
              />

              <div>
                <label htmlFor="eq-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Installed Games / Operational Notes
                </label>
                <textarea
                  id="eq-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowEqModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
                >
                  {editingItem ? 'Save Changes' : 'Add Equipment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Combo Bundle Modal */}
      {showBundleModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bundle-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="bundle-modal-title" className="text-base font-semibold text-slate-900">
                Create Combo Package
              </h2>
              <button
                type="button"
                onClick={() => setShowBundleModal(false)}
                aria-label="Close bundle modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBundle} className="p-6 space-y-4">
              {bundleError && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {bundleError}
                </div>
              )}

              <div>
                <label htmlFor="bnd-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Combo Name *
                </label>
                <input
                  id="bnd-name"
                  type="text"
                  required
                  value={bundleName}
                  onChange={(e) => setBundleName(e.target.value)}
                  placeholder="Weekend PS5 + Projector + Speaker Pack"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="bnd-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <input
                  id="bnd-desc"
                  type="text"
                  value={bundleDesc}
                  onChange={(e) => setBundleDesc(e.target.value)}
                  placeholder="Everything needed for a home gaming tournament or movie night"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-2">
                  Select Equipment Included ({bundleEqIds.length} selected)
                </span>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-48 overflow-y-auto">
                  {equipment.map((unit) => {
                    const checked = bundleEqIds.includes(unit.id);
                    return (
                      <label
                        key={unit.id}
                        className="flex items-center justify-between px-3 py-2.5 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setBundleEqIds((prev) =>
                                prev.includes(unit.id)
                                  ? prev.filter((id) => id !== unit.id)
                                  : [...prev, unit.id],
                              )
                            }
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span className="font-medium text-slate-900">{unit.name}</span>
                          <span className="font-mono text-slate-500">{unit.assetTag}</span>
                        </div>
                        <span className="font-mono text-slate-700">
                          {formatCurrency(unit.dailyRate, sym)}/d
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 items-end">
                <div>
                  <label htmlFor="bnd-disc" className="block text-xs font-medium text-slate-700 mb-1">
                    Bundle Discount (%)
                  </label>
                  <input
                    id="bnd-disc"
                    type="number"
                    min={0}
                    max={50}
                    value={bundleDiscount}
                    onChange={(e) => setBundleDiscount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <div className="text-xs text-slate-500">Combo Daily Rate</div>
                  <div className="text-base font-semibold font-mono text-slate-900 py-1.5 tabular-nums">
                    {formatCurrency(computedBundleDaily, sym)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Combo Deposit</div>
                  <div className="text-base font-semibold font-mono text-slate-900 py-1.5 tabular-nums">
                    {formatCurrency(computedBundleDeposit, sym)}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowBundleModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Create Package
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Delete Equipment / Bundle Confirmation Modal */}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.type === 'equipment'
            ? `Delete ${deleteTarget.item.name}?`
            : deleteTarget?.type === 'bundle'
              ? `Delete "${deleteTarget.bundle.name}"?`
              : 'Confirm Deletion'
        }
        description={
          deleteTarget?.type === 'equipment'
            ? `This permanently removes ${deleteTarget.item.assetTag} (${deleteTarget.item.model}) from your equipment fleet.`
            : 'This removes the combo package from your catalog. Existing bookings using this package will remain intact.'
        }
        confirmLabel={deleteTarget?.type === 'equipment' ? 'Delete Equipment' : 'Delete Package'}
        blockedMessage={
          blockingDeleteBookings.length > 0
            ? `Cannot delete this unit while it is assigned to active or reserved booking(s): ${blockingDeleteBookings
                .map((b) => b.invoiceNumber)
                .join(', ')}. Complete the return or cancel the reservation first.`
            : null
        }
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
