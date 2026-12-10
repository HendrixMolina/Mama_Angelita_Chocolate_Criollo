import { isKnownPayment } from './payment';
import { findSessionByDate, openSession } from './cash.ops';
import { domainEvent, pushAudit, quantityOf, userById, withQuantity } from './state';
import { err, ok, type Mutation, type Result } from './result';
import { formatSaleNumber } from '../utils/ids';
import type { AppState, CashAdjustment, IdFn, InventoryMovement, PaymentMethod, Sale, SaleLine } from '../models/domain';

export interface SaleItemInput {
  productId: string;
  quantity: number;
}

export interface RegisterSaleInput {
  sellerId: string;
  paymentMethod: PaymentMethod;
  items: SaleItemInput[];
  nowIso: string;
  clientRequestId: string;
}

export interface VoidSaleInput {
  saleId: string;
  userId: string;
  reason: string;
  nowIso: string;
}

export interface VoidSaleData {
  sale: Sale;
  historicalCash: boolean;
}

export function registerSale(
  state: AppState,
  input: RegisterSaleInput,
  ids: IdFn,
): Result<Mutation<Sale>> {
  if (input.clientRequestId) {
    const existing = state.sales.find((sale) => sale.clientRequestId === input.clientRequestId);
    if (existing) {
      return ok({ state, events: [], data: existing });
    }
  }
  const seller = userById(state, input.sellerId);
  if (!seller || seller.status !== 'active') {
    return err('El usuario que registra la venta no está activo.');
  }
  if (!isKnownPayment(input.paymentMethod)) {
    return err('Selecciona un método de pago.');
  }
  if (input.items.length === 0) {
    return err('Agrega al menos un producto para registrar la venta.');
  }
  const open = openSession(state);
  if (input.paymentMethod === 'cash' && !open) {
    return err('No hay una caja abierta. Las ventas en efectivo necesitan una caja abierta. Las transferencias pueden registrarse igual.');
  }
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return err('Las cantidades deben ser números enteros mayores a cero.');
    }
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }
  const lines: SaleLine[] = [];
  for (const [productId, quantity] of quantities) {
    const product = state.products.find((item) => item.id === productId);
    if (!product || product.status !== 'active') {
      return err('Hay un producto desactivado o inexistente en el pedido.');
    }
    const available = quantityOf(state, productId);
    if (quantity > available) {
      return err(`No hay stock suficiente de ${product.name}. Disponible: ${available}.`);
    }
    lines.push({
      productId,
      sku: product.sku,
      name: product.name,
      quantity,
      unitPriceCents: product.salePriceCents,
      unitCostCents: product.costCents,
    });
  }
  const saleNumber = state.sequence.sale + 1;
  const saleId = ids('sale');
  let next = state;
  const movements: InventoryMovement[] = [];
  for (const line of lines) {
    const previous = quantityOf(next, line.productId);
    const nextQty = previous - line.quantity;
    next = withQuantity(next, line.productId, nextQty);
    movements.push({
      id: ids('mov'),
      productId: line.productId,
      type: 'sale_out',
      quantity: line.quantity,
      previousStock: previous,
      nextStock: nextQty,
      userId: input.sellerId,
      saleId,
      reason: 'Salida por venta',
      notes: '',
      occurredAt: input.nowIso,
    });
  }
  const sale: Sale = {
    id: saleId,
    number: formatSaleNumber(saleNumber),
    occurredAt: input.nowIso,
    sellerId: input.sellerId,
    lines,
    totalCents: lines.reduce((sum, line) => sum + line.quantity * line.unitPriceCents, 0),
    paymentMethod: input.paymentMethod,
    status: 'valid',
    cashSessionId: input.paymentMethod === 'cash' ? open?.id ?? null : null,
    clientRequestId: input.clientRequestId || null,
    voidReason: null,
    voidedAt: null,
    voidedBy: null,
  };
  next = {
    ...next,
    sequence: { ...next.sequence, sale: saleNumber },
    sales: [sale, ...next.sales],
    movements: [...movements, ...next.movements],
  };
  next = pushAudit(next, ids, {
    type: 'sale.created',
    at: input.nowIso,
    userId: input.sellerId,
    message: `Venta ${sale.number} registrada`,
    entityId: sale.id,
  });
  return ok({
    state: next,
    data: sale,
    events: [
      domainEvent('sale.created', input.nowIso, { saleId: sale.id, number: sale.number }),
      domainEvent('inventory.updated', input.nowIso, { reason: 'sale', saleId: sale.id }),
    ],
  });
}

