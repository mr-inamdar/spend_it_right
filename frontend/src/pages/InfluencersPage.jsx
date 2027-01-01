import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Loader2,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import InfluencerPredictorPanel from '../components/InfluencerPredictorPanel';
import LoadingState from '../components/LoadingState';
import MLMetricsPanel from '../components/MLMetricsPanel';
import {
  analyzeInfluencer,
  getMLMetrics,
  listInfluencers,
} from '../services/dashboardService';
import { extractApiError, formatCurrency, formatNumber } from '../utils/format';

const CATEGORIES = ['All', 'Tech & AI', 'Beauty & Skincare', 'Fitness & Wellness', 'Gaming', 'Fashion'];
const PLATFORMS = ['All', 'YouTube', 'TikTok', 'Instagram'];

const TABS = [
  { id: 'creators', label: 'Creator Profiles', icon: Users },
  { id: 'predictor', label: 'ML Predictor', icon: Cpu },
  { id: 'metrics', label: 'Model Evaluation', icon: BarChart3 },
];

export default function InfluencersPage({ onChanged }) {
  const [activeTab, setActiveTab] = useState('creators');
  const [influencers, setInfluencers] = useState([]);
  const [mlMetrics, setMlMetrics] = useState(null);
  const [category, setCategory] = useState('All');
  const [platform, setPlatform] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [analyzingId, setAnalyzingId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [seedCreator, setSeedCreator] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listInfluencers({
        category,
        platform,
        search: search.trim() || undefined,
      });
      setInfluencers(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load influencer profiles.'));
    } finally {
      setLoading(false);
    }
  }, [category, platform, search]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    getMLMetrics()
      .then((m) => setMlMetrics(m))
      .catch(() => setMlMetrics(null));
  }, []);

  async function handleAnalyze(id) {
    setAnalyzingId(id);
    setError(null);
    try {
      const updated = await analyzeInfluencer(id);
      setInfluencers((prev) => prev.map((inf) => (inf.id === id ? updated : inf)));
      onChanged?.();
    } catch (err) {
      setError(extractApiError(err, 'Failed to re-analyse influencer.'));
    } finally {
      setAnalyzingId(null);
    }
  }

  function handleSimulate(inf) {
    setSeedCreator(inf);
    setActiveTab('predictor');
  }

  const viewsTarget = mlMetrics?.targets?.expected_campaign_views;
  const engTarget = mlMetrics?.targets?.estimated_engagement;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Influencers &amp; ML Intelligence</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Creator profiles paired with scikit-learn regression forecasts, uncertainty ranges, and model diagnostics.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-status-warning/30 bg-status-warning/10 px-3 py-1 text-xs font-medium text-status-warning">
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          Synthetic ML Training Data
        </span>
      </div>

      {/* Compact ML Status Strip */}
      {viewsTarget && engTarget ? (
        <GlassCard className="px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-ink-secondary">
              <span>
                Views Model: <strong className="text-white">{viewsTarget.selected_model}</strong>
              </span>
              <span className="font-mono">
                Views R²: <strong className="text-status-success">{viewsTarget.metrics.r2.toFixed(3)}</strong>
              </span>
              <span className="font-mono">
                Eng. R²: <strong className="text-lavender">{engTarget.metrics.r2.toFixed(3)}</strong>
              </span>
              <span className="font-mono">
                Split: <strong className="text-white">{mlMetrics.split.train_rows}/{mlMetrics.split.test_rows}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('metrics')}
              className="text-xs font-medium text-lavender transition hover:text-white"
            >
              View full evaluation →
            </button>
          </div>
        </GlassCard>
      ) : null}

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition ${
                isActive
                  ? 'border-lavender/40 bg-violet-accent/25 text-white shadow-glow-sm'
                  : 'border-lavender/15 bg-obsidian/50 text-ink-secondary hover:border-lavender/30 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-xs text-status-danger">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {activeTab === 'predictor' ? (
        <InfluencerPredictorPanel seedCreator={seedCreator} />
      ) : activeTab === 'metrics' ? (
        <MLMetricsPanel metrics={mlMetrics} />
      ) : (
        <>
          <GlassCard className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/40"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c} className="bg-obsidian">
                      {c === 'All' ? 'All Categories' : c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/40"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p} className="bg-obsidian">
                      {p === 'All' ? 'All Platforms' : p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="relative w-full lg:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search creator or handle…"
                  className="w-full rounded-xl border border-lavender/15 bg-obsidian/70 py-2 pl-9 pr-3 text-xs text-white placeholder-ink-secondary/60 outline-none focus:border-lavender/40"
                />
              </div>
            </div>
          </GlassCard>

          {loading ? (
            <LoadingState label="Loading influencer roster & ML predictions…" />
          ) : influencers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No creators found"
              description="Adjust your category, platform, or search filters to view available creators."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {influencers.map((inf) => {
                const riskClass =
                  inf.risk_score >= 35 ? 'text-status-warning' : 'text-status-success';
                const pred = inf.ml_prediction;
                const isExpanded = expandedId === inf.id;

                return (
                  <GlassCard key={inf.id} interactive className="flex flex-col justify-between p-5">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-semibold text-white">{inf.name}</h2>
                          <p className="font-mono text-xs text-lavender">{inf.handle}</p>
                        </div>
                        <span className="shrink-0 rounded-full border border-lavender/20 bg-violet-accent/15 px-2.5 py-0.5 text-[11px] font-medium text-lavender">
                          {inf.platform}
                        </span>
                      </div>

                      <p className="mt-2 text-xs text-ink-secondary">{inf.category}</p>

                      <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-2.5">
                          <p className="text-ink-secondary">Followers</p>
                          <p className="mt-0.5 font-mono font-medium text-white">
                            {formatNumber(inf.followers, true)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-2.5">
                          <p className="text-ink-secondary">Engagement</p>
                          <p className="mt-0.5 font-mono font-medium text-lavender">
                            {inf.engagement_rate}%
                          </p>
                        </div>
                        <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-2.5">
                          <p className="text-ink-secondary">Est. Cost</p>
                          <p className="mt-0.5 font-mono font-medium text-white">
                            {formatCurrency(inf.estimated_cost)}
                          </p>
                        </div>
                        <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-2.5">
                          <p className="text-ink-secondary">Predicted ROI</p>
                          <p className="mt-0.5 font-mono font-medium text-status-success">
                            {inf.predicted_roi}x
                          </p>
                        </div>
                      </div>

                      {/* ML Prediction Summary */}
                      {pred ? (
                        <div className="mt-3 rounded-xl border border-lavender/20 bg-violet-accent/10 p-3">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-lavender">ML Forecast (synthetic)</span>
                            <span className="font-mono font-semibold text-white">
                              Score {pred.predicted_performance_score}/100
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <p className="text-[10px] text-ink-secondary">Exp. Campaign Views</p>
                              <p className="font-mono font-semibold text-white">
                                {formatNumber(pred.expected_campaign_views, true)}
                              </p>
                              <p className="font-mono text-[10px] text-ink-secondary">
                                {formatNumber(pred.expected_views_interval.low, true)}–{formatNumber(pred.expected_views_interval.high, true)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-ink-secondary">Est. Engagement</p>
                              <p className="font-mono font-semibold text-lavender">
                                {formatNumber(pred.estimated_engagement, true)}
                              </p>
                              <p className="font-mono text-[10px] text-ink-secondary">
                                {pred.predicted_engagement_rate}% rate
                              </p>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-lavender/15 pt-2">
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : inf.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-lavender transition hover:text-white"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <span>{isExpanded ? 'Hide explanation' : 'Why this forecast?'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSimulate(inf)}
                              className="text-[11px] font-medium text-white/80 underline-offset-2 transition hover:text-white hover:underline"
                            >
                              Simulate
                            </button>
                          </div>

                          {isExpanded ? (
                            <ul className="mt-2.5 space-y-1.5 border-t border-lavender/10 pt-2.5">
                              {pred.explanations.map((line) => (
                                <li key={line} className="text-[11px] leading-relaxed text-ink-secondary">
                                  • {line}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="mt-3 flex items-center justify-between text-xs">
                        <span className="text-ink-secondary">
                          Fit score: <strong className="text-white">{inf.audience_fit_score}/100</strong>
                        </span>
                        <span className={`font-medium ${riskClass}`}>
                          Risk: {inf.risk_score}/100
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-lavender/10 pt-3.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-secondary">
                        <CheckCircle2
                          className={`h-3.5 w-3.5 ${
                            inf.analysed ? 'text-status-success' : 'text-status-warning'
                          }`}
                        />
                        {inf.analysed ? 'Analysed' : 'Needs Analysis'}
                      </span>
                      <button
                        type="button"
                        disabled={analyzingId === inf.id}
                        onClick={() => handleAnalyze(inf.id)}
                        className="ghost-button inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
                      >
                        {analyzingId === inf.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-lavender" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-lavender" />
                        )}
                        <span>{inf.analysed ? 'Re-analyse' : 'Analyse'}</span>
                      </button>
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
