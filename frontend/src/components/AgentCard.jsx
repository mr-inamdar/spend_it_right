import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Play,
} from 'lucide-react';
import { useState } from 'react';
import GlassCard from './GlassCard';

function statusMeta(status) {
  switch (status) {
    case 'ok':
      return {
        label: 'Healthy Signal',
        pill: 'border-status-success/30 bg-status-success/10 text-status-success',
        dot: 'bg-status-success',
      };
    case 'warning':
      return {
        label: 'Review Needed',
        pill: 'border-status-warning/30 bg-status-warning/10 text-status-warning',
        dot: 'bg-status-warning',
      };
    case 'insufficient_data':
      return {
        label: 'Insufficient Data',
        pill: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
        dot: 'bg-status-danger',
      };
    default:
      return {
        label: 'Ready',
        pill: 'border-lavender/20 bg-lavender/10 text-ink-secondary',
        dot: 'bg-ink-secondary',
      };
  }
}

function confidenceBarColor(confidence) {
  if (confidence >= 70) return 'from-status-success/80 to-status-success';
  if (confidence >= 50) return 'from-violet-accent to-lavender';
  return 'from-status-warning/80 to-status-warning';
}

export default function AgentCard({
  title,
  subtitle,
  icon: Icon,
  result,
  running = false,
  error = null,
  onRun,
}) {
  const [showWarnings, setShowWarnings] = useState(false);
  const meta = statusMeta(result?.status);
  const confidence = result ? Math.max(0, Math.min(100, Number(result.confidence) || 0)) : 0;

  return (
    <GlassCard className="flex h-full flex-col p-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-lavender/25 bg-violet-accent/15 text-lavender">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <p className="mt-0.5 text-xs text-ink-secondary">{subtitle}</p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${meta.pill}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
          {meta.label}
        </span>
      </div>

      {/* Confidence indicator */}
      <div className="mt-4 rounded-xl border border-lavender/10 bg-obsidian/50 p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-ink-secondary">Confidence</span>
          <span className="font-mono font-semibold text-white">
            {result ? `${confidence}%` : '—'}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-lavender/10">
          <div
            className={`h-full rounded-full bg-gradient-to-r transition-all duration-300 ${confidenceBarColor(
              confidence
            )}`}
            style={{ width: `${result ? confidence : 0}%` }}
          />
        </div>
      </div>

      {/* Error */}
      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-status-danger/35 bg-status-danger/10 px-3 py-2 text-xs text-status-danger"
        >
          {error}
        </div>
      ) : null}

      {/* Content */}
      <div className="mt-4 flex-1 space-y-4">
        {!result && !running ? (
          <div className="flex h-32 flex-col items-center justify-center rounded-xl border border-dashed border-lavender/15 bg-obsidian/35 px-4 text-center">
            <Info className="h-5 w-5 text-lavender/50" aria-hidden="true" />
            <p className="mt-2 text-xs text-ink-secondary">
              Click <strong className="text-white">Run Agent</strong> to execute live analysis.
            </p>
          </div>
        ) : running && !result ? (
          <div className="flex h-32 items-center justify-center gap-2 text-xs text-ink-secondary">
            <Loader2 className="h-4 w-4 animate-spin text-lavender" aria-hidden="true" />
            <span>Running {title}…</span>
          </div>
        ) : result ? (
          <>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-lavender">
                Recommendation
              </p>
              <p className="mt-1 text-xs leading-relaxed text-white">
                {result.recommendation}
              </p>
            </div>

            {result.evidence?.length > 0 ? (
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Evidence &amp; Findings
                </p>
                <ul className="space-y-1.5">
                  {result.evidence.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2 rounded-lg border border-lavender/10 bg-obsidian/45 px-2.5 py-2 text-[11px] leading-relaxed text-ink-secondary"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-lavender"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.warnings?.length > 0 ? (
              <div className="border-t border-lavender/10 pt-2.5">
                <button
                  type="button"
                  onClick={() => setShowWarnings((s) => !s)}
                  className="flex w-full items-center justify-between text-[11px] font-medium text-status-warning hover:opacity-90"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    {result.warnings.length} Warning{result.warnings.length === 1 ? '' : 's'} &amp; Caveats
                  </span>
                  {showWarnings ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                {showWarnings ? (
                  <ul className="mt-2 space-y-1.5">
                    {result.warnings.map((w) => (
                      <li
                        key={w}
                        className="rounded-lg border border-status-warning/25 bg-status-warning/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-status-warning"
                      >
                        {w}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      {/* Footer Action */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-lavender/10 pt-3.5">
        <span className="text-[10px] text-ink-secondary">
          {result?.ran_at
            ? `Updated ${new Date(result.ran_at).toLocaleTimeString()}`
            : 'Synthetic / SQLite grounded'}
        </span>
        <button
          type="button"
          disabled={running}
          onClick={onRun}
          className="ghost-button inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-lavender" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 text-lavender" aria-hidden="true" />
          )}
          <span>{running ? 'Running…' : result ? 'Re-run Agent' : 'Run Agent'}</span>
        </button>
      </div>
    </GlassCard>
  );
}