export function voidSale(state: AppState, input: VoidSaleInput, ids: IdFn): Result<Mutation<VoidSaleData>> {
  const reason = input.reason.trim();
  if (reason.length < 5) {
    return err('Indica un motivo de anulación de al menos 5 caracteres.');
  }
  const actor = userById(state, input.userId);
  if (!actor || actor.role !== 'admin' || actor.status !== 'active') {
    return err('Solo un administrador puede anular ventas.');
  }
  const sale = state.sales.find((item) => item.id === input.saleId);
  if (!sale) {
    return err('No se encontró la venta.');
  }
  if (sale.status === 'voided') {
    return err('Esta venta ya fue anulada.');
  }
  let next = state;
  const movements: InventoryMovement[] = [];
  for (const line of sale.lines) {
    const previous = quantityOf(next, line.productId);
    const nextQty = previous + line.quantity;
    next = withQuantity(next, line.productId, nextQty);
    movements.push({
      id: ids('mov'),
      productId: line.productId,
      type: 'sale_void_in',
      quantity: line.quantity,
      previousStock: previous,
      nextStock: nextQty,
      userId: input.userId,
      saleId: sale.id,
      reason: 'Entrada por anulación de venta',
      notes: reason,
      occurredAt: input.nowIso,
    });
  }
  const voided: Sale = {
    ...sale,
    status: 'voided',
    voidReason: reason,
    voidedAt: input.nowIso,
    voidedBy: input.userId,
  };
  next = {
    ...next,
    sales: next.sales.map((item) => (item.id === sale.id ? voided : item)),
    movements: [...movements, ...next.movements],
  };
  let historicalCash = false;
  if (sale.paymentMethod === 'cash' && sale.cashSessionId) {
    const session = next.cashSessions.find((item) => item.id === sale.cashSessionId);
    if (session?.status === 'closed') {
      historicalCash = true;
      const adjustment: CashAdjustment = {
        id: ids('cadj'),
        sessionId: session.id,
        createdAt: input.nowIso,
        userId: input.userId,
        reason: `Anulación de ${sale.number}. ${reason}`,
        amountCents: -sale.totalCents,
        sourceType: 'voided_sale',
        sourceId: sale.id,
        appliesTo: 'historical',
        reviewed: false,
      };
      next = { ...next, cashAdjustments: [adjustment, ...next.cashAdjustments] };
    }
  }
  next = pushAudit(next, ids, {
    type: 'sale.voided',
    at: input.nowIso,
    userId: input.userId,
    message: `Venta ${sale.number} anulada`,
    entityId: sale.id,
  });
  return ok({
    state: next,
    data: { sale: voided, historicalCash },
    events: [
      domainEvent('sale.voided', input.nowIso, { saleId: sale.id, historicalCash }),
      domainEvent('inventory.updated', input.nowIso, { reason: 'void', saleId: sale.id }),
    ],
  });
}

export function saleUnits(sale: Sale): number {
  return sale.lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function saleGrossProfit(sale: Sale): number {
  return sale.lines.reduce(
    (sum, line) => sum + line.quantity * (line.unitPriceCents - line.unitCostCents),
    0,
  );
}

export function saleCogs(sale: Sale): number {
  return sale.lines.reduce((sum, line) => sum + line.quantity * line.unitCostCents, 0);
}

export function sessionForSaleDate(state: AppState, occurredAt: string) {
  return findSessionByDate(state, occurredAt.slice(0, 10));
}
