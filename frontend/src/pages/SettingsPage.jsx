import { RefreshCw, Server } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import StatusBadge from '../components/StatusBadge';
import { getApiBaseUrl } from '../services/api';

export default function SettingsPage({
  workspace,
  healthState,
}) {
  const { health, status, roundTripMs, lastChecked, refreshing, autoRefresh, setAutoRefresh, refresh } = healthState;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Settings &amp; System Health</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Workspace configuration and live FastAPI / SQLite diagnostics.
        </p>
      </div>

      <GlassCard className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Workspace Profile</h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Active workspace: <span className="font-medium text-lavender">{workspace}</span> · Signed in as Alex Morgan
            </p>
          </div>
          <StatusBadge status={status} />
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <div className="flex flex-col gap-4 border-b border-lavender/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Server className="h-5 w-5 text-lavender" />
            <div>
              <h2 className="text-base font-semibold text-white">Backend Connectivity</h2>
              <p className="text-xs text-ink-secondary">Base URL: <code className="font-mono text-lavender">{getApiBaseUrl()}</code></p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-lavender/15 bg-obsidian/50 px-3 py-1.5 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="accent-violet-accent"
              />
              Auto-poll (15s)
            </label>
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              className="accent-button inline-flex items-center gap-2 px-3.5 py-2 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Run Health Check</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-ink-secondary">SQLite Status</p>
            <p className="mt-1 font-mono text-sm text-white">
              {health?.database?.status ?? 'Checking…'}
            </p>
          </div>
          <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-ink-secondary">API Round-Trip</p>
            <p className="mt-1 font-mono text-sm text-lavender">
              {roundTripMs !== null ? `${roundTripMs} ms` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-lavender/10 bg-obsidian/55 p-3.5">
            <p className="text-[11px] uppercase tracking-wider text-ink-secondary">Last Checked</p>
            <p className="mt-1 font-mono text-sm text-white">
              {lastChecked ? new Date(lastChecked).toLocaleTimeString() : '—'}
            </p>
          </div>
        </div>

        {health?.stack ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {Object.entries(health.stack).map(([k, v]) => (
              <div key={k} className="rounded-xl border border-lavender/10 bg-obsidian/50 px-3 py-2 text-center">
                <p className="text-[10px] uppercase tracking-wider text-ink-secondary">{k.replace('_', '-')}</p>
                <p className="mt-0.5 font-mono text-xs font-medium text-lavender">v{v}</p>
              </div>
            ))}
          </div>
        ) : null}
      </GlassCard>
    </div>
  );
}
