import GlassCard from './GlassCard';

export default function StatCard({ title, value, subtitle, icon: Icon, accent = 'lavender' }) {
  const iconStyles =
    accent === 'success'
      ? 'bg-status-success/10 text-status-success border-status-success/20'
      : accent === 'warning'
        ? 'bg-status-warning/10 text-status-warning border-status-warning/20'
        : accent === 'danger'
          ? 'bg-status-danger/10 text-status-danger border-status-danger/20'
          : 'bg-violet-accent/15 text-lavender border-lavender/20';

  return (
    <GlassCard interactive className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-secondary">
            {title}
          </p>
          <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-white">
            {value}
          </p>
          {subtitle ? (
            <p className="mt-1.5 text-xs text-ink-secondary">{subtitle}</p>
          ) : null}
        </div>
        {Icon ? (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconStyles}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        ) : null}
      </div>
    </GlassCard>
  );
}
