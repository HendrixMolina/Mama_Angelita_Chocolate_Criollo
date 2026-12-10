import { Pipe, PipeTransform } from '@angular/core';
import { formatDate, formatDateTime, formatTime } from '../../core/utils/dates';
import { formatMoney, formatPercent } from '../../core/utils/money';

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(cents: number | null | undefined): string {
    if (cents === null || cents === undefined) {
      return '—';
    }
    return formatMoney(cents);
  }
}

@Pipe({ name: 'percent' })
export class PercentPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return formatPercent(value ?? null);
  }
}

@Pipe({ name: 'ecDate' })
export class EcDatePipe implements PipeTransform {
  transform(value: string | null | undefined, mode: 'date' | 'time' | 'datetime' = 'datetime'): string {
    if (!value) {
      return '—';
    }
    if (mode === 'date') return formatDate(value);
    if (mode === 'time') return formatTime(value);
    return formatDateTime(value);
  }
}
