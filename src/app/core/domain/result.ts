export interface Ok<T> {
  ok: true;
  value: T;
}

export interface Err {
  ok: false;
  error: string;
  code?: 'historical_cash' | 'validation';
}

export type Result<T> = Ok<T> | Err;

export interface Mutation<T> {
  state: import('../models/domain').AppState;
  events: import('../models/domain').DomainEvent[];
  data: T;
}

export function ok<T>(value: T): Ok<T> {
  return { ok: true, value };
}

export function err(error: string, code?: Err['code']): Err {
  return code ? { ok: false, error, code } : { ok: false, error };
}
