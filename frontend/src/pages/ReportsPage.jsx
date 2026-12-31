import { Download, FileBarChart2, Printer } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import StatCard from '../components/StatCard';
import { formatCurrency, formatNumber } from '../utils/format';

export default function ReportsPage({ overview }) {
  const kpis = overview?.kpis;
  const campaigns = overview?.recent_campaigns || [];

  function exportCsv() {
    if (!campaigns.length) return;
    const header = ['Name', 'Category', 'Status', 'Budget', 'Target Audience', 'Predicted Reach', 'ROI Estimate', 'Risk'];
    const rows = campaigns.map((c) => [
      `"${c.name}"`,
      `"${c.category}"`,
      c.status,
      c.budget,
      `"${c.target_audience}"`,
      c.predicted_reach,
      c.roi_estimate,
      c.risk_level,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spend-it-right-campaigns.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Reports</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Export live campaign data and performance summaries for stakeholder review.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="ghost-button inline-flex items-center gap-2 px-4 py-2 text-xs font-medium"
          >
            <Printer className="h-4 w-4 text-lavender" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!campaigns.length}
            className="accent-button inline-flex items-center gap-2 px-4 py-2 text-xs"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Committed Budget"
          value={formatCurrency(kpis?.total_campaign_budget ?? 0)}
          subtitle="Across current workspace"
          accent="lavender"
        />
        <StatCard
          title="Forecasted Reach"
          value={formatNumber(kpis?.predicted_campaign_reach ?? 0, true)}
          subtitle="Combined creator impressions"
          accent="success"
        />
        <StatCard
          title="Average ROI"
          value={`${kpis?.avg_roi_estimate ?? 0}x`}
          subtitle="Weighted portfolio estimate"
          accent="lavender"
        />
      </div>

      <GlassCard className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <FileBarChart2 className="h-5 w-5 text-lavender" />
          <h2 className="text-base font-semibold text-white">Executive Campaign Summary</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-lavender/10 uppercase tracking-wider text-ink-secondary">
                <th scope="col" className="px-4 py-3 font-medium">Campaign</th>
                <th scope="col" className="px-4 py-3 font-medium">Category</th>
                <th scope="col" className="px-4 py-3 font-medium">Budget</th>
                <th scope="col" className="px-4 py-3 font-medium">Predicted Reach</th>
                <th scope="col" className="px-4 py-3 font-medium">Est. ROI</th>
                <th scope="col" className="px-4 py-3 font-medium">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lavender/10">
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-medium text-white">{c.name}</td>
                  <td className="px-4 py-3 text-ink-secondary">{c.category}</td>
                  <td className="px-4 py-3 font-mono text-white">{formatCurrency(c.budget)}</td>
                  <td className="px-4 py-3 font-mono text-lavender">{formatNumber(c.predicted_reach, true)}</td>
                  <td className="px-4 py-3 font-mono text-status-success">{c.roi_estimate}x</td>
                  <td className="px-4 py-3 text-ink-secondary">{c.risk_level}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}
