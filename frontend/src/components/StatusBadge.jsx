const VARIANTS = {
  healthy: {
    label: 'Online',
    dot: 'bg-status-success shadow-[0_0_8px_rgba(110,231,183,0.8)]',
    pill: 'bg-status-success/10 text-status-success border-status-success/25',
  },
  degraded: {
    label: 'Degraded',
    dot: 'bg-status-warning shadow-[0_0_8px_rgba(252,211,77,0.75)]',
    pill: 'bg-status-warning/10 text-status-warning border-status-warning/25',
  },
  offline: {
    label: 'Offline',
    dot: 'bg-status-danger shadow-[0_0_8px_rgba(253,164,175,0.75)]',
    pill: 'bg-status-danger/10 text-status-danger border-status-danger/25',
  },
  checking: {
    label: 'Checking',
    dot: 'bg-lavender animate-pulse',
    pill: 'bg-lavender/10 text-lavender border-lavender/25',
  },
};

export default function StatusBadge({ status = 'checking', label }) {
  const variant = VARIANTS[status] || VARIANTS.checking;

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium tracking-wide ${variant.pill}`}
    >
      <span className={`h-2 w-2 rounded-full ${variant.dot}`} aria-hidden="true" />
      <span>{label || variant.label}</span>
    </span>
  );
}
