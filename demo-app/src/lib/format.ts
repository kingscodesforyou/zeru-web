import type { DemoLocale } from '../types';

export function toDateKey(iso: string): string {
  const date = new Date(iso);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isToday(iso: string): boolean {
  return toDateKey(iso) === toDateKey(new Date().toISOString());
}

export function isYesterday(iso: string): boolean {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return toDateKey(iso) === toDateKey(yesterday.toISOString());
}

export function formatDate(iso: string, locale: DemoLocale, withTime = false): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    month: 'short',
    day: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date);
}

export function formatDateKey(key: string, locale: DemoLocale): string {
  const date = new Date(`${key}T12:00:00`);
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatMonthLabel(year: number, monthIndex: number, locale: DemoLocale): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    year: 'numeric',
    month: 'long',
  }).format(new Date(year, monthIndex, 1));
}

export function formatRelative(iso: string, locale: DemoLocale): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  const formatter = new Intl.RelativeTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    numeric: 'auto',
  });
  if (Math.abs(minutes) < 60) return formatter.format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) return formatter.format(-days, 'day');
  return formatDate(iso, locale);
}

export function weekdayLabels(locale: DemoLocale): string[] {
  const formatter = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    weekday: 'short',
  });
  const base = new Date(2026, 0, 5); // Monday
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(base);
    day.setDate(base.getDate() + index);
    return formatter.format(day);
  });
}

export function formatTime(iso: string, locale: DemoLocale): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function monthMatrix(year: number, monthIndex: number): (string | null)[][] {
  const first = new Date(year, monthIndex, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: startOffset }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, monthIndex, day);
    cells.push(toDateKey(date.toISOString()));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}
