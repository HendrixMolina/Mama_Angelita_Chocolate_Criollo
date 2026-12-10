import { REGION } from '../config/app-config';

const moneyFormatter = new Intl.NumberFormat(REGION.locale, {
  style: 'currency',
  currency: REGION.currency,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat(REGION.locale, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

export function formatMoney(cents: number): string {
  return moneyFormatter.format(cents / 100);
}

export function formatPercent(value: number | null): string {
  if (value === null || Number.isNaN(value)) {
    return '—';
  }
  return `${percentFormatter.format(value)}%`;
}

export function marginPercent(profitCents: number, revenueCents: number): number | null {
  if (revenueCents === 0) {
    return null;
  }
  return (profitCents / revenueCents) * 100;
}

/** Interpreta un monto escrito por una persona y lo convierte a centavos enteros. */
export function parseMoneyToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/\$/g, '').replace(/\s/g, '');
  if (!cleaned) {
    return null;
  }
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized =
      cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else {
    normalized = cleaned.replace(',', '.');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const [whole, fraction = ''] = normalized.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function centsToInput(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const fraction = Math.abs(cents % 100)
    .toString()
    .padStart(2, '0');
  return `${whole}.${fraction}`;
}
