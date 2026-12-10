import type { AdjustmentKind, AppState, IdFn, InventoryMovement } from '../models/domain';
import { ADJUSTMENT_LABELS } from './labels';
import { domainEvent, isActiveAdmin, pushAudit, quantityOf, withQuantity } from './state';
import { err, ok, type Mutation, type Result } from './result';

export interface RestockInput {
  productId: string;
  quantity: number;
  occurredAt: string;
  reason: string;
  notes: string;
  userId: string;
}

export interface AdjustInput {
  productId: string;
  direction: 'in' | 'out';
  quantity: number;
  kind: AdjustmentKind;
  justification: string;
  userId: string;
  occurredAt: string;
}

function movementBase(
  ids: IdFn,
  input: {
    productId: string;
    type: InventoryMovement['type'];
    quantity: number;
    previousStock: number;
    nextStock: number;
    userId: string;
    reason: string;
    notes: string;
    occurredAt: string;
    saleId?: string | null;
  },
): InventoryMovement {
  return {
    id: ids('mov'),
    productId: input.productId,
    type: input.type,
    quantity: input.quantity,
    previousStock: input.previousStock,
    nextStock: input.nextStock,
    userId: input.userId,
    saleId: input.saleId ?? null,
    reason: input.reason,
    notes: input.notes,
    occurredAt: input.occurredAt,
  };
}

export function restock(
  state: AppState,
  input: RestockInput,
  ids: IdFn,
): Result<Mutation<InventoryMovement>> {
  if (!isActiveAdmin(state, input.userId)) {
    return err('Solo un administrador puede reponer inventario.');
  }
  const product = state.products.find((item) => item.id === input.productId);
  if (!product) {
    return err('Selecciona un producto.');
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return err('La cantidad ingresada debe ser mayor a cero.');
  }
  if (input.reason.trim().length < 3) {
    return err('Indica el motivo de la reposición.');
  }
  const previous = quantityOf(state, product.id);
  const nextQty = previous + input.quantity;
  const entry = movementBase(ids, {
    productId: product.id,
    type: 'restock',
    quantity: input.quantity,
    previousStock: previous,
    nextStock: nextQty,
    userId: input.userId,
    reason: input.reason.trim(),
    notes: input.notes.trim(),
    occurredAt: input.occurredAt,
  });
  let next = withQuantity(state, product.id, nextQty);
  next = { ...next, movements: [entry, ...next.movements] };
  next = pushAudit(next, ids, {
    type: 'inventory.updated',
    at: input.occurredAt,
    userId: input.userId,
    message: `Reposición de ${product.name}: +${input.quantity}`,
    entityId: entry.id,
  });
  return ok({
    state: next,
    data: entry,
    events: [domainEvent('inventory.updated', input.occurredAt, { productId: product.id, movementId: entry.id })],
  });
}

export function adjustStock(
  state: AppState,
  input: AdjustInput,
  ids: IdFn,
): Result<Mutation<InventoryMovement>> {
  if (!isActiveAdmin(state, input.userId)) {
    return err('Solo un administrador puede ajustar el inventario.');
  }
  const product = state.products.find((item) => item.id === input.productId);
  if (!product) {
    return err('Selecciona un producto.');
  }
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    return err('La cantidad del ajuste debe ser mayor a cero.');
  }
  if (input.justification.trim().length < 10) {
    return err('La justificación debe tener al menos 10 caracteres.');
  }
  if ((input.kind === 'damaged' || input.kind === 'loss') && input.direction !== 'out') {
    return err('Los productos dañados o perdidos solo pueden reducir el inventario.');
  }
  const previous = quantityOf(state, product.id);
  const delta = input.direction === 'out' ? -input.quantity : input.quantity;
  const nextQty = previous + delta;
  if (nextQty < 0) {
    return err(`El ajuste dejaría el inventario de ${product.name} en negativo. Disponible: ${previous}.`);
  }
  const entry = movementBase(ids, {
    productId: product.id,
    type: input.direction === 'out' ? 'adjustment_out' : 'adjustment_in',
    quantity: input.quantity,
    previousStock: previous,
    nextStock: nextQty,
    userId: input.userId,
    reason: ADJUSTMENT_LABELS[input.kind],
    notes: input.justification.trim(),
    occurredAt: input.occurredAt,
  });
  let next = withQuantity(state, product.id, nextQty);
  next = { ...next, movements: [entry, ...next.movements] };
  next = pushAudit(next, ids, {
    type: 'inventory.updated',
    at: input.occurredAt,
    userId: input.userId,
    message: `Ajuste de ${product.name}: ${delta > 0 ? '+' : ''}${delta}`,
    entityId: entry.id,
  });
  return ok({
    state: next,
    data: entry,
    events: [domainEvent('inventory.updated', input.occurredAt, { productId: product.id, movementId: entry.id })],
  });
}
