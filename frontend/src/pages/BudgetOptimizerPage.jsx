import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  IndianRupee,
  Loader2,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import GlassCard from '../components/GlassCard';
import StatCard from '../components/StatCard';
import { CAMPAIGN_OBJECTIVES } from '../constants/campaigns';
import {
  listCampaigns,
  listInfluencers,
  runBudgetOptimizationEngine,
} from '../services/dashboardService';
import {
  extractApiError,
  formatINR,
  formatNumber,
  getStatusBadgeClass,
} from '../utils/format';

const RISK_PROFILES = [
  { id: 'conservative', label: 'Conservative' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'aggressive', label: 'Aggressive' },
];

const PIE_COLORS = ['#B99AFF', '#8B5CF6', '#6EE7B7', '#FCD34D', '#38BDF8', '#A78BFA', '#F472B6', '#4ADE80'];

export default function BudgetOptimizerPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [creators, setCreators] = useState([]);
  const [selectedCreatorIds, setSelectedCreatorIds] = useState([]);

  const [campaignId, setCampaignId] = useState('');
  const [totalBudget, setTotalBudget] = useState('100000');
  const [objective, setObjective] = useState('Brand Awareness');
  const [targetAudience, setTargetAudience] = useState('Digital consumers, 18-35');
  const [riskTolerance, setRiskTolerance] = useState('balanced');
  const [reservePct, setReservePct] = useState('10');
  const [minPct, setMinPct] = useState('5');
  const [maxPct, setMaxPct] = useState('40');
  const [maxRisk, setMaxRisk] = useState('38');

  const [result, setResult] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const executeOptimization = useCallback(
    async (overrides = {}) => {
      const budgetVal = overrides.totalBudget ?? Number(totalBudget);
      const ids = overrides.creatorIds ?? selectedCreatorIds;

      if (!Number.isFinite(budgetVal) || budgetVal < 0) {
        setError('Enter a valid non-negative budget amount.');
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const data = await runBudgetOptimizationEngine({
          total_budget: budgetVal,
          campaign_id:
            overrides.campaignId !== undefined
              ? overrides.campaignId || null
              : campaignId
                ? Number(campaignId)
                : null,
          creator_ids: ids.length > 0 ? ids : [],
          target_audience: overrides.targetAudience ?? (targetAudience.trim() || null),
          objective: overrides.objective ?? objective,
          reserve_pct: Number(reservePct) || 0,
          min_allocation_pct: Number(minPct) || 0,
          max_allocation_pct: Number(maxPct) || 100,
          max_acceptable_risk: Number(maxRisk) || 100,
          risk_tolerance: riskTolerance,
        });
        setResult(data);
        setIsDirty(false);
      } catch (err) {
        setError(extractApiError(err, 'Failed to run budget optimization engine.'));
      } finally {
        setLoading(false);
      }
    },
    [
      campaignId,
      maxPct,
      maxRisk,
      minPct,
      objective,
      reservePct,
      riskTolerance,
      selectedCreatorIds,
      targetAudience,
      totalBudget,
    ]
  );

  useEffect(() => {
    let active = true;
    Promise.all([listCampaigns(), listInfluencers()])
      .then(([campList, infList]) => {
        if (!active) return;
        setCampaigns(campList);
        setCreators(infList);
        const allIds = infList.map((i) => i.id);
        setSelectedCreatorIds(allIds);
        executeOptimization({ creatorIds: allIds, totalBudget: 100000 });
      })
      .catch((err) => {
        if (active) setError(extractApiError(err, 'Failed to load campaigns or creators.'));
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function markDirty() {
    if (result) setIsDirty(true);
  }

  function handleCampaignChange(val) {
    setCampaignId(val);
    if (val) {
      const camp = campaigns.find((c) => String(c.id) === val);
      if (camp) {
        setTotalBudget(String(camp.budget));
        setObjective(camp.objective || 'Brand Awareness');
        setTargetAudience(camp.target_audience || '');
      }
    }
    markDirty();
  }

  function toggleCreator(id) {
    setSelectedCreatorIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    markDirty();
  }

  const distributionData = useMemo(() => {
    if (!result) return [];
    const slices = (result.allocations || []).map((a) => ({
      name: a.name,
      value: a.recommended_investment,
    }));
    const reserveTotal = (result.reserve_budget || 0) + (result.unallocated_budget || 0);
    if (reserveTotal > 0) {
      slices.push({ name: 'Reserve / Holdback', value: Number(reserveTotal.toFixed(2)) });
    }
    return slices;
  }, [result]);

  const comparisonChartData = useMemo(() => {
    if (!result) return [];
    const initMap = new Map(
      (result.comparison?.initial?.creator_allocations || []).map((x) => [x.name, x.initial_investment])
    );
    const optMap = new Map(
      (result.allocations || []).map((x) => [x.name, x.recommended_investment])
    );
    const names = Array.from(new Set([...initMap.keys(), ...optMap.keys()]));
    return names.map((name) => ({
      name: name.split(' ')[0],
      fullName: name,
      Initial: initMap.get(name) || 0,
      Optimized: optMap.get(name) || 0,
    }));
  }, [result]);

  const statusBannerStyle =
    result?.status === 'optimal'
      ? 'border-status-success/30 bg-status-success/10 text-status-success'
      : 'border-status-warning/35 bg-status-warning/10 text-status-warning';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Budget Optimizer</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Constrained SciPy SLSQP optimization combining ML predictions, Trend Scout signals, and Auditor risk scores.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-status-warning/30 bg-status-warning/10 px-3 py-1 text-xs font-medium text-status-warning">
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
          Illustrative Sample Prices &amp; Synthetic Data
        </span>
      </div>

      {/* Input & Constraint Controls */}
      <GlassCard className="p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="opt-campaign" className="block text-xs font-medium text-ink-secondary">
              Selected Campaign
            </label>
            <select
              id="opt-campaign"
              value={campaignId}
              onChange={(e) => handleCampaignChange(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/40"
            >
              <option value="" className="bg-obsidian">Custom / Standalone</option>
              {campaigns.map((c) => (
                <option key={c.id} value={String(c.id)} className="bg-obsidian">
                  {c.name} ({formatINR(c.budget)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="opt-budget-input" className="block text-xs font-medium text-ink-secondary">
              Total Campaign Budget (INR)
            </label>
            <div className="relative mt-1.5">
              <IndianRupee
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-lavender"
                aria-hidden="true"
              />
              <input
                id="opt-budget-input"
                type="number"
                min="0"
                step="1000"
                value={totalBudget}
                onChange={(e) => {
                  setTotalBudget(e.target.value);
                  markDirty();
                }}
                className="w-full rounded-xl border border-lavender/15 bg-obsidian/70 py-2 pl-8 pr-3 font-mono text-xs text-white outline-none focus:border-lavender/40"
              />
            </div>
          </div>

          <div>
            <label htmlFor="opt-objective" className="block text-xs font-medium text-ink-secondary">
              Campaign Objective
            </label>
            <select
              id="opt-objective"
              value={objective}
              onChange={(e) => {
                setObjective(e.target.value);
                markDirty();
              }}
              className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/40"
            >
              {CAMPAIGN_OBJECTIVES.map((obj) => (
                <option key={obj} value={obj} className="bg-obsidian">
                  {obj}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="opt-audience" className="block text-xs font-medium text-ink-secondary">
              Target Audience
            </label>
            <input
              id="opt-audience"
              type="text"
              value={targetAudience}
              onChange={(e) => {
                setTargetAudience(e.target.value);
                markDirty();
              }}
              className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/70 px-3 py-2 text-xs text-white outline-none focus:border-lavender/40"
            />
          </div>
        </div>

        {/* Constraints Row */}
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-lavender/10 pt-4 md:grid-cols-5">
          <div className="col-span-2 md:col-span-1">
            <p className="text-[11px] font-medium text-ink-secondary">Risk Profile</p>
            <div className="mt-1.5 flex gap-1">
              {RISK_PROFILES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setRiskTolerance(p.id);
                    markDirty();
                  }}
                  className={`flex-1 rounded-lg border px-1.5 py-1.5 text-[10px] font-medium transition ${
                    riskTolerance === p.id
                      ? 'border-lavender/40 bg-violet-accent/25 text-white'
                      : 'border-lavender/15 bg-obsidian/50 text-ink-secondary hover:text-white'
                  }`}
                >
                  {p.label.slice(0, 4)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="opt-reserve" className="block text-[11px] text-ink-secondary">
              Reserve (%)
            </label>
            <input
              id="opt-reserve"
              type="number"
              min="0"
              max="50"
              value={reservePct}
              onChange={(e) => {
                setReservePct(e.target.value);
                markDirty();
              }}
              className="mt-1.5 w-full rounded-lg border border-lavender/15 bg-obsidian/70 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-lavender/40"
            />
          </div>
          <div>
            <label htmlFor="opt-min" className="block text-[11px] text-ink-secondary">
              Min Share (%)
            </label>
            <input
              id="opt-min"
              type="number"
              min="0"
              max="50"
              value={minPct}
              onChange={(e) => {
                setMinPct(e.target.value);
                markDirty();
              }}
              className="mt-1.5 w-full rounded-lg border border-lavender/15 bg-obsidian/70 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-lavender/40"
            />
          </div>
          <div>
            <label htmlFor="opt-max" className="block text-[11px] text-ink-secondary">
              Max Share (%)
            </label>
            <input
              id="opt-max"
              type="number"
              min="5"
              max="100"
              value={maxPct}
              onChange={(e) => {
                setMaxPct(e.target.value);
                markDirty();
              }}
              className="mt-1.5 w-full rounded-lg border border-lavender/15 bg-obsidian/70 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-lavender/40"
            />
          </div>
          <div>
            <label htmlFor="opt-max-risk" className="block text-[11px] text-ink-secondary">
              Max Risk Score
            </label>
            <input
              id="opt-max-risk"
              type="number"
              min="0"
              max="100"
              value={maxRisk}
              onChange={(e) => {
                setMaxRisk(e.target.value);
                markDirty();
              }}
              className="mt-1.5 w-full rounded-lg border border-lavender/15 bg-obsidian/70 px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-lavender/40"
            />
          </div>
        </div>

        {/* Creator Selection */}
        <div className="mt-4 border-t border-lavender/10 pt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink-secondary">
              Creator Pool ({selectedCreatorIds.length} / {creators.length} selected)
            </p>
            <div className="flex gap-3 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setSelectedCreatorIds(creators.map((c) => c.id));
                  markDirty();
                }}
                className="text-lavender hover:text-white"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCreatorIds([]);
                  markDirty();
                }}
                className="text-ink-secondary hover:text-white"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {creators.map((c) => {
              const checked = selectedCreatorIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCreator(c.id)}
                  className={`rounded-xl border px-3 py-1.5 text-left text-[11px] transition ${
                    checked
                      ? 'border-lavender/40 bg-violet-accent/20 text-white'
                      : 'border-lavender/10 bg-obsidian/45 text-ink-secondary hover:border-lavender/25'
                  }`}
                >
                  <span className="font-medium">{c.name}</span>{' '}
                  <span className="text-ink-secondary">
                    · {c.platform} · {formatINR(c.estimated_cost, true)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-lavender/10 pt-4">
          <div className="text-xs text-ink-secondary">
            {isDirty ? (
              <span className="text-status-warning">
                Budget or constraints changed — click <strong>Recalculate Allocation</strong> to re-optimize.
              </span>
            ) : (
              <span>
                Totals strictly satisfy: Allocated + Reserve ≤ Total Budget.
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2.5">
            {result ? (
              <button
                type="button"
                disabled={loading}
                onClick={() => executeOptimization()}
                className="ghost-button inline-flex items-center gap-2 px-4 py-2 text-xs font-medium"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-lavender ${loading ? 'animate-spin' : ''}`} />
                <span>Recalculate Allocation</span>
              </button>
            ) : null}
            <button
              type="button"
              disabled={loading}
              onClick={() => executeOptimization()}
              className="accent-button inline-flex items-center gap-2 px-4 py-2 text-xs"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <SlidersHorizontal className="h-4 w-4" />
              )}
              <span>{loading ? 'Optimizing…' : 'Optimize Budget'}</span>
            </button>
          </div>
        </div>
      </GlassCard>

      {error ? (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-status-danger/35 bg-status-danger/10 px-4 py-3 text-xs text-status-danger">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {result ? (
        <>
          {/* Status / Explanation Banner */}
          <div className={`rounded-2xl border px-4 py-3.5 text-xs leading-relaxed ${statusBannerStyle}`}>
            <div className="flex items-start gap-2.5">
              {result.status === 'optimal' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div>
                <p className="font-semibold">
                  {result.status === 'optimal'
                    ? `Optimal Allocation Found (${result.solver})`
                    : result.status.replace(/_/g, ' ').toUpperCase()}
                </p>
                <p className="mt-1 text-white/90">{result.explanation}</p>
              </div>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Allocated Budget"
              value={formatINR(result.allocated_total)}
              subtitle={`Reserve: ${formatINR(result.reserve_budget + result.unallocated_budget)} / Cap: ${formatINR(result.total_budget)}`}
              icon={IndianRupee}
              accent="lavender"
            />
            <StatCard
              title="Predicted Campaign Reach"
              value={formatNumber(result.predicted_campaign_reach, true)}
              subtitle={`${formatNumber(result.predicted_total_views, true)} est. views`}
              icon={Eye}
              accent="success"
            />
            <StatCard
              title="Cost Efficiency"
              value={`${formatNumber(Math.round(result.expected_cost_efficiency))}`}
              subtitle="Predicted views per ₹1,000"
              icon={TrendingUp}
              accent="lavender"
            />
            <StatCard
              title="Portfolio Risk Score"
              value={`${result.portfolio_risk_score} / 100`}
              subtitle={`${result.excluded_creators?.length || 0} excluded for risk/cost`}
              icon={ShieldAlert}
              accent={result.portfolio_risk_score >= 30 ? 'warning' : 'success'}
            />
          </div>

          {/* Initial vs Optimized Comparison */}
          {result.comparison ? (
            <GlassCard className="p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Initial vs. Optimized Allocation Comparison
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Compares equal-split baseline (ignoring risk &amp; ML) against constrained SciPy optimization.
                  </p>
                </div>
                <span className="font-mono text-xs text-ink-secondary">
                  Total accounted: {formatINR(result.total_accounted_for)} / {formatINR(result.total_budget)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5 text-xs">
                  <p className="text-ink-secondary">Projected Views</p>
                  <p className="mt-1 font-mono text-sm text-white">
                    {formatNumber(result.comparison.initial.projected_views, true)} →{' '}
                    <strong className="text-status-success">
                      {formatNumber(result.comparison.optimized.projected_views, true)}
                    </strong>
                  </p>
                  <p className={`mt-0.5 font-mono text-[11px] ${result.comparison.delta.views_diff >= 0 ? 'text-status-success' : 'text-status-warning'}`}>
                    {result.comparison.delta.views_diff >= 0 ? '+' : ''}
                    {result.comparison.delta.views_pct}%
                  </p>
                </div>
                <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5 text-xs">
                  <p className="text-ink-secondary">Cost Efficiency (views/₹1K)</p>
                  <p className="mt-1 font-mono text-sm text-white">
                    {formatNumber(Math.round(result.comparison.initial.avg_cost_efficiency))} →{' '}
                    <strong className="text-lavender">
                      {formatNumber(Math.round(result.comparison.optimized.avg_cost_efficiency))}
                    </strong>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-lavender">
                    {result.comparison.delta.efficiency_diff >= 0 ? '+' : ''}
                    {Math.round(result.comparison.delta.efficiency_diff)} views/₹1K
                  </p>
                </div>
                <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5 text-xs">
                  <p className="text-ink-secondary">Portfolio Risk</p>
                  <p className="mt-1 font-mono text-sm text-white">
                    {result.comparison.initial.portfolio_risk_score} →{' '}
                    <strong className={result.comparison.delta.risk_diff <= 0 ? 'text-status-success' : 'text-status-warning'}>
                      {result.comparison.optimized.portfolio_risk_score}
                    </strong>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-secondary">
                    {result.comparison.delta.risk_diff > 0 ? '+' : ''}
                    {result.comparison.delta.risk_diff} pts
                  </p>
                </div>
                <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5 text-xs">
                  <p className="text-ink-secondary">High-Risk Spend Avoided</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-status-success">
                    {formatINR(result.comparison.delta.high_risk_exposure_avoided)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Blocked from excluded creators
                  </p>
                </div>
              </div>
            </GlassCard>
          ) : null}

          {/* Charts */}
          {distributionData.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <GlassCard className="p-5 sm:p-6">
                <h2 className="mb-4 text-base font-semibold text-white">
                  Interactive Budget Distribution
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={distributionData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={92}
                        paddingAngle={2}
                      >
                        {distributionData.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={
                              entry.name === 'Reserve / Holdback'
                                ? '#334155'
                                : PIE_COLORS[idx % PIE_COLORS.length]
                            }
                            stroke="rgba(9,9,15,0.8)"
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val) => formatINR(val)}
                        contentStyle={{
                          backgroundColor: '#12101B',
                          border: '1px solid rgba(185,154,255,0.3)',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>

              <GlassCard className="p-5 sm:p-6">
                <h2 className="mb-4 text-base font-semibold text-white">
                  Initial vs. Optimized Split (INR)
                </h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonChartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(185,154,255,0.08)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" stroke="#A8A2B8" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis
                        stroke="#A8A2B8"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => formatINR(v, true)}
                      />
                      <Tooltip
                        formatter={(val) => formatINR(val)}
                        contentStyle={{
                          backgroundColor: '#12101B',
                          border: '1px solid rgba(185,154,255,0.3)',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="Initial" fill="#475569" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Optimized" fill="#B99AFF" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>
            </div>
          ) : null}

          {/* Allocation Breakdown Table */}
          {result.allocations?.length > 0 ? (
            <GlassCard className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-lavender/10 px-5 py-4">
                <h2 className="text-base font-semibold text-white">Allocation Breakdown</h2>
                <span className="font-mono text-xs text-lavender">
                  Sum: {formatINR(result.allocated_total)} ({((result.allocated_total / Math.max(result.total_budget, 1)) * 100).toFixed(1)}% of total)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-lavender/10 uppercase tracking-wider text-ink-secondary">
                      <th className="px-5 py-3 font-medium">Creator</th>
                      <th className="px-4 py-3 font-medium">Recommended Investment</th>
                      <th className="px-4 py-3 font-medium">% of Total</th>
                      <th className="px-4 py-3 font-medium">Predicted Views</th>
                      <th className="px-4 py-3 font-medium">Cost Efficiency</th>
                      <th className="px-4 py-3 font-medium">Risk</th>
                      <th className="px-5 py-3 font-medium">Reason for Allocation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-lavender/10">
                    {result.allocations.map((a) => (
                      <tr key={a.influencer_id} className="hover:bg-lavender/5">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-white">{a.name}</p>
                          <p className="text-[11px] text-ink-secondary">
                            {a.platform} · {a.category}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-medium text-white">
                          {formatINR(a.recommended_investment)}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-lavender">
                          {a.pct_of_total_budget.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 font-mono text-status-success">
                          {formatNumber(a.predicted_views, true)}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-white">
                          {formatNumber(Math.round(a.expected_cost_efficiency))} / ₹1K
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${getStatusBadgeClass(
                              a.risk_level
                            )}`}
                          >
                            {a.risk_level} ({a.risk_score})
                          </span>
                        </td>
                        <td className="max-w-xs px-5 py-3.5 text-[11px] leading-relaxed text-ink-secondary">
                          {a.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          ) : null}

          {/* Excluded Creators & Assumptions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <GlassCard className="p-5">
              <h3 className="text-sm font-semibold text-white">Excluded Creators</h3>
              {!result.excluded_creators?.length ? (
                <p className="mt-2 text-xs text-ink-secondary">
                  All selected creators met the maximum acceptable risk threshold.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {result.excluded_creators.map((ex) => (
                    <li
                      key={ex.influencer_id}
                      className="rounded-xl border border-status-danger/25 bg-status-danger/10 p-3 text-xs"
                    >
                      <p className="font-semibold text-status-danger">
                        {ex.name} ({ex.risk_level} risk, {ex.risk_score}/100)
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/80">{ex.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </GlassCard>

            <GlassCard className="p-5">
              <h3 className="text-sm font-semibold text-white">Model Assumptions &amp; Warnings</h3>
              <ul className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-ink-secondary">
                {result.assumptions?.map((a) => (
                  <li key={a}>• {a}</li>
                ))}
              </ul>
              {result.warnings?.length > 0 ? (
                <ul className="mt-3 space-y-1.5 border-t border-lavender/10 pt-3">
                  {result.warnings.map((w) => (
                    <li key={w} className="text-[11px] text-status-warning">
                      ⚠ {w}
                    </li>
                  ))}
                </ul>
              ) : null}
            </GlassCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
