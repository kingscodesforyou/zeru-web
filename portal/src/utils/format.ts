import type { UiLocale } from '../siteConfig';

export function formatMoney(amountMinor: number, currency = 'CNY'): string {
  const major = amountMinor / 100;
  const formatted = Number.isInteger(major) ? String(major) : major.toFixed(2);
  const code = currency.toUpperCase();
  if (code === 'CNY') {
    return `¥${formatted}`;
  }
  if (code === 'USD') {
    return `$${formatted}`;
  }
  return `${code} ${formatted}`;
}

export function formatDateTime(iso?: string | null, locale: UiLocale = 'zh-CN'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale === 'en' ? 'en-US' : 'zh-CN', {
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

export function formatCreditsUnits(units?: number | null): string {
  if (units === null || units === undefined || Number.isNaN(units)) return '0';
  const rounded = Math.round(units);
  if (rounded === 0) return '0';
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 10);
  const frac = abs % 10;
  return frac === 0 ? `${sign}${whole}` : `${sign}${whole}.${frac}`;
}
