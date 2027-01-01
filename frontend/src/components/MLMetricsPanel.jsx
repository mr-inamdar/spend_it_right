import { AlertTriangle, CheckCircle2, Database, Layers } from 'lucide-react';
import GlassCard from './GlassCard';
import { formatNumber } from '../utils/format';

function TargetMetricsCard({ title, target }) {
  if (!target) return null;
  const { selected_model, metrics, baselines, candidates, uncertainty, top_features } = target;
  const maxImportance = Math.max(...(top_features?.map((f) => f.importance) || [1]), 0.01);

  return (
    <GlassCard className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-lavender/10 pb-4">
        <div>
          <h3 className="text-base font-semibold text-white">{title}</h3>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Selected model: <strong className="text-lavender">{selected_model}</strong>
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-status-success/25 bg-status-success/10 px-2.5 py-0.5 text-[11px] font-medium text-status-success">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          -{target.rmse_improvement_vs_median_baseline_pct}% RMSE vs. median baseline
        </span>
      </div>

      {/* Measured test metrics */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-lavender/15 bg-obsidian/55 p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-secondary">Test MAE</p>
          <p className="mt-1 font-mono text-base font-semibold text-white">
            {formatNumber(Math.round(metrics.mae))}
          </p>
        </div>
        <div className="rounded-xl border border-lavender/15 bg-obsidian/55 p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-secondary">Test RMSE</p>
          <p className="mt-1 font-mono text-base font-semibold text-white">
            {formatNumber(Math.round(metrics.rmse))}
          </p>
        </div>
        <div className="rounded-xl border border-lavender/15 bg-obsidian/55 p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-secondary">Test R²</p>
          <p className="mt-1 font-mono text-base font-semibold text-status-success">
            {metrics.r2.toFixed(4)}
          </p>
        </div>
      </div>

      {/* Model & Baseline comparison */}
      <div className="mt-5">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
          Baseline &amp; Candidate Comparison (Held-Out Test Split)
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-lavender/10 text-[10px] uppercase tracking-wider text-ink-secondary">
                <th className="py-2 pr-3 font-medium">Model / Baseline</th>
                <th className="px-3 py-2 text-right font-medium">MAE</th>
                <th className="px-3 py-2 text-right font-medium">RMSE</th>
                <th className="py-2 pl-3 text-right font-medium">R²</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lavender/10 font-mono">
              {Object.entries(baselines || {}).map(([name, m]) => (
                <tr key={name} className="text-ink-secondary">
                  <td className="py-2 pr-3 font-sans">
                    {name.replace(/_/g, ' ')} <span className="text-[10px] opacity-70">(baseline)</span>
                  </td>
                  <td className="px-3 py-2 text-right">{formatNumber(Math.round(m.mae))}</td>
                  <td className="px-3 py-2 text-right">{formatNumber(Math.round(m.rmse))}</td>
                  <td className="py-2 pl-3 text-right">{m.r2.toFixed(4)}</td>
                </tr>
              ))}
              {Object.entries(candidates || {}).map(([name, m]) => {
                const isSelected = name === selected_model;
                return (
                  <tr
                    key={name}
                    className={isSelected ? 'bg-violet-accent/10 text-white' : 'text-ink-secondary'}
                  >
                    <td className="py-2 pr-3 font-sans font-medium">
                      {name}{' '}
                      {isSelected ? (
                        <span className="ml-1 rounded bg-lavender/20 px-1.5 py-0.5 text-[10px] text-lavender">
                          selected
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right">{formatNumber(Math.round(m.mae))}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(Math.round(m.rmse))}</td>
                    <td className="py-2 pl-3 text-right">{m.r2.toFixed(4)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Uncertainty coverage */}
      {uncertainty ? (
        <div className="mt-4 rounded-xl border border-lavender/10 bg-obsidian/45 px-3.5 py-2.5 text-xs text-ink-secondary">
          90% log-residual prediction interval (<code className="text-lavender">σ_log = {uncertainty.sigma_log}</code>) — measured empirical test coverage:{' '}
          <strong className="text-white">{(uncertainty.empirical_test_coverage * 100).toFixed(1)}%</strong>
        </div>
      ) : null}

      {/* Top feature importances */}
      {top_features?.length ? (
        <div className="mt-5">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
            Top Feature Importances
          </p>
          <div className="space-y-2">
            {top_features.slice(0, 6).map((f) => (
              <div key={f.feature} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono text-ink-secondary">{f.feature}</span>
                  <span className="font-mono text-white">{(f.importance * 100).toFixed(1)}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-lavender/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-accent to-lavender"
                    style={{ width: `${Math.max(2, (f.importance / maxImportance) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </GlassCard>
  );
}

export default function MLMetricsPanel({ metrics }) {
  if (!metrics) {
    return (
      <GlassCard className="p-6 text-center text-xs text-ink-secondary">
        ML evaluation metrics are unavailable right now.
      </GlassCard>
    );
  }

  const missingEntries = Object.entries(
    metrics.dataset?.missing_values_before_imputation || {}
  ).filter(([, count]) => count > 0);

  return (
    <div className="space-y-6">
      <GlassCard className="border-status-warning/25 bg-status-warning/5 p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-status-warning" aria-hidden="true" />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-status-warning">
              Synthetic Training Data Notice ({metrics.data_source})
            </p>
            <p className="leading-relaxed text-ink-secondary">{metrics.disclaimer}</p>
          </div>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <GlassCard className="p-4">
          <p className="text-[11px] text-ink-secondary">Training / Test Split</p>
          <p className="mt-1 font-mono text-lg font-semibold text-white">
            {metrics.split.train_rows} / {metrics.split.test_rows}
          </p>
          <p className="text-[10px] text-ink-secondary">80% / 20% random_state={metrics.split.random_state}</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-[11px] text-ink-secondary">Total Samples</p>
          <p className="mt-1 font-mono text-lg font-semibold text-lavender">
            {metrics.dataset.rows}
          </p>
          <p className="truncate text-[10px] text-ink-secondary">{metrics.dataset.path}</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-[11px] text-ink-secondary">Missing Values Imputed</p>
          <p className="mt-1 font-mono text-lg font-semibold text-white">
            {missingEntries.reduce((sum, [, c]) => sum + c, 0)}
          </p>
          <p className="text-[10px] text-ink-secondary">Median imputation (leak-free)</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-[11px] text-ink-secondary">Model Version</p>
          <p className="mt-1 font-mono text-lg font-semibold text-white">
            v{metrics.model_version}
          </p>
          <p className="text-[10px] text-ink-secondary">
            {new Date(metrics.trained_at).toLocaleDateString()}
          </p>
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <TargetMetricsCard
          title="Expected Campaign Views Regressor"
          target={metrics.targets?.expected_campaign_views}
        />
        <TargetMetricsCard
          title="Estimated Engagement Regressor"
          target={metrics.targets?.estimated_engagement}
        />
      </div>

      {missingEntries.length > 0 ? (
        <GlassCard className="p-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <Layers className="h-4 w-4 text-lavender" aria-hidden="true" />
            <span className="font-medium text-white">Imputed missing values before preprocessing:</span>
            {missingEntries.map(([col, count]) => (
              <span
                key={col}
                className="inline-flex items-center gap-1 rounded-full border border-lavender/20 bg-obsidian/60 px-2.5 py-0.5 font-mono text-[11px]"
              >
                <Database className="h-3 w-3 text-lavender" aria-hidden="true" />
                {col}: {count}
              </span>
            ))}
          </div>
        </GlassCard>
      ) : null}
    </div>
  );
}
