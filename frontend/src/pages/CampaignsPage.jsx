import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Eye,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import LoadingState from '../components/LoadingState';
import {
  CAMPAIGN_OBJECTIVES,
  CAMPAIGN_PLATFORMS,
  CAMPAIGN_STATUSES,
} from '../constants/campaigns';
import {
  deleteCampaign,
  listCampaigns,
  updateCampaignStatus,
} from '../services/dashboardService';
import {
  extractApiError,
  formatDate,
  formatINR,
  getObjectiveBadgeClass,
  getStatusBadgeClass,
} from '../utils/format';

const STATUS_FILTERS = ['All', ...CAMPAIGN_STATUSES];

function statusDotClass(status) {
  switch (status) {
    case 'Active':
    case 'Completed':
      return 'bg-status-success';
    case 'Optimizing':
    case 'Planning':
      return 'bg-status-warning';
    case 'Paused':
      return 'bg-status-danger';
    default:
      return 'bg-lavender';
  }
}

export default function CampaignsPage({ refreshKey, onChanged }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [campaigns, setCampaigns] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [objectiveFilter, setObjectiveFilter] = useState('All');
  const [platformFilter, setPlatformFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(location.state?.feedback || null);
  const [busyId, setBusyId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => {
    if (location.state?.feedback) {
      setFeedback(location.state.feedback);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listCampaigns({
        status: statusFilter !== 'All' ? statusFilter : undefined,
        objective: objectiveFilter !== 'All' ? objectiveFilter : undefined,
        platform: platformFilter !== 'All' ? platformFilter : undefined,
        search: search.trim() || undefined,
      });
      setCampaigns(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load campaigns from the backend.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, objectiveFilter, platformFilter, search]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function handleStatusChange(campaign, newStatus) {
    setBusyId(campaign.id);
    setError(null);
    setFeedback(null);
    try {
      const updated = await updateCampaignStatus(campaign.id, newStatus);
      setCampaigns((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setFeedback(`Updated "${updated.name}" status to ${updated.status}.`);
      if (statusFilter !== 'All' && updated.status !== statusFilter) {
        await load();
      }
      onChanged?.();
    } catch (err) {
      setError(extractApiError(err, `Failed to update status for "${campaign.name}".`));
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const result = await deleteCampaign(deleteTarget.id);
      if (result?.deleted) {
        const deletedName = deleteTarget.name;
        setDeleteTarget(null);
        setFeedback(`Deleted campaign "${deletedName}".`);
        await load();
        onChanged?.();
      } else {
        setDeleteError('Server did not confirm deletion. Please try again.');
      }
    } catch (err) {
      setDeleteError(extractApiError(err, `Failed to delete "${deleteTarget.name}".`));
    } finally {
      setDeleteBusy(false);
    }
  }

  const hasFilters =
    statusFilter !== 'All' ||
    objectiveFilter !== 'All' ||
    platformFilter !== 'All' ||
    Boolean(search.trim());

  function clearFilters() {
    setStatusFilter('All');
    setObjectiveFilter('All');
    setPlatformFilter('All');
    setSearch('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Campaigns</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Create, inspect, edit, and manage creator campaigns, INR budgets, objectives, and schedules.
          </p>
        </div>
        <Link
          to="/campaigns/new"
          className="accent-button inline-flex w-fit items-center gap-2 px-4 py-2.5 text-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Campaign</span>
        </Link>
      </div>

      {feedback ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-status-success/30 bg-status-success/10 px-4 py-3 text-xs text-status-success"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="rounded p-0.5 hover:bg-status-success/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-xs text-status-danger"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={load}
            className="rounded-lg border border-status-danger/30 px-2.5 py-1 text-[11px] font-medium hover:bg-status-danger/20"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Filters */}
      <GlassCard className="p-4">
        <div className="flex flex-col gap-3">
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
                placeholder="Search name, brand, location…"
                className="w-full rounded-xl border border-lavender/15 bg-obsidian/70 py-2 pl-9 pr-3 text-xs text-white placeholder-ink-secondary/60 outline-none focus:border-lavender/40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-lavender/10 pt-3">
            <div className="flex items-center gap-2">
              <label htmlFor="filter-objective" className="text-[11px] font-medium text-ink-secondary">
                Objective
              </label>
              <select
                id="filter-objective"
                value={objectiveFilter}
                onChange={(e) => setObjectiveFilter(e.target.value)}
                className="rounded-lg border border-lavender/15 bg-obsidian/80 px-2.5 py-1.5 text-xs text-white outline-none focus:border-lavender/40"
              >
                <option value="All" className="bg-obsidian">All Objectives</option>
                {CAMPAIGN_OBJECTIVES.map((obj) => (
                  <option key={obj} value={obj} className="bg-obsidian">
                    {obj}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="filter-platform" className="text-[11px] font-medium text-ink-secondary">
                Platform
              </label>
              <select
                id="filter-platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="rounded-lg border border-lavender/15 bg-obsidian/80 px-2.5 py-1.5 text-xs text-white outline-none focus:border-lavender/40"
              >
                <option value="All" className="bg-obsidian">All Platforms</option>
                {CAMPAIGN_PLATFORMS.map((plat) => (
                  <option key={plat} value={plat} className="bg-obsidian">
                    {plat}
                  </option>
                ))}
              </select>
            </div>

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-lavender transition hover:text-white"
              >
                Clear filters
              </button>
            ) : null}

            <span className="ml-auto font-mono text-[11px] text-ink-secondary">
              {campaigns.length} {campaigns.length === 1 ? 'campaign' : 'campaigns'}
            </span>
          </div>
        </div>
      </GlassCard>

      {loading ? (
        <LoadingState label="Loading campaigns…" />
      ) : campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title={hasFilters ? 'No campaigns match your filters' : 'No campaigns yet'}
          description={
            hasFilters
              ? 'Try clearing your filters or create a new campaign.'
              : 'Launch your first creator campaign with objectives, target audience, INR budget, and schedule.'
          }
          action={
            hasFilters ? (
              <button type="button" onClick={clearFilters} className="ghost-button px-4 py-2 text-xs font-medium">
                Clear Filters
              </button>
            ) : (
              <Link to="/campaigns/new" className="accent-button px-4 py-2 text-xs">
                Create Campaign
              </Link>
            )
          }
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead>
                <tr className="border-b border-lavender/10 text-[11px] uppercase tracking-wider text-ink-secondary">
                  <th scope="col" className="px-5 py-3 font-medium">Campaign &amp; Brand</th>
                  <th scope="col" className="px-4 py-3 font-medium">Objective / Platform</th>
                  <th scope="col" className="px-4 py-3 font-medium">Budget (INR)</th>
                  <th scope="col" className="px-4 py-3 font-medium">Schedule</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">ROI / Risk</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-lavender/10">
                {campaigns.map((c) => (
                  <tr key={c.id} className="transition hover:bg-lavender/5">
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/campaigns/${c.id}`}
                          className="font-medium text-white transition hover:text-lavender"
                        >
                          {c.name}
                        </Link>
                        {c.is_demo ? (
                          <span className="rounded border border-lavender/20 px-1.5 py-0.5 text-[10px] text-ink-secondary">
                            Demo
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {[c.brand_name, c.product_service].filter(Boolean).join(' · ') || c.category}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${getObjectiveBadgeClass(
                          c.objective
                        )}`}
                      >
                        {c.objective || 'Brand Awareness'}
                      </span>
                      <p className="mt-1 text-xs text-ink-secondary">
                        {c.preferred_platform || 'Instagram'}
                      </p>
                    </td>

                    <td className="px-4 py-4 font-mono text-xs text-white">
                      {formatINR(c.budget)}
                    </td>

                    <td className="px-4 py-4 text-xs text-ink-secondary">
                      {c.start_date || c.end_date ? (
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <Calendar className="h-3.5 w-3.5 text-lavender/80" aria-hidden="true" />
                          <span>
                            {formatDate(c.start_date)} – {formatDate(c.end_date)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-ink-secondary/60">Dates not set</span>
                      )}
                    </td>

                    <td className="px-4 py-4">
                      <div className="inline-flex items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass(c.status)}`}
                          aria-hidden="true"
                        />
                        <select
                          aria-label={`Change status for ${c.name}`}
                          disabled={busyId === c.id}
                          value={c.status}
                          onChange={(e) => handleStatusChange(c, e.target.value)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium outline-none ${getStatusBadgeClass(
                            c.status
                          )} bg-obsidian/90 disabled:opacity-60`}
                        >
                          {CAMPAIGN_STATUSES.map((opt) => (
                            <option key={opt} value={opt} className="bg-obsidian text-white">
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <p className="font-mono text-xs text-status-success">{c.roi_estimate}x ROI</p>
                      <span
                        className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${getStatusBadgeClass(
                          c.risk_level
                        )}`}
                      >
                        {c.risk_level} Risk
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/campaigns/${c.id}`}
                          aria-label={`View ${c.name}`}
                          title="View details"
                          className="rounded-lg p-1.5 text-ink-secondary transition hover:bg-lavender/10 hover:text-white"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Link
                          to={`/campaigns/${c.id}/edit`}
                          aria-label={`Edit ${c.name}`}
                          title="Edit campaign"
                          className="rounded-lg p-1.5 text-ink-secondary transition hover:bg-lavender/10 hover:text-lavender"
                        >
                          <Pencil className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(c);
                          }}
                          aria-label={`Delete ${c.name}`}
                          title="Delete campaign"
                          className="rounded-lg p-1.5 text-ink-secondary transition hover:bg-status-danger/15 hover:text-status-danger disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        itemName={deleteTarget?.name}
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => {
          if (!deleteBusy) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
