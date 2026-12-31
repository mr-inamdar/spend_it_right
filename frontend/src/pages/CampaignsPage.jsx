import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Search, Trash2 } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import LoadingState from '../components/LoadingState';
import {
  deleteCampaign,
  listCampaigns,
  updateCampaignStatus,
} from '../services/dashboardService';
import { formatCurrency, formatNumber, getStatusBadgeClass } from '../utils/format';

const STATUS_FILTERS = ['All', 'Active', 'Optimizing', 'Planning', 'Completed', 'Paused'];
const STATUS_OPTIONS = ['Planning', 'Active', 'Optimizing', 'Completed', 'Paused'];

export default function CampaignsPage({ refreshKey, onNewCampaign, onChanged }) {
  const [campaigns, setCampaigns] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listCampaigns({
        status: statusFilter,
        search: search.trim() || undefined,
      });
      setCampaigns(data);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function handleStatusChange(id, newStatus) {
    setBusyId(id);
    try {
      await updateCampaignStatus(id, newStatus);
      await load();
      onChanged?.();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id) {
    setBusyId(id);
    try {
      await deleteCampaign(id);
      await load();
      onChanged?.();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Campaigns</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage budgets, statuses, reach forecasts, and risk profiles across all campaigns.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewCampaign}
          className="accent-button inline-flex w-fit items-center gap-2 px-4 py-2.5 text-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Campaign</span>
        </button>
      </div>

      {/* Filters */}
      <GlassCard className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === st
                    ? 'border-lavender/40 bg-violet-accent/25 text-white'
                    : 'border-transparent text-ink-secondary hover:bg-lavender/10 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="relative w-full md:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter campaigns…"
              className="w-full rounded-xl border border-lavender/15 bg-obsidian/70 py-2 pl-9 pr-3 text-xs text-white placeholder-ink-secondary/60 outline-none focus:border-lavender/40"
            />
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <LoadingState label="Loading campaigns…" />
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No campaigns match your filters"
          description="Try clearing the search query or create a new campaign to estimate reach and ROI."
          action={
            <button type="button" onClick={onNewCampaign} className="accent-button px-4 py-2 text-xs">
              Create Campaign
            </button>
          }
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-lavender/10 text-[11px] uppercase tracking-wider text-ink-secondary">
                  <th scope="col" className="px-6 py-3 font-medium">Campaign</th>
                  <th scope="col" className="px-6 py-3 font-medium">Budget</th>
                  <th scope="col" className="px-6 py-3 font-medium">Status</th>
                  <th scope="col" className="px-6 py-3 font-medium">Target Audience</th>
                  <th scope="col" className="px-6 py-3 font-medium">Est. ROI</th>
                  <th scope="col" className="px-6 py-3 font-medium">Risk</th>
                  <th scope="col" className="px-6 py-3 text-right font-medium">Predicted Reach</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-lavender/10">
                {campaigns.map((c) => (
                  <tr key={c.id} className="transition hover:bg-lavender/5">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-white">{c.name}</p>
                        {c.is_demo ? (
                          <span className="rounded border border-lavender/20 px-1.5 py-0.5 text-[10px] text-ink-secondary">
                            Demo
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-ink-secondary">{c.category}</p>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-white">
                      {formatCurrency(c.budget)}
                    </td>
                    <td className="px-6 py-4">
                      <select
                        aria-label={`Change status for ${c.name}`}
                        disabled={busyId === c.id}
                        value={c.status}
                        onChange={(e) => handleStatusChange(c.id, e.target.value)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium outline-none ${getStatusBadgeClass(
                          c.status
                        )} bg-obsidian/90`}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt} className="bg-obsidian text-white">
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-4 text-xs text-ink-secondary">{c.target_audience}</td>
                    <td className="px-6 py-4 font-mono text-xs text-status-success">
                      {c.roi_estimate}x
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getStatusBadgeClass(
                          c.risk_level
                        )}`}
                      >
                        {c.risk_level}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right font-mono text-xs text-lavender">
                      {formatNumber(c.predicted_reach, true)}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleDelete(c.id)}
                        aria-label={`Delete ${c.name}`}
                        className="rounded-lg p-1.5 text-ink-secondary transition hover:bg-status-danger/15 hover:text-status-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
