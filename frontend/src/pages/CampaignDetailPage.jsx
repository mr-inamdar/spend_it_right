import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  IndianRupee,
  MapPin,
  Package,
  Pencil,
  ShieldAlert,
  Target,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import LoadingState from '../components/LoadingState';
import StatCard from '../components/StatCard';
import { CAMPAIGN_STATUSES } from '../constants/campaigns';
import {
  deleteCampaign,
  getCampaign,
  updateCampaignStatus,
} from '../services/dashboardService';
import {
  calculateDurationDays,
  extractApiError,
  formatDate,
  formatINR,
  formatNumber,
  getObjectiveBadgeClass,
  getStatusBadgeClass,
} from '../utils/format';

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

function DetailRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-lavender/10 bg-obsidian/50 p-3.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-lavender/15 bg-violet-accent/15 text-lavender">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
          {label}
        </p>
        <p className="mt-0.5 break-words text-sm text-white">
          {value || <span className="text-ink-secondary/60">Not specified</span>}
        </p>
      </div>
    </div>
  );
}

export default function CampaignDetailPage({ onChanged }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [campaign, setCampaign] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [feedback, setFeedback] = useState(location.state?.feedback || null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => {
    if (location.state?.feedback) {
      setFeedback(location.state.feedback);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  const loadCampaign = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getCampaign(id);
      setCampaign(data);
    } catch (err) {
      if (err?.response?.status === 404) {
        setError('This campaign could not be found. It may have been deleted.');
      } else {
        setError(extractApiError(err, 'Failed to load campaign details.'));
      }
      setCampaign(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCampaign();
  }, [loadCampaign]);

  async function handleStatusChange(newStatus) {
    if (!campaign) return;
    setStatusBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await updateCampaignStatus(campaign.id, newStatus);
      setCampaign(updated);
      setFeedback(`Campaign status updated to ${updated.status}.`);
      onChanged?.();
    } catch (err) {
      setError(extractApiError(err, 'Failed to update campaign status.'));
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!campaign) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const result = await deleteCampaign(campaign.id);
      if (result?.deleted) {
        onChanged?.();
        navigate('/campaigns', {
          replace: true,
          state: { feedback: `Deleted campaign "${campaign.name}".` },
        });
      } else {
        setDeleteError('Server did not confirm deletion. Please try again.');
      }
    } catch (err) {
      setDeleteError(extractApiError(err, `Failed to delete "${campaign.name}".`));
    } finally {
      setDeleteBusy(false);
    }
  }

  if (loading) {
    return <LoadingState label="Loading campaign details…" />;
  }

  if (!campaign) {
    return (
      <div className="space-y-4">
        <Link
          to="/campaigns"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-lavender transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Campaigns</span>
        </Link>
        <EmptyState
          icon={AlertTriangle}
          title="Campaign unavailable"
          description={error || 'Unable to display this campaign.'}
          action={
            <Link to="/campaigns" className="accent-button px-4 py-2 text-xs">
              View All Campaigns
            </Link>
          }
        />
      </div>
    );
  }

  const durationDays = calculateDurationDays(campaign.start_date, campaign.end_date);
  const spendPct =
    campaign.budget > 0 ? Math.min(100, Math.round((campaign.spent / campaign.budget) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/campaigns"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-lavender transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Campaigns</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/campaigns/${campaign.id}/edit`}
            className="ghost-button inline-flex items-center gap-2 px-4 py-2 text-xs font-medium"
          >
            <Pencil className="h-3.5 w-3.5 text-lavender" aria-hidden="true" />
            <span>Edit Campaign</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 px-4 py-2 text-xs font-medium text-status-danger transition hover:bg-status-danger/20"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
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
          className="flex items-center gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-xs text-status-danger"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Header Card */}
      <GlassCard className="p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getStatusBadgeClass(
                  campaign.status
                )}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(campaign.status)}`} />
                {campaign.status}
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getObjectiveBadgeClass(
                  campaign.objective
                )}`}
              >
                {campaign.objective}
              </span>
              <span className="inline-flex rounded-full border border-lavender/20 bg-lavender/10 px-2.5 py-0.5 text-[11px] font-medium text-lavender">
                {campaign.preferred_platform}
              </span>
              {campaign.is_demo ? (
                <span className="rounded-full border border-status-warning/25 bg-status-warning/10 px-2.5 py-0.5 text-[11px] font-medium text-status-warning">
                  Demo Seed
                </span>
              ) : null}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {campaign.name}
            </h1>
            <p className="text-sm text-ink-secondary">
              {[campaign.brand_name, campaign.product_service, campaign.category]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <div className="flex flex-col gap-1.5 sm:items-end">
            <label htmlFor="detail-status" className="text-[11px] font-medium uppercase tracking-wider text-ink-secondary">
              Update Status
            </label>
            <select
              id="detail-status"
              disabled={statusBusy}
              value={campaign.status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className={`rounded-xl border px-3 py-2 text-xs font-medium outline-none ${getStatusBadgeClass(
                campaign.status
              )} bg-obsidian/90 disabled:opacity-60`}
            >
              {CAMPAIGN_STATUSES.map((st) => (
                <option key={st} value={st} className="bg-obsidian text-white">
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 border-t border-lavender/10 pt-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
            Campaign Description
          </p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
            {campaign.description || 'No description provided yet. Edit this campaign to add a creative brief and deliverables.'}
          </p>
        </div>
      </GlassCard>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Budget (INR)"
          value={formatINR(campaign.budget)}
          subtitle={`${formatINR(campaign.spent)} spent (${spendPct}%)`}
          icon={IndianRupee}
          accent="lavender"
        />
        <StatCard
          title="Predicted Reach"
          value={formatNumber(campaign.predicted_reach, true)}
          subtitle={`${formatNumber(campaign.predicted_views, true)} est. views`}
          icon={TrendingUp}
          accent="success"
        />
        <StatCard
          title="Estimated ROI"
          value={`${campaign.roi_estimate}x`}
          subtitle={`${formatNumber(campaign.actual_views, true)} actual views`}
          icon={Target}
          accent="success"
        />
        <StatCard
          title="Risk Profile"
          value={campaign.risk_level}
          subtitle={`Category: ${campaign.category}`}
          icon={ShieldAlert}
          accent={campaign.risk_level === 'High' ? 'warning' : 'lavender'}
        />
      </div>

      {/* Campaign Details Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GlassCard className="p-6">
          <h2 className="mb-4 text-base font-semibold text-white">Campaign Profile</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailRow icon={Building2} label="Brand Name" value={campaign.brand_name} />
            <DetailRow icon={Package} label="Product / Service" value={campaign.product_service} />
            <DetailRow icon={Target} label="Objective" value={campaign.objective} />
            <DetailRow icon={Globe} label="Preferred Platform" value={campaign.preferred_platform} />
            <DetailRow icon={Users} label="Target Audience" value={campaign.target_audience} />
            <DetailRow icon={MapPin} label="Target Location" value={campaign.target_location} />
          </div>
        </GlassCard>

        <GlassCard className="p-6">
          <h2 className="mb-4 text-base font-semibold text-white">Schedule &amp; Budget Utilization</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <DetailRow icon={Calendar} label="Start Date" value={formatDate(campaign.start_date)} />
            <DetailRow icon={Calendar} label="End Date" value={formatDate(campaign.end_date)} />
            <DetailRow
              icon={Clock}
              label="Duration"
              value={durationDays ? `${durationDays} ${durationDays === 1 ? 'day' : 'days'}` : null}
            />
            <DetailRow icon={Building2} label="Workspace" value={campaign.workspace} />
          </div>

          <div className="mt-5 rounded-xl border border-lavender/10 bg-obsidian/50 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-ink-secondary">Budget Spent</span>
              <span className="font-mono text-white">
                {formatINR(campaign.spent)} / {formatINR(campaign.budget)} ({spendPct}%)
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-lavender/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-accent to-lavender transition-all"
                style={{ width: `${spendPct}%` }}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
            <span>Created: {formatDate(campaign.created_at)}</span>
            <span>Updated: {formatDate(campaign.updated_at || campaign.created_at)}</span>
          </div>
        </GlassCard>
      </div>

      <ConfirmDeleteModal
        open={deleteOpen}
        itemName={campaign.name}
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => {
          if (!deleteBusy) {
            setDeleteOpen(false);
            setDeleteError(null);
          }
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
