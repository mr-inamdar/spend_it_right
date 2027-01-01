export function formatCurrency(value, compact = false) {
  const num = Number(value) || 0;
  if (compact) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(num);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatINR(value, compact = false) {
  const num = Number(value) || 0;
  if (compact) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(num);
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(value) {
  if (!value) return 'Not set';
  const datePart = String(value).slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  }
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function calculateDurationDays(startDate, endDate) {
  if (!startDate || !endDate) return null;
  const start = new Date(`${String(startDate).slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff + 1 : null;
}

export function extractApiError(err, fallback = 'Something went wrong. Please try again.') {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const msg = item?.msg || 'Invalid value';
        return msg.replace(/^Value error,\s*/i, '');
      })
      .join(' ');
  }
  return err?.message || fallback;
}

export function getObjectiveBadgeClass(objective) {
  switch (objective) {
    case 'Product Launch':
      return 'border-violet-accent/35 bg-violet-accent/15 text-lavender';
    case 'Conversions':
      return 'border-status-success/25 bg-status-success/10 text-status-success';
    case 'Engagement':
      return 'border-lavender/30 bg-lavender/10 text-lavender';
    case 'Website Traffic':
      return 'border-sky-400/25 bg-sky-400/10 text-sky-300';
    case 'Brand Awareness':
    default:
      return 'border-status-warning/25 bg-status-warning/10 text-status-warning';
  }
}

export function formatNumber(value, compact = false) {
  const num = Number(value) || 0;
  if (compact) {
    return new Intl.NumberFormat('en-US', {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(num);
  }
  return new Intl.NumberFormat('en-US').format(num);
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case 'Active':
    case 'Completed':
    case 'Low':
      return 'border-status-success/25 bg-status-success/10 text-status-success';
    case 'Optimizing':
    case 'Planning':
    case 'Medium':
      return 'border-status-warning/25 bg-status-warning/10 text-status-warning';
    case 'Paused':
    case 'High':
      return 'border-status-danger/25 bg-status-danger/10 text-status-danger';
    default:
      return 'border-lavender/25 bg-lavender/10 text-lavender';
  }
}
