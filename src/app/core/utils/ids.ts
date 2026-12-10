import type { IdFn } from '../models/domain';

export function runtimeId(prefix: string): string {
  const random =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${random}`;
}

export function sequentialIds(start = 0): IdFn {
  let current = start;
  return (prefix: string) => {
    current += 1;
    return `${prefix}_${current.toString().padStart(4, '0')}`;
  };
}

export function formatSaleNumber(sequence: number): string {
  return `V-${sequence.toString().padStart(5, '0')}`;
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
