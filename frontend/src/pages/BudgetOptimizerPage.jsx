import { useEffect, useState } from 'react';
import { Loader2, SlidersHorizontal } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import GlassCard from '../components/GlassCard';
import StatCard from '../components/StatCard';
import { runBudgetOptimizer } from '../services/dashboardService';
import { formatCurrency, formatNumber } from '../utils/format';

const RISK_PROFILES = [
  { id: 'conservative', label: 'Conservative' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'aggressive', label: 'Aggressive' },
];

const CATEGORIES = ['All', 'Tech & AI', 'Beauty & Skincare', 'Fitness & Wellness', 'Gaming', 'Fashion'];

export default function BudgetOptimizerPage() {
  const [totalBudget, setTotalBudget] = useState(100000);
  const [riskTolerance, setRiskTolerance] = useState('balanced');
  const [category, setCategory] = useState('All');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  async function runOptimization() {
    setLoading(true);
    try {
      const data = await runBudgetOptimizer({
        total_budget: Number(totalBudget),
        risk_tolerance: riskTolerance,
        category,
      });
      setResult(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runOptimization();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Budget Optimizer</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Risk-adjusted allocation powered by NumPy scoring across ROI, audience fit, and engagement.
        </p>
      </div>

      <GlassCard className="p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div>
            <label htmlFor="opt-budget" className="block text-xs font-medium text-ink-secondary">
              Total Budget: <span className="font-mono text-white">{formatCurrency(totalBudget)}</span>
            </label>
            <input
              id="opt-budget"
              type="range"
              min="10000"
              max="250000"
              step="5000"
              value={totalBudget}
              onChange={(e) => setTotalBudget(Number(e.target.value))}
              className="mt-3 w-full accent-violet-accent"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-ink-secondary">Risk Tolerance</p>
            <div className="mt-2 flex gap-2">
              {RISK_PROFILES.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => setRiskTolerance(profile.id)}
                  className={`flex-1 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    riskTolerance === profile.id
                      ? 'border-lavender/40 bg-violet-accent/25 text-white'
                      : 'border-lavender/15 bg-obsidian/50 text-ink-secondary hover:text-white'
                  }`}
                >
                  {profile.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2">
            <div>
              <label htmlFor="opt-cat" className="block text-xs font-medium text-ink-secondary">
                Category Focus
              </label>
              <select
                id="opt-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-lavender/15 bg-obsidian/80 px-3 py-2 text-xs text-white outline-none focus:border-lavender/40"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Categories' : c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-lavender/10 pt-4">
          <p className="max-w-2xl text-xs text-ink-secondary">
            {result?.rationale || 'Adjust parameters and run optimization.'}
          </p>
          <button
            type="button"
            onClick={runOptimization}
            disabled={loading}
            className="accent-button inline-flex items-center gap-2 px-4 py-2 text-xs"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <SlidersHorizontal className="h-4 w-4" />
            )}
            <span>Optimize Allocation</span>
          </button>
        </div>
      </GlassCard>

      {result ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              title="Projected Total Views"
              value={formatNumber(result.estimated_total_views, true)}
              subtitle={`Across ${result.allocations.length} creators`}
              accent="lavender"
            />
            <StatCard
              title="Blended ROI"
              value={`${result.blended_roi}x`}
              subtitle={`${result.risk_tolerance} profile`}
              accent="success"
            />
            <StatCard
              title="Portfolio Risk Score"
              value={`${result.portfolio_risk_score} / 100`}
              subtitle="Lower indicates safer allocation"
              accent={result.portfolio_risk_score >= 30 ? 'warning' : 'success'}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <GlassCard className="p-5 sm:p-6">
              <h2 className="mb-4 text-base font-semibold text-white">Recommended Budget Split</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.allocations}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 20, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(185,154,255,0.08)" strokeDasharray="3 3" horizontal={false} />
                    <XAxis
                      type="number"
                      stroke="#A8A2B8"
                      fontSize={11}
                      tickFormatter={(v) => formatCurrency(v, true)}
                    />
                    <YAxis
                      dataKey="name"
                      type="category"
                      stroke="#A8A2B8"
                      fontSize={11}
                      width={96}
                    />
                    <Tooltip
                      formatter={(val) => formatCurrency(val)}
                      contentStyle={{
                        backgroundColor: '#12101B',
                        border: '1px solid rgba(185,154,255,0.3)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="allocated_budget" name="Budget" fill="#B99AFF" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            <GlassCard className="overflow-hidden">
              <div className="border-b border-lavender/10 px-5 py-4">
                <h2 className="text-base font-semibold text-white">Allocation Table</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-lavender/10 uppercase tracking-wider text-ink-secondary">
                      <th scope="col" className="px-5 py-3 font-medium">Creator</th>
                      <th scope="col" className="px-5 py-3 font-medium">Budget</th>
                      <th scope="col" className="px-5 py-3 font-medium">Share</th>
                      <th scope="col" className="px-5 py-3 text-right font-medium">Est. Views</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-lavender/10">
                    {result.allocations.map((a) => (
                      <tr key={a.influencer_id} className="hover:bg-lavender/5">
                        <td className="px-5 py-3">
                          <p className="font-medium text-white">{a.name}</p>
                          <p className="text-[11px] text-ink-secondary">
                            {a.platform} · {a.predicted_roi}x ROI
                          </p>
                        </td>
                        <td className="px-5 py-3 font-mono text-white">
                          {formatCurrency(a.allocated_budget)}
                        </td>
                        <td className="px-5 py-3 font-mono text-lavender">{a.allocation_pct}%</td>
                        <td className="px-5 py-3 text-right font-mono text-status-success">
                          {formatNumber(a.predicted_views, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
