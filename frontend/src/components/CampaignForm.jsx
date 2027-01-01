import { useEffect, useMemo, useState } from 'react';
import { Calendar, IndianRupee, Loader2, Save, Plus } from 'lucide-react';
import {
  CAMPAIGN_CATEGORIES,
  CAMPAIGN_OBJECTIVES,
  CAMPAIGN_PLATFORMS,
  CAMPAIGN_STATUSES,
} from '../constants/campaigns';
import { calculateDurationDays, extractApiError, formatINR } from '../utils/format';

function buildInitialState(initialValues, workspace) {
  return {
    name: initialValues?.name || '',
    brand_name: initialValues?.brand_name || '',
    product_service: initialValues?.product_service || '',
    description: initialValues?.description || '',
    objective: initialValues?.objective || 'Brand Awareness',
    category: initialValues?.category || 'Tech & AI',
    status: initialValues?.status || 'Planning',
    target_audience: initialValues?.target_audience || '',
    target_location: initialValues?.target_location || '',
    preferred_platform: initialValues?.preferred_platform || 'Instagram',
    budget:
      initialValues?.budget !== undefined && initialValues?.budget !== null
        ? String(initialValues.budget)
        : '',
    start_date: initialValues?.start_date ? String(initialValues.start_date).slice(0, 10) : '',
    end_date: initialValues?.end_date ? String(initialValues.end_date).slice(0, 10) : '',
    workspace: initialValues?.workspace || workspace || 'Apex Studio · Q4',
  };
}

function validateForm(form) {
  const errors = {};

  const name = form.name.trim();
  if (!name) {
    errors.name = 'Campaign name cannot be empty.';
  } else if (name.length < 2) {
    errors.name = 'Campaign name must be at least 2 characters.';
  }

  if (!form.brand_name.trim()) {
    errors.brand_name = 'Brand name is required.';
  }

  if (!form.product_service.trim()) {
    errors.product_service = 'Product or service is required.';
  }

  if (!CAMPAIGN_OBJECTIVES.includes(form.objective)) {
    errors.objective = 'Select a valid campaign objective.';
  }

  const audience = form.target_audience.trim();
  if (!audience) {
    errors.target_audience = 'Target audience is required.';
  } else if (audience.length < 2) {
    errors.target_audience = 'Target audience must be at least 2 characters.';
  }

  const location = form.target_location.trim();
  if (!location) {
    errors.target_location = 'Target location is required.';
  } else if (location.length < 2) {
    errors.target_location = 'Target location must be at least 2 characters.';
  }

  if (!CAMPAIGN_PLATFORMS.includes(form.preferred_platform)) {
    errors.preferred_platform = 'Select a preferred platform.';
  }

  const rawBudget = form.budget.trim();
  const parsedBudget = Number(rawBudget);
  if (!rawBudget) {
    errors.budget = 'Total budget in INR is required.';
  } else if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
    errors.budget = 'Budget must be a positive amount greater than ₹0.';
  } else if (parsedBudget > 1_000_000_000) {
    errors.budget = 'Budget cannot exceed ₹1,00,00,00,000.';
  }

  if (!form.start_date) {
    errors.start_date = 'Start date is required.';
  }

  if (!form.end_date) {
    errors.end_date = 'End date is required.';
  }

  if (form.start_date && form.end_date && form.end_date < form.start_date) {
    errors.end_date = 'End date must not precede start date.';
  }

  return errors;
}

const INPUT_BASE =
  'mt-1.5 w-full rounded-xl border bg-obsidian/70 px-3.5 py-2.5 text-sm text-white placeholder-ink-secondary/60 outline-none transition focus:ring-2 focus:ring-violet-accent/25';

function fieldBorderClass(hasError) {
  return hasError
    ? 'border-status-danger/60 focus:border-status-danger'
    : 'border-lavender/15 focus:border-lavender/50';
}

