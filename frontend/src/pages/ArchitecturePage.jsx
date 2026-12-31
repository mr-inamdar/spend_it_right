import { CheckCircle2, FolderTree, Layers, Server } from 'lucide-react';
import GlassCard from '../components/GlassCard';

const BACKEND_MODULES = [
  { path: 'app/main.py', role: 'FastAPI entry point, CORS, lifespan DB init' },
  { path: 'app/database.py', role: 'SQLite SQLAlchemy engine, sessions, health check' },
  { path: 'app/models/', role: 'ORM models (ready for creators, campaigns, allocations)' },
  { path: 'app/schemas/', role: 'Pydantic request/response validation schemas' },
  { path: 'app/routes/', role: 'REST API routers (/api/health active)' },
  { path: 'app/services/', role: 'Domain business logic and scoring services' },
  { path: 'app/agents/', role: 'AI planning and recommendation agents' },
  { path: 'app/ml/', role: 'Pandas, NumPy, and Scikit-learn forecasting pipelines' },
  { path: 'app/utils/', role: 'Shared utility helpers and configuration' },
];

const FRONTEND_MODULES = [
  { path: 'src/layouts/AppShell.jsx', role: 'Responsive sidebar, topbar, mobile drawer shell' },
  { path: 'src/components/', role: 'GlassCard, StatusBadge, StatCard, Sidebar, Topbar' },
  { path: 'src/pages/', role: 'Overview, System Status, and Architecture views' },
  { path: 'src/services/', role: 'Axios API client and health endpoint service' },
  { path: 'src/hooks/', role: 'useHealthStatus polling and latency history hook' },
  { path: 'src/styles/index.css', role: 'Dark AI SaaS design tokens and glassmorphism' },
];

export default function ArchitecturePage({ health }) {
  return (
    <div className="space-y-6">
      <GlassCard className="p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-lavender/20 bg-violet-accent/15 text-lavender">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Project Architecture</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Spend It Right separates the React frontend and FastAPI backend cleanly so future
              campaign planning, creator scoring, budget optimization, and risk analysis modules
              plug directly into dedicated folders.
            </p>
          </div>
        </div>
      </GlassCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GlassCard className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <Server className="h-4 w-4 text-lavender" aria-hidden="true" />
            <h3 className="text-base font-semibold text-white">Backend Structure</h3>
          </div>
          <ul className="space-y-2.5">
            {BACKEND_MODULES.map((mod) => (
              <li
                key={mod.path}
                className="flex items-start gap-3 rounded-xl border border-lavender/10 bg-obsidian/50 px-3.5 py-2.5"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-medium text-lavender">{mod.path}</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{mod.role}</p>
                </div>
              </li>
            ))}
          </ul>
        </GlassCard>

        <GlassCard className="p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-lavender" aria-hidden="true" />
            <h3 className="text-base font-semibold text-white">Frontend Structure</h3>
          </div>
          <ul className="space-y-2.5">
            {FRONTEND_MODULES.map((mod) => (
              <li
                key={mod.path}
                className="flex items-start gap-3 rounded-xl border border-lavender/10 bg-obsidian/50 px-3.5 py-2.5"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-medium text-lavender">{mod.path}</p>
                  <p className="mt-0.5 text-xs text-ink-secondary">{mod.role}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-5 rounded-xl border border-lavender/15 bg-violet-accent/10 p-4">
            <p className="text-xs font-semibold text-white">Active API Connection</p>
            <p className="mt-1 text-xs text-ink-secondary">
              {health
                ? `Connected to ${health.app_name} v${health.version} (${health.database.dialect} ready).`
                : 'Start the FastAPI backend to verify live API metadata.'}
            </p>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
