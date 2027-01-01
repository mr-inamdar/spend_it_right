import { useEffect } from 'react';
import { X } from 'lucide-react';
import { createCampaign } from '../services/dashboardService';
import CampaignForm from './CampaignForm';

export default function CreateCampaignModal({
  open,
  workspace,
  onClose,
  onCreated,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleCreate(payload) {
    const created = await createCampaign(payload);
    onCreated?.(created);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-campaign-title"
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="glass-card relative z-10 max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6 shadow-glow">
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-lavender/10 pb-4">
          <div>
            <h2 id="create-campaign-title" className="text-lg font-semibold text-white">
              Create New Campaign
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Configure your campaign brief, target audience, INR budget, and schedule. Reach and ROI are calculated by the backend.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-ink-secondary transition hover:bg-lavender/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <CampaignForm
          mode="create"
          workspace={workspace}
          submitLabel="Create Campaign"
          onSubmit={handleCreate}
          onCancel={onClose}
        />
      </div>
    </div>
  );
}
