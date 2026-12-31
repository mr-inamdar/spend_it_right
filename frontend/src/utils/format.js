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
