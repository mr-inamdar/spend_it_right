import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Search, Sparkles, Users } from 'lucide-react';
import EmptyState from '../components/EmptyState';
import GlassCard from '../components/GlassCard';
import LoadingState from '../components/LoadingState';
import { analyzeInfluencer, listInfluencers } from '../services/dashboardService';
import { formatCurrency, formatNumber } from '../utils/format';

const CATEGORIES = ['All', 'Tech & AI', 'Beauty & Skincare', 'Fitness & Wellness', 'Gaming', 'Fashion'];
const PLATFORMS = ['All', 'YouTube', 'TikTok', 'Instagram'];

export default function InfluencersPage({ onChanged }) {
  const [influencers, setInfluencers] = useState([]);
  const [category, setCategory] = useState('All');
  const [platform, setPlatform] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [analyzingId, setAnalyzingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listInfluencers({
        category,
        platform,
        search: search.trim() || undefined,
      });
      setInfluencers(data);
    } finally {
      setLoading(false);
    }
  }, [category, platform, search]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAnalyze(id) {
    setAnalyzingId(id);
    try {
      const updated = await analyzeInfluencer(id);
      setInfluencers((prev) => prev.map((inf) => (inf.id === id ? updated : inf)));
      onChanged?.();
    } finally {
      setAnalyzingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Influencers</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Evaluate creator engagement, audience fit, risk scores, and projected ROI.
        </p>
      </div>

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
                <option key={c} value={c}>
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
                <option key={p} value={p}>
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
        <LoadingState label="Loading influencer roster…" />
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
              inf.risk_score >= 35
                ? 'text-status-warning'
                : 'text-status-success';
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
    </div>
  );
}
