import { Activity, Clock, RefreshCw } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import StatusBadge from '../components/StatusBadge';
import { getApiBaseUrl } from '../services/api';

export default function SystemStatusPage({
  health,
  status,
  httpStatus,
  roundTripMs,
  lastChecked,
  error,
  refreshing,
  autoRefresh,
  setAutoRefresh,
  onRefresh,
}) {
  const apiBaseUrl = getApiBaseUrl();

  const rows = [
    {
      service: 'FastAPI Server',
      endpoint: `${apiBaseUrl}/health`,
      state: status === 'offline' ? 'offline' : 'healthy',
      detail: health
        ? `${health.app_name} (${health.environment})`
        : error || 'Awaiting response',
      latency: roundTripMs !== null ? `${roundTripMs} ms` : '—',
    },
    {
      service: 'SQLite Database',
      endpoint: health?.database?.dialect || 'sqlite',
      state:
        health?.database?.status === 'connected'
          ? 'healthy'
          : error
            ? 'offline'
            : 'degraded',
      detail:
        health?.database?.status === 'connected'
          ? 'SELECT 1 connectivity check passed'
          : health?.database?.error || error || 'Unavailable',
      latency:
        health?.database?.latency_ms !== undefined
          ? `${health.database.latency_ms} ms`
          : '—',
    },
    {
      service: 'Analytics & ML Stack',
      endpoint: 'In-process',
      state: health?.stack ? 'healthy' : error ? 'offline' : 'checking',
      detail: health?.stack
        ? `pandas ${health.stack.pandas} · numpy ${health.stack.numpy} · sklearn ${health.stack.scikit_learn}`
        : 'Not reported yet',
      latency: 'Local',
    },
  ];

  return (
    <div className="space-y-6">
      <GlassCard className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">System Diagnostics</h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Inspect real-time connectivity between the React client, FastAPI backend, and SQLite database.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-lavender/15 bg-obsidian/50 px-3 py-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-violet-accent"
              />
              <span>Auto-poll (15s)</span>
            </label>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="accent-button inline-flex items-center gap-2 px-4 py-2 text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Checking…' : 'Check Now'}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-lavender/10 bg-obsidian/50 px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-ink-secondary">HTTP Status</p>
            <p className="mt-1 font-mono text-sm font-medium text-white">
              {httpStatus ?? '—'}
            </p>
          </div>
          <div className="rounded-xl border border-lavender/10 bg-obsidian/50 px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-ink-secondary">Base URL</p>
            <p className="mt-1 truncate font-mono text-sm font-medium text-lavender">
              {apiBaseUrl}
            </p>
          </div>
          <div className="rounded-xl border border-lavender/10 bg-obsidian/50 px-4 py-3">
            <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-ink-secondary">
              <Clock className="h-3 w-3" aria-hidden="true" />
              Last Checked
            </p>
            <p className="mt-1 font-mono text-sm font-medium text-white">
              {lastChecked ? new Date(lastChecked).toLocaleString() : '—'}
            </p>
          </div>
        </div>
      </GlassCard>

      {/* Diagnostics Table */}
      <GlassCard className="overflow-hidden">
        <div className="border-b border-lavender/10 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-lavender" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-white">Component Health Checks</h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b border-lavender/10 text-[11px] uppercase tracking-wider text-ink-secondary">
                <th scope="col" className="px-6 py-3 font-medium">Component</th>
                <th scope="col" className="px-6 py-3 font-medium">Target</th>
                <th scope="col" className="px-6 py-3 font-medium">Status</th>
                <th scope="col" className="px-6 py-3 font-medium">Latency</th>
                <th scope="col" className="px-6 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-lavender/10">
              {rows.map((row) => (
                <tr key={row.service} className="transition hover:bg-lavender/5">
                  <td className="px-6 py-4 font-medium text-white">{row.service}</td>
                  <td className="px-6 py-4 font-mono text-xs text-lavender">{row.endpoint}</td>
                  <td className="px-6 py-4">
                    <StatusBadge status={row.state} />
                  </td>
                  <td className="px-6 py-4 font-mono text-xs text-white">{row.latency}</td>
                  <td className="px-6 py-4 text-xs text-ink-secondary">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* Raw JSON Payload */}
      <GlassCard className="p-5 sm:p-6">
        <h3 className="text-sm font-semibold text-white">Raw Health Payload</h3>
        <pre className="mt-3 max-h-72 overflow-auto rounded-xl border border-lavender/10 bg-obsidian/80 p-4 font-mono text-xs leading-relaxed text-lavender">
          {health ? JSON.stringify(health, null, 2) : error || 'Waiting for response…'}
        </pre>
      </GlassCard>
    </div>
  );
}
