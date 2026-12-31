import { Loader2 } from 'lucide-react';

export default function LoadingState({ label = 'Loading workspace data…' }) {
  return (
    <div className="glass-card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-lavender" aria-hidden="true" />
      <p className="text-sm text-ink-secondary">{label}</p>
    </div>
  );
}
