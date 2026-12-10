import { REGION } from '../config/app-config';
import type { DateRange } from '../models/domain';

const WEEKDAYS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface GuayaquilParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
}

export function guayaquilParts(date: Date): GuayaquilParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: REGION.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  });
  const parts = formatter.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  let hour = Number(read('hour'));
  if (hour === 24) {
    hour = 0;
  }
  return {
    year: Number(read('year')),
    month: Number(read('month')),
    day: Number(read('day')),
    hour,
    minute: Number(read('minute')),
    weekday: WEEKDAYS[read('weekday')] ?? 0,
  };
}

export function guayaquilDate(date: Date): string {
  const parts = guayaquilParts(date);
  return toIsoDate(parts.year, parts.month, parts.day);
}

export function toIsoDate(year: number, month: number, day: number): string {
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
    .toString()
    .padStart(2, '0')}`;
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return toIsoDate(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
}

export function ecuadorDateTime(isoDate: string, hours: number, minutes: number): string {
  const hh = hours.toString().padStart(2, '0');
  const mm = minutes.toString().padStart(2, '0');
  return new Date(`${isoDate}T${hh}:${mm}:00-05:00`).toISOString();
}

export function formatDate(value: string | Date): string {
  const date =
    typeof value === 'string' && value.length === 10
      ? new Date(`${value}T12:00:00-05:00`)
      : new Date(value);
  return new Intl.DateTimeFormat(REGION.locale, {
    timeZone: REGION.timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatTime(value: string | Date): string {
  return new Intl.DateTimeFormat(REGION.locale, {
    timeZone: REGION.timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export function formatDateTime(value: string | Date): string {
  return `${formatDate(value)} ${formatTime(value)}`;
}

export function inRange(isoDate: string, range: DateRange): boolean {
  return isoDate >= range.start && isoDate <= range.end;
}

export function daysInclusive(range: DateRange): number {
  const start = Date.parse(`${range.start}T00:00:00Z`);
  const end = Date.parse(`${range.end}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

export function previousRange(range: DateRange): DateRange {
  const days = daysInclusive(range);
  const end = addDays(range.start, -1);
  return { start: addDays(end, -(days - 1)), end };
}

export function startOfWeek(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  return addDays(isoDate, delta);
}

export function startOfMonth(isoDate: string): string {
  return `${isoDate.slice(0, 8)}01`;
}

export function endOfMonth(isoDate: string): string {
  const [year, month] = isoDate.split('-').map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${isoDate.slice(0, 8)}${last.toString().padStart(2, '0')}`;
}

export function startOfYear(isoDate: string): string {
  return `${isoDate.slice(0, 4)}-01-01`;
}

export function endOfYear(isoDate: string): string {
  return `${isoDate.slice(0, 4)}-12-31`;
}

export type PeriodPreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_week'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom';

export function rangeForPreset(preset: PeriodPreset, now: Date, custom?: DateRange): DateRange {
  const today = guayaquilDate(now);
  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case 'yesterday': {
      const day = addDays(today, -1);
      return { start: day, end: day };
    }
    case 'this_week':
      return { start: startOfWeek(today), end: today };
    case 'last_week': {
      const start = addDays(startOfWeek(today), -7);
      return { start, end: addDays(start, 6) };
    }
    case 'this_month':
      return { start: startOfMonth(today), end: today };
    case 'last_month': {
      const end = addDays(startOfMonth(today), -1);
      return { start: startOfMonth(end), end };
    }
    case 'this_year':
      return { start: startOfYear(today), end: today };
    case 'custom':
      return custom ?? { start: today, end: today };
  }
}

export function saleTimestampDate(isoTimestamp: string): string {
  return guayaquilDate(new Date(isoTimestamp));
}
