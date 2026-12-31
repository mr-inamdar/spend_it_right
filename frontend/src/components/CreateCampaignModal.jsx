import { useEffect, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { createCampaign } from '../services/dashboardService';

const CATEGORIES = [
  'Tech & AI',
  'Beauty & Skincare',
  'Fitness & Wellness',
  'Gaming',
  'Fashion',
];

const STATUSES = ['Planning', 'Active', 'Optimizing'];

export default function CreateCampaignModal({
  open,
  workspace,
  onClose,
  onCreated,
}) {
  const [form, setForm] = useState({
    name: '',
    category: 'Tech & AI',
    status: 'Planning',
    budget: '25000',
    target_audience: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    const parsedBudget = Number(form.budget);
    if (!form.name.trim() || !form.target_audience.trim() || !parsedBudget || parsedBudget <= 0) {
      setError('Please enter a campaign name, target audience, and valid budget.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCampaign({
        name: form.name.trim(),
        category: form.category,
        status: form.status,
        budget: parsedBudget,
        target_audience: form.target_audience.trim(),
        workspace,
      });
      setForm({
        name: '',
        category: 'Tech & AI',
        status: 'Planning',
        budget: '25000',
        target_audience: '',
      });
      onCreated?.(created);
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to create campaign.');
    } finally {
      setSubmitting(false);
    }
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
      <div className="glass-card relative z-10 w-full max-w-lg p-6 shadow-glow">
        <div className="flex items-start justify-between gap-4 border-b border-lavender/10 pb-4">
          <div>
            <h2 id="create-campaign-title" className="text-lg font-semibold text-white">
              Create New Campaign
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Reach, views, ROI, and risk are estimated automatically by the backend.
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error ? (
            <div className="rounded-xl border border-status-danger/30 bg-status-danger/10 px-3.5 py-2.5 text-xs text-status-danger">
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="camp-name" className="block text-xs font-medium text-ink-secondary">
              Campaign Name
            </label>
            <input
              id="camp-name"
              type="text"
              required
              placeholder="e.g. Orion Audio Spring Launch"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3.5 py-2.5 text-sm text-white placeholder-ink-secondary/60 outline-none transition focus:border-lavender/50 focus:ring-2 focus:ring-violet-accent/25"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="camp-category" className="block text-xs font-medium text-ink-secondary">
                Category
              </label>
              <select
                id="camp-category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-lavender/50"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="camp-status" className="block text-xs font-medium text-ink-secondary">
                Initial Status
              </label>
              <select
                id="camp-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-lavender/50"
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="camp-budget" className="block text-xs font-medium text-ink-secondary">
                Budget (USD)
              </label>
              <input
                id="camp-budget"
                type="number"
                min="1000"
                step="500"
                required
                value={form.budget}
                onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-lavender/50"
              />
            </div>
            <div>
              <label htmlFor="camp-audience" className="block text-xs font-medium text-ink-secondary">
                Target Audience
              </label>
              <input
                id="camp-audience"
                type="text"
                required
                placeholder="e.g. Developers, 22-38"
                value={form.target_audience}
                onChange={(e) => setForm((f) => ({ ...f, target_audience: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3.5 py-2.5 text-sm text-white placeholder-ink-secondary/60 outline-none transition focus:border-lavender/50"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="ghost-button px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="accent-button inline-flex items-center gap-2 px-4 py-2 text-sm"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitting ? 'Creating…' : 'Create Campaign'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
