import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import CampaignForm from '../components/CampaignForm';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import LoadingState from '../components/LoadingState';
import {
  createCampaign,
  getCampaign,
  updateCampaign,
} from '../services/dashboardService';
import { extractApiError } from '../utils/format';

export default function CampaignFormPage({ mode = 'create', workspace, onChanged }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = mode === 'edit';

  const [initialCampaign, setInitialCampaign] = useState(null);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    if (!isEdit) {
      setInitialCampaign(null);
      setLoading(false);
      setLoadError(null);
      return;
    }

    let cancelled = false;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await getCampaign(id);
        if (!cancelled) setInitialCampaign(data);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err?.response?.status === 404
              ? 'This campaign could not be found.'
              : extractApiError(err, 'Failed to load campaign for editing.')
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  async function handleSubmit(payload) {
    if (isEdit) {
      const updated = await updateCampaign(id, payload);
      onChanged?.();
      navigate(`/campaigns/${updated.id}`, {
        replace: true,
        state: { feedback: `Saved changes to "${updated.name}".` },
      });
    } else {
      const created = await createCampaign(payload);
      onChanged?.();
      navigate(`/campaigns/${created.id}`, {
        replace: true,
        state: { feedback: `Created campaign "${created.name}".` },
      });
    }
  }

  const backTo = isEdit && id ? `/campaigns/${id}` : '/campaigns';

  if (loading) {
    return <LoadingState label="Loading campaign details…" />;
  }

  if (isEdit && (loadError || !initialCampaign)) {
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
          title="Cannot edit campaign"
          description={loadError || 'Campaign data could not be loaded.'}
          action={
            <Link to="/campaigns" className="accent-button px-4 py-2 text-xs">
              Return to Campaigns
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-2">
        <Link
          to={backTo}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-lavender transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isEdit ? 'Back to Campaign Details' : 'Back to Campaigns'}</span>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          {isEdit ? `Edit ${initialCampaign.name}` : 'Create New Campaign'}
        </h1>
        <p className="text-sm text-ink-secondary">
          {isEdit
            ? 'Update campaign brief, objective, targeting, INR budget, or schedule. Changes persist directly to SQLite.'
            : 'Fill in all required fields below to create a campaign and calculate reach, views, ROI, and risk estimates.'}
        </p>
      </div>

      <GlassCard className="p-6">
        <CampaignForm
          mode={isEdit ? 'edit' : 'create'}
          initialValues={initialCampaign}
          workspace={workspace}
          submitLabel={isEdit ? 'Save Changes' : 'Create Campaign'}
          onSubmit={handleSubmit}
          onCancel={() => navigate(backTo)}
        />
      </GlassCard>
    </div>
  );
}