export default function CampaignForm({
  mode = 'create',
  initialValues = null,
  workspace,
  submitLabel,
  onSubmit,
  onCancel,
}) {
  const [form, setForm] = useState(() => buildInitialState(initialValues, workspace));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(buildInitialState(initialValues, workspace));
    setFieldErrors({});
    setSubmitError(null);
  }, [initialValues, workspace]);

  const durationDays = useMemo(
    () => calculateDurationDays(form.start_date, form.end_date),
    [form.start_date, form.end_date]
  );

  const budgetNumber = Number(form.budget);
  const showBudgetPreview = Number.isFinite(budgetNumber) && budgetNumber > 0;

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (key === 'start_date' && fieldErrors.end_date && form.end_date >= value) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.end_date;
        return next;
      });
    }
    if (submitError) setSubmitError(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);

    const errors = validateForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('Please fix the highlighted validation errors before submitting.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      brand_name: form.brand_name.trim(),
      product_service: form.product_service.trim(),
      description: form.description.trim(),
      objective: form.objective,
      category: form.category,
      status: form.status,
      target_audience: form.target_audience.trim(),
      target_location: form.target_location.trim(),
      preferred_platform: form.preferred_platform,
      budget: Number(form.budget),
      start_date: form.start_date,
      end_date: form.end_date,
      workspace: form.workspace,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (Array.isArray(detail)) {
        const mapped = {};
        for (const item of detail) {
          const fieldKey = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
          if (fieldKey && typeof fieldKey === 'string' && fieldKey in form) {
            mapped[fieldKey] = String(item.msg || 'Invalid value').replace(/^Value error,\s*/i, '');
          }
        }
        if (Object.keys(mapped).length > 0) setFieldErrors(mapped);
      }
      setSubmitError(extractApiError(err, `Failed to ${mode === 'edit' ? 'update' : 'create'} campaign.`));
    } finally {
      setSubmitting(false);
    }
  }

  const isEdit = mode === 'edit';
  const effectiveSubmitLabel = submitLabel || (isEdit ? 'Save Changes' : 'Create Campaign');

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {submitError ? (
        <div
          role="alert"
          className="rounded-xl border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-xs leading-relaxed text-status-danger"
        >
          {submitError}
        </div>
      ) : null}

      {/* Core Identity */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="camp-name" className="block text-xs font-medium text-ink-secondary">
            Campaign Name <span className="text-status-danger">*</span>
          </label>
          <input
            id="camp-name"
            type="text"
            placeholder="e.g. Orion Audio Spring Launch"
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.name)}`}
          />
          {fieldErrors.name ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.name}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-brand" className="block text-xs font-medium text-ink-secondary">
            Brand Name <span className="text-status-danger">*</span>
          </label>
          <input
            id="camp-brand"
            type="text"
            placeholder="e.g. Orion Audio"
            value={form.brand_name}
            onChange={(e) => updateField('brand_name', e.target.value)}
            aria-invalid={Boolean(fieldErrors.brand_name)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.brand_name)}`}
          />
          {fieldErrors.brand_name ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.brand_name}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-product" className="block text-xs font-medium text-ink-secondary">
            Product / Service <span className="text-status-danger">*</span>
          </label>
          <input
            id="camp-product"
            type="text"
            placeholder="e.g. Wireless Noise-Cancelling Headphones"
            value={form.product_service}
            onChange={(e) => updateField('product_service', e.target.value)}
            aria-invalid={Boolean(fieldErrors.product_service)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.product_service)}`}
          />
          {fieldErrors.product_service ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.product_service}</p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="camp-description" className="block text-xs font-medium text-ink-secondary">
            Campaign Description
          </label>
          <textarea
            id="camp-description"
            rows={3}
            placeholder="Describe key messaging, deliverables, creator expectations, and success criteria…"
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
            className={`${INPUT_BASE} resize-y ${fieldBorderClass(fieldErrors.description)}`}
          />
          {fieldErrors.description ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.description}</p>
          ) : null}
        </div>
      </div>

      {/* Strategy & Targeting */}
      <div className="grid grid-cols-1 gap-4 border-t border-lavender/10 pt-5 sm:grid-cols-2">
        <div>
          <label htmlFor="camp-objective" className="block text-xs font-medium text-ink-secondary">
            Campaign Objective <span className="text-status-danger">*</span>
          </label>
          <select
            id="camp-objective"
            value={form.objective}
            onChange={(e) => updateField('objective', e.target.value)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.objective)}`}
          >
            {CAMPAIGN_OBJECTIVES.map((obj) => (
              <option key={obj} value={obj} className="bg-obsidian text-white">
                {obj}
              </option>
            ))}
          </select>
          {fieldErrors.objective ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.objective}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-platform" className="block text-xs font-medium text-ink-secondary">
            Preferred Platform <span className="text-status-danger">*</span>
          </label>
          <select
            id="camp-platform"
            value={form.preferred_platform}
            onChange={(e) => updateField('preferred_platform', e.target.value)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.preferred_platform)}`}
          >
            {CAMPAIGN_PLATFORMS.map((platform) => (
              <option key={platform} value={platform} className="bg-obsidian text-white">
                {platform}
              </option>
            ))}
          </select>
          {fieldErrors.preferred_platform ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.preferred_platform}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-audience" className="block text-xs font-medium text-ink-secondary">
            Target Audience <span className="text-status-danger">*</span>
          </label>
          <input
            id="camp-audience"
            type="text"
            placeholder="e.g. College students & young professionals, 18-28"
            value={form.target_audience}
            onChange={(e) => updateField('target_audience', e.target.value)}
            aria-invalid={Boolean(fieldErrors.target_audience)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.target_audience)}`}
          />
          {fieldErrors.target_audience ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.target_audience}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-location" className="block text-xs font-medium text-ink-secondary">
            Target Location <span className="text-status-danger">*</span>
          </label>
          <input
            id="camp-location"
            type="text"
            placeholder="e.g. Mumbai, Bengaluru, Delhi NCR"
            value={form.target_location}
            onChange={(e) => updateField('target_location', e.target.value)}
            aria-invalid={Boolean(fieldErrors.target_location)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.target_location)}`}
          />
          {fieldErrors.target_location ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.target_location}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-category" className="block text-xs font-medium text-ink-secondary">
            Industry Category
          </label>
          <select
            id="camp-category"
            value={form.category}
            onChange={(e) => updateField('category', e.target.value)}
            className={`${INPUT_BASE} ${fieldBorderClass(false)}`}
          >
            {CAMPAIGN_CATEGORIES.map((cat) => (
              <option key={cat} value={cat} className="bg-obsidian text-white">
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="camp-status" className="block text-xs font-medium text-ink-secondary">
            Campaign Status
          </label>
          <select
            id="camp-status"
            value={form.status}
            onChange={(e) => updateField('status', e.target.value)}
            className={`${INPUT_BASE} ${fieldBorderClass(false)}`}
          >
            {CAMPAIGN_STATUSES.map((st) => (
              <option key={st} value={st} className="bg-obsidian text-white">
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Budget & Schedule */}
      <div className="grid grid-cols-1 gap-4 border-t border-lavender/10 pt-5 sm:grid-cols-3">
        <div>
          <label htmlFor="camp-budget" className="block text-xs font-medium text-ink-secondary">
            Total Budget (INR) <span className="text-status-danger">*</span>
          </label>
          <div className="relative mt-1.5">
            <IndianRupee
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-lavender"
              aria-hidden="true"
            />
            <input
              id="camp-budget"
              type="number"
              min="1"
              step="any"
              placeholder="e.g. 150000"
              value={form.budget}
              onChange={(e) => updateField('budget', e.target.value)}
              aria-invalid={Boolean(fieldErrors.budget)}
              className={`w-full rounded-xl border bg-obsidian/70 py-2.5 pl-9 pr-3.5 text-sm text-white placeholder-ink-secondary/60 outline-none transition focus:ring-2 focus:ring-violet-accent/25 ${fieldBorderClass(
                fieldErrors.budget
              )}`}
            />
          </div>
          {fieldErrors.budget ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.budget}</p>
          ) : showBudgetPreview ? (
            <p className="mt-1 font-mono text-[11px] text-ink-secondary">
              Formatted: {formatINR(budgetNumber)}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-start-date" className="block text-xs font-medium text-ink-secondary">
            Start Date <span className="text-status-danger">*</span>
          </label>
          <input
            id="camp-start-date"
            type="date"
            value={form.start_date}
            onChange={(e) => updateField('start_date', e.target.value)}
            aria-invalid={Boolean(fieldErrors.start_date)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.start_date)}`}
          />
          {fieldErrors.start_date ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.start_date}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="camp-end-date" className="block text-xs font-medium text-ink-secondary">
            End Date <span className="text-status-danger">*</span>
          </label>
          <input
            id="camp-end-date"
            type="date"
            min={form.start_date || undefined}
            value={form.end_date}
            onChange={(e) => updateField('end_date', e.target.value)}
            aria-invalid={Boolean(fieldErrors.end_date)}
            className={`${INPUT_BASE} ${fieldBorderClass(fieldErrors.end_date)}`}
          />
          {fieldErrors.end_date ? (
            <p className="mt-1 text-xs text-status-danger">{fieldErrors.end_date}</p>
          ) : durationDays ? (
            <p className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-lavender">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              {durationDays} {durationDays === 1 ? 'day' : 'days'} duration
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-lavender/10 pt-5">
        {onCancel ? (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="ghost-button px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={submitting}
          className="accent-button inline-flex items-center gap-2 px-5 py-2.5 text-sm"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : isEdit ? (
            <Save className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{submitting ? (isEdit ? 'Saving…' : 'Creating…') : effectiveSubmitLabel}</span>
        </button>
      </div>
    </form>
  );
}
