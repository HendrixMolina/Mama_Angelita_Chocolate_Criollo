import type {
  AppState,
  AuditEvent,
  DomainEvent,
  DomainEventType,
  IdFn,
  StockLevel,
} from '../models/domain';

export function quantityOf(state: AppState, productId: string): number {
  return state.stock.find((item) => item.productId === productId)?.quantity ?? 0;
}

export function withQuantity(state: AppState, productId: string, quantity: number): AppState {
  const exists = state.stock.some((item) => item.productId === productId);
  const stock: StockLevel[] = exists
    ? state.stock.map((item) => (item.productId === productId ? { ...item, quantity } : item))
    : [...state.stock, { productId, quantity }];
  return { ...state, stock };
}

export function pushAudit(
  state: AppState,
  ids: IdFn,
  event: Omit<AuditEvent, 'id'>,
): AppState {
  const entry: AuditEvent = { ...event, id: ids('aud') };
  return { ...state, audit: [entry, ...state.audit].slice(0, 300) };
}

export function domainEvent(
  type: DomainEventType,
  at: string,
  payload: Record<string, string | number | boolean | null>,
): DomainEvent {
  return { type, at, payload };
}

export function userById(state: AppState, userId: string) {
  return state.users.find((user) => user.id === userId);
}

export function isActiveAdmin(state: AppState, userId: string): boolean {
  const user = userById(state, userId);
  return !!user && user.role === 'admin' && user.status === 'active';
}

export function activeAdminCount(state: AppState): number {
  return state.users.filter((user) => user.role === 'admin' && user.status === 'active').length;
}
