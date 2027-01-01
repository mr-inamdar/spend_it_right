import { useEffect } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

export default function ConfirmDeleteModal({
  open,
  title = 'Delete Campaign',
  itemName,
  description,
  busy = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={() => {
          if (!busy) onCancel?.();
        }}
      />
      <div className="glass-card relative z-10 w-full max-w-md p-6 shadow-glow">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-status-danger/30 bg-status-danger/10 text-status-danger">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="confirm-delete-title" className="text-base font-semibold text-white">
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                {description || (
                  <>
                    Are you sure you want to permanently delete{' '}
                    <span className="font-medium text-white">
                      {itemName || 'this campaign'}
                    </span>
                    ? This action cannot be undone.
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1 text-ink-secondary transition hover:bg-lavender/10 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div className="mt-4 rounded-xl border border-status-danger/30 bg-status-danger/10 px-3.5 py-2.5 text-xs text-status-danger">
            {error}
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="ghost-button px-4 py-2 text-xs font-medium disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-xl border border-status-danger/40 bg-status-danger/20 px-4 py-2 text-xs font-semibold text-status-danger transition hover:bg-status-danger/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{busy ? 'Deleting…' : 'Delete Campaign'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
