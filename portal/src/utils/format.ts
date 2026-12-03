export function formatMoney(amountMinor: number, currency = 'CNY'): string {
  const major = amountMinor / 100;
  const formatted = Number.isInteger(major) ? String(major) : major.toFixed(2);
  if (currency.toUpperCase() === 'CNY') {
    return `¥${formatted}`;
  }
  return `${currency.toUpperCase()} ${formatted}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace(/\.00$/, '')} GB`;
}
