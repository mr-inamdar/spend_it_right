import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Cpu,
  Database,
  HelpCircle,
  Loader2,
  Play,
} from 'lucide-react';
import GlassCard from './GlassCard';
import { predictInfluencerPerformance } from '../services/dashboardService';
import { extractApiError, formatNumber } from '../utils/format';

const PREDICT_PLATFORMS = [
  'YouTube',
  'TikTok',
  'Instagram',
  'LinkedIn',
  'X (Twitter)',
  'Facebook',
];
const PREDICT_CATEGORIES = [
  'Tech & AI',
  'Beauty & Skincare',
  'Fitness & Wellness',
  'Gaming',
  'Fashion',
  'Lifestyle',
];

function scoreColor(score) {
  if (score >= 75) return 'text-status-success';
  if (score >= 55) return 'text-lavender';
  return 'text-status-warning';
}

export default function InfluencerPredictorPanel({ seedCreator = null }) {
  const [form, setForm] = useState({
    followers: '350000',
    avg_views: '120000',
    avg_likes: '6200',
    avg_comments: '340',
    engagement_rate: '5.8',
    platform: 'YouTube',
    category: 'Tech & AI',
    audience_relevance: '82',
  });
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!seedCreator) return;
    setForm({
      followers: String(seedCreator.followers ?? ''),
      avg_views: String(seedCreator.avg_views ?? ''),
      avg_likes: seedCreator.avg_likes != null ? String(seedCreator.avg_likes) : '',
      avg_comments: seedCreator.avg_comments != null ? String(seedCreator.avg_comments) : '',
      engagement_rate: String(seedCreator.engagement_rate ?? ''),
      platform: seedCreator.platform || 'YouTube',
      category: seedCreator.category || 'Tech & AI',
      audience_relevance: String(Math.round(seedCreator.audience_fit_score ?? 80)),
    });
    setResult(null);
    setError(null);
  }, [seedCreator]);

  function updateField(key, val) {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (error) setError(null);
  }

  async function handlePredict(e) {
    e.preventDefault();
    setError(null);

    const followersNum = Number(form.followers);
    const avgViewsNum = Number(form.avg_views);
    if (!form.followers.trim() || !Number.isFinite(followersNum) || followersNum < 0) {
      setError('Enter a valid non-negative followers count.');
      return;
    }
    if (!form.avg_views.trim() || !Number.isFinite(avgViewsNum) || avgViewsNum < 0) {
      setError('Enter a valid non-negative average views count.');
      return;
    }

    const toOptNum = (v) => (v.trim() === '' ? null : Number(v));

    setSubmitting(true);
    try {
      const payload = {
        followers: followersNum,
        avg_views: avgViewsNum,
        avg_likes: toOptNum(form.avg_likes),
        avg_comments: toOptNum(form.avg_comments),
        engagement_rate: toOptNum(form.engagement_rate),
        platform: form.platform,
        category: form.category,
        audience_relevance: toOptNum(form.audience_relevance),
      };
      const data = await predictInfluencerPerformance(payload);
      setResult(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to generate ML prediction.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Input Form */}
      <GlassCard className="p-5 sm:p-6 lg:col-span-5">
        <div className="mb-4 flex items-center gap-2">
          <Cpu className="h-5 w-5 text-lavender" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-white">ML Performance Predictor</h2>
            <p className="text-xs text-ink-secondary">
              {seedCreator
                ? `Loaded metrics from ${seedCreator.name} (${seedCreator.handle})`
                : 'Enter creator metrics or leave optional fields blank to test median imputation.'}
            </p>
          </div>
        </div>

        <form onSubmit={handlePredict} className="space-y-3.5">
          {error ? (
            <div role="alert" className="rounded-xl border border-status-danger/35 bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ml-followers" className="block text-[11px] font-medium text-ink-secondary">
                Followers *
              </label>
              <input
                id="ml-followers"
                type="number"
                min="0"
                step="1"
                value={form.followers}
                onChange={(e) => updateField('followers', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3 py-2 text-xs text-white outline-none focus:border-lavender/50"
              />
            </div>
            <div>
              <label htmlFor="ml-avg-views" className="block text-[11px] font-medium text-ink-secondary">
                Average Views *
              </label>
              <input
                id="ml-avg-views"
                type="number"
                min="0"
                step="1"
                value={form.avg_views}
                onChange={(e) => updateField('avg_views', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3 py-2 text-xs text-white outline-none focus:border-lavender/50"
              />
            </div>
            <div>
              <label htmlFor="ml-avg-likes" className="block text-[11px] font-medium text-ink-secondary">
                Avg Likes (optional)
              </label>
              <input
                id="ml-avg-likes"
                type="number"
                min="0"
                step="1"
                placeholder="Auto-impute"
                value={form.avg_likes}
                onChange={(e) => updateField('avg_likes', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3 py-2 text-xs text-white placeholder-ink-secondary/50 outline-none focus:border-lavender/50"
              />
            </div>
            <div>
              <label htmlFor="ml-avg-comments" className="block text-[11px] font-medium text-ink-secondary">
                Avg Comments (optional)
              </label>
              <input
                id="ml-avg-comments"
                type="number"
                min="0"
                step="1"
                placeholder="Auto-impute"
                value={form.avg_comments}
                onChange={(e) => updateField('avg_comments', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3 py-2 text-xs text-white placeholder-ink-secondary/50 outline-none focus:border-lavender/50"
              />
            </div>
            <div>
              <label htmlFor="ml-er" className="block text-[11px] font-medium text-ink-secondary">
                Engagement Rate %
              </label>
              <input
                id="ml-er"
                type="number"
                min="0"
                max="100"
                step="0.1"
                placeholder="Auto-impute"
                value={form.engagement_rate}
                onChange={(e) => updateField('engagement_rate', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3 py-2 text-xs text-white placeholder-ink-secondary/50 outline-none focus:border-lavender/50"
              />
            </div>
            <div>
              <label htmlFor="ml-rel" className="block text-[11px] font-medium text-ink-secondary">
                Audience Relevance (0–100)
              </label>
              <input
                id="ml-rel"
                type="number"
                min="0"
                max="100"
                step="1"
                placeholder="Auto-impute"
                value={form.audience_relevance}
                onChange={(e) => updateField('audience_relevance', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3 py-2 text-xs text-white placeholder-ink-secondary/50 outline-none focus:border-lavender/50"
              />
            </div>
            <div>
              <label htmlFor="ml-platform" className="block text-[11px] font-medium text-ink-secondary">
                Platform
              </label>
              <select
                id="ml-platform"
                value={form.platform}
                onChange={(e) => updateField('platform', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/50"
              >
                {PREDICT_PLATFORMS.map((p) => (
                  <option key={p} value={p} className="bg-obsidian">
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ml-category" className="block text-[11px] font-medium text-ink-secondary">
                Creator Category
              </label>
              <select
                id="ml-category"
                value={form.category}
                onChange={(e) => updateField('category', e.target.value)}
                className="mt-1 w-full rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/50"
              >
                {PREDICT_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-obsidian">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="accent-button mt-2 inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-xs"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{submitting ? 'Running Model…' : 'Predict Campaign Performance'}</span>
          </button>
        </form>
      </GlassCard>

      {/* Output Panel */}
      <GlassCard className="p-5 sm:p-6 lg:col-span-7">
        {!result ? (
          <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
            <BarChart3 className="h-10 w-10 text-lavender/40" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-white">Ready to run ML inference</p>
            <p className="mt-1 max-w-sm text-xs text-ink-secondary">
              Submit the feature inputs to see predicted campaign views, estimated engagement, 90% uncertainty intervals, and factor explanations.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-lavender/10 pb-3">
              <div>
                <h3 className="text-base font-semibold text-white">Prediction Output</h3>
                <p className="text-[11px] text-ink-secondary">
                  Models: {result.models_used?.expected_campaign_views} (views) ·{' '}
                  {result.models_used?.estimated_engagement} (engagement)
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-status-warning/30 bg-status-warning/10 px-2.5 py-0.5 text-[10px] font-medium text-status-warning">
                <Database className="h-3 w-3" aria-hidden="true" />
                Synthetic Model Estimate
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-lavender/15 bg-obsidian/60 p-3.5">
                <p className="text-[11px] text-ink-secondary">Expected Campaign Views</p>
                <p className="mt-1 font-mono text-xl font-bold text-white">
                  {formatNumber(result.expected_campaign_views)}
                </p>
                <p className="mt-1 font-mono text-[10px] text-ink-secondary">
                  90% range: {formatNumber(result.expected_views_interval.low, true)} –{' '}
                  {formatNumber(result.expected_views_interval.high, true)}
                </p>
              </div>

              <div className="rounded-xl border border-lavender/15 bg-obsidian/60 p-3.5">
                <p className="text-[11px] text-ink-secondary">Estimated Engagement</p>
                <p className="mt-1 font-mono text-xl font-bold text-lavender">
                  {formatNumber(result.estimated_engagement)}
                </p>
                <p className="mt-1 font-mono text-[10px] text-ink-secondary">
                  90% range: {formatNumber(result.estimated_engagement_interval.low, true)} –{' '}
                  {formatNumber(result.estimated_engagement_interval.high, true)} ({result.predicted_engagement_rate}%)
                </p>
              </div>

              <div className="rounded-xl border border-lavender/15 bg-obsidian/60 p-3.5">
                <p className="text-[11px] text-ink-secondary">Performance Score</p>
                <p className={`mt-1 font-mono text-xl font-bold ${scoreColor(result.predicted_performance_score)}`}>
                  {result.predicted_performance_score} / 100
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-lavender/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-accent to-lavender"
                    style={{ width: `${Math.min(100, result.predicted_performance_score)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Score Breakdown */}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                Score Breakdown
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Reach Efficiency', result.score_breakdown.reach_efficiency_pts, 30],
                  ['Engagement', result.score_breakdown.engagement_quality_pts, 30],
                  ['Audience Fit', result.score_breakdown.audience_relevance_pts, 25],
                  ['View Scale', result.score_breakdown.view_scale_pts, 15],
                ].map(([label, pts, maxPts]) => (
                  <div key={label} className="rounded-lg border border-lavender/10 bg-obsidian/50 px-2.5 py-2 text-center">
                    <p className="text-[10px] text-ink-secondary">{label}</p>
                    <p className="mt-0.5 font-mono text-xs font-medium text-white">
                      {pts} / {maxPts}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Explanations */}
            <div>
              <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                <HelpCircle className="h-3.5 w-3.5 text-lavender" aria-hidden="true" />
                Prediction Explanations
              </p>
              <ul className="space-y-1.5">
                {result.explanations.map((line) => (
                  <li
                    key={line}
                    className="rounded-lg border border-lavender/10 bg-obsidian/45 px-3 py-2 text-xs leading-relaxed text-ink-secondary"
                  >
                    {line}
                  </li>
                ))}
              </ul>
            </div>

            {result.imputed_fields?.length > 0 ? (
              <div className="flex items-start gap-2 rounded-xl border border-lavender/20 bg-violet-accent/10 px-3 py-2 text-[11px] text-lavender">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Imputed missing field(s) using training medians:{' '}
                  <strong>{result.imputed_fields.join(', ')}</strong>
                </span>
              </div>
            ) : null}

            <p className="text-[11px] leading-relaxed text-ink-secondary/80">
              {result.disclaimer}
            </p>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
