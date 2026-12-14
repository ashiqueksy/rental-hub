import { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Wrench, X } from 'lucide-react';
import { useRental } from '../context/RentalContext';
import type { MaintenancePriority } from '../types/rental';
import { formatCurrency, getTodayIso, validateMaintenanceInput } from '../utils/rentalLogic';
import { MaintenanceStatusText, PriorityText } from './StatusText';

export function MaintenanceView() {
  const { equipment, maintenance, settings, addMaintenanceTicket, resolveMaintenanceTicket } =
    useRental();
  const sym = settings.currencySymbol;

  const [filter, setFilter] = useState<'all' | 'active' | 'resolved'>('all');
  const [showModal, setShowModal] = useState(false);

  const [equipmentId, setEquipmentId] = useState('');
  const [issueTitle, setIssueTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<MaintenancePriority>('medium');
  const [estimatedCost, setEstimatedCost] = useState(500);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return maintenance.filter((m) => {
      if (filter === 'active') return m.status !== 'resolved';
      if (filter === 'resolved') return m.status === 'resolved';
      return true;
    });
  }, [maintenance, filter]);

  const openModal = () => {
    const firstAvailable = equipment.find((e) => e.status === 'available') ?? equipment[0];
    setEquipmentId(firstAvailable?.id ?? '');
    setIssueTitle('');
    setDescription('');
    setPriority('medium');
    setEstimatedCost(500);
    setError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateMaintenanceInput({
      equipmentId,
      issueTitle,
      estimatedCost: Number(estimatedCost),
    });
    if (err) {
      setError(err);
      return;
    }
    const unit = equipment.find((eq) => eq.id === equipmentId);
    if (!unit) {
      setError('Select a valid equipment unit.');
      return;
    }
    setError(null);
    await addMaintenanceTicket({
      equipmentId: unit.id,
      equipmentName: unit.name,
      issueTitle: issueTitle.trim(),
      description: description.trim().slice(0, 500),
      priority,
      status: 'open',
      estimatedCost: Math.max(0, Math.round(Number(estimatedCost))),
      reportedDate: getTodayIso(),
    });
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              ['all', `All Tickets (${maintenance.length})`],
              ['active', `Open (${maintenance.filter((m) => m.status !== 'resolved').length})`],
              [
                'resolved',
                `Resolved (${maintenance.filter((m) => m.status === 'resolved').length})`,
              ],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === k
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Log Service Ticket
        </button>
      </div>

      {/* Tickets List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Wrench className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-900">No service tickets in this view</p>
            <p className="text-xs text-slate-500">
              Log DualSense stick drift repairs, VR lens cleaning, projector lamp maintenance, or
              speaker checks here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Equipment</th>
                  <th className="py-3 px-4">Issue Details</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Reported</th>
                  <th className="py-3 px-4 text-right">Est. Cost</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-5 font-medium text-slate-900 whitespace-nowrap">
                      {t.equipmentName}
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="font-medium text-slate-900 text-xs">{t.issueTitle}</div>
                      {t.description && (
                        <div className="text-xs text-slate-500 mt-0.5">{t.description}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <PriorityText priority={t.priority} />
                    </td>
                    <td className="py-3.5 px-4">
                      <MaintenanceStatusText status={t.status} />
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      <div>{t.reportedDate}</div>
                      {t.resolvedDate && (
                        <div className="text-emerald-700">Done {t.resolvedDate}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(t.estimatedCost, sym)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {t.status !== 'resolved' ? (
                        <button
                          type="button"
                          onClick={() => void resolveMaintenanceTicket(t.id)}
                          aria-label={`Mark ${t.issueTitle} resolved`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Resolved
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Closed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log Maintenance Ticket Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mt-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="mt-modal-title" className="text-base font-semibold text-slate-900">
                Log Equipment Maintenance
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close maintenance modal"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="mt-eq" className="block text-xs font-medium text-slate-700 mb-1">
                  Equipment Unit *
                </label>
                <select
                  id="mt-eq"
                  value={equipmentId}
                  onChange={(e) => setEquipmentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {equipment.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.assetTag} — {eq.name} ({eq.status})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Logging a ticket automatically flags this unit as In Service until resolved.
                </p>
              </div>

              <div>
                <label htmlFor="mt-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Issue Summary *
                </label>
                <input
                  id="mt-title"
                  type="text"
                  required
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  placeholder="e.g., DualSense R2 trigger spring repair"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="mt-prio" className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    id="mt-prio"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as MaintenancePriority)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="mt-cost" className="block text-xs font-medium text-slate-700 mb-1">
                    Estimated Cost ({sym})
                  </label>
                  <input
                    id="mt-cost"
                    type="number"
                    min={0}
                    value={estimatedCost}
                    onChange={(e) => setEstimatedCost(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mt-desc" className="block text-xs font-medium text-slate-700 mb-1">
                  Technician Notes
                </label>
                <textarea
                  id="mt-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Spare parts required, service vendor details, or test notes..."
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
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Create Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
