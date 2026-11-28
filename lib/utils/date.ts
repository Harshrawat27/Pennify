import { appLocale } from '@/lib/i18n';

// All month/weekday names come from the device's Intl data in the app's
// language (e.g. "Februar", "2月", "févr."), so nothing here is hardcoded.

/** Localized month names, January first. */
export function monthNames(style: 'long' | 'short' | 'narrow' = 'long'): string[] {
  const loc = appLocale();
  return Array.from({ length: 12 }, (_, i) =>
    new Date(2026, i, 1).toLocaleDateString(loc, { month: style })
  );
}

/** Localized weekday names, Sunday first (matches Date.getDay()). */
export function weekdayNames(style: 'long' | 'short' | 'narrow' = 'short'): string[] {
  const loc = appLocale();
  // 2026-03-01 is a Sunday
  return Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 2, 1 + i).toLocaleDateString(loc, { weekday: style })
  );
}

/** Format a Date in the app's language. */
export function formatDate(d: Date, opts: Intl.DateTimeFormatOptions): string {
  return d.toLocaleDateString(appLocale(), opts);
}

/** "YYYY-MM-DD" → localized date, e.g. "15 Feb 2026" / "15. Feb. 2026" / "2026年2月15日" */
export function formatDateMedium(date: string): string {
  const d = new Date(date + 'T00:00:00');
  return formatDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Returns today's date as "YYYY-MM-DD" in the device's local timezone */
export function localDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Returns current month as "YYYY-MM" in the device's local timezone */
export function currentMonth(): string {
  return localDateString().slice(0, 7);
}

/** "2026-02" → "February 2026" (localized) */
export function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return formatDate(new Date(y, m - 1, 1), { month: 'long', year: 'numeric' });
}

/** "2026-02" → "Feb 2026" (localized) */
export function formatMonthShort(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return formatDate(new Date(y, m - 1, 1), { month: 'short', year: 'numeric' });
}

/** "2026-02" → "2026-01" */
export function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** "2026-02" → "2026-03" */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** Returns true if month equals the current calendar month */
export function isCurrentMonth(month: string): boolean {
  return month === currentMonth();
}

/** Returns inclusive date range for a month */
export function monthToDateRange(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  return {
    start: `${month}-01`,
    end: `${month}-${String(days).padStart(2, '0')}`,
  };
}

/** Returns last N months as "YYYY-MM" strings, newest first */
export function getLastNMonths(n: number): string[] {
  const months: string[] = [];
  let m = currentMonth();
  for (let i = 0; i < n; i++) {
    months.push(m);
    m = prevMonth(m);
  }
  return months;
}

/** "YYYY-MM-DD" → "15 Feb" (localized) */
export function formatDateShort(date: string): string {
  const d = new Date(date + 'T00:00:00');
  return formatDate(d, { day: 'numeric', month: 'short' });
}
