import { paymentLabel } from './payment';
import { domainEvent, isActiveAdmin, pushAudit, userById } from './state';
import { err, ok, type Mutation, type Result } from './result';
import { saleTimestampDate } from '../utils/dates';
import type {
  AppState,
  CashAdjustment,
  CashDifferenceStatus,
  CashSession,
  Expense,
  IdFn,
  Sale,
} from '../models/domain';

export interface OpenCashInput {
  openingBalanceCents: number;
  notes: string;
  userId: string;
  nowIso: string;
}

export interface CloseCashInput {
  countedCashCents: number;
  notes: string;
  userId: string;
  nowIso: string;
}

export interface ManualAdjustmentInput {
  amountCents: number;
  reason: string;
  userId: string;
  nowIso: string;
}

export interface LedgerRow {
  id: string;
  occurredAt: string;
  typeLabel: string;
  concept: string;
  inflowCents: number;
  outflowCents: number;
  userId: string;
  reference: string;
}

export interface SessionFigures {
  openingCents: number;
  cashSalesCents: number;
  transferSalesCents: number;
  drawerExpensesCents: number;
  runningAdjustmentsCents: number;
  expectedCents: number;
  totalSalesCents: number;
  validSales: number;
}

export function openSession(state: AppState): CashSession | null {
  return state.cashSessions.find((session) => session.status === 'open') ?? null;
}

export function expectedCashCents(state: AppState, sessionId: string): number {
  const session = state.cashSessions.find((item) => item.id === sessionId);
  if (!session) {
    return 0;
  }
  const cashSales = state.sales
    .filter((sale) => sale.cashSessionId === sessionId && sale.status === 'valid' && sale.paymentMethod === 'cash')
    .reduce((sum, sale) => sum + sale.totalCents, 0);
  const expenses = state.expenses
    .filter(
      (expense) =>
        expense.cashSessionId === sessionId &&
        expense.status === 'valid' &&
        expense.moneyOrigin === 'cash_register' &&
        expense.cashTreatment === 'running',
    )
    .reduce((sum, expense) => sum + expense.amountCents, 0);
  const adjustments = state.cashAdjustments
    .filter((adjustment) => adjustment.sessionId === sessionId && adjustment.appliesTo === 'running')
    .reduce((sum, adjustment) => sum + adjustment.amountCents, 0);
  return session.openingBalanceCents + cashSales - expenses + adjustments;
}

export function historicalAdjustmentCents(state: AppState, sessionId: string): number {
  return state.cashAdjustments
    .filter((adjustment) => adjustment.sessionId === sessionId && adjustment.appliesTo === 'historical')
    .reduce((sum, adjustment) => sum + adjustment.amountCents, 0);
}

export function displayedExpectedCents(state: AppState, session: CashSession): number {
  if (session.status === 'open') {
    return expectedCashCents(state, session.id);
  }
  return session.originalExpectedCents ?? 0;
}

export function adjustedExpectedCents(state: AppState, session: CashSession): number {
  if (session.status === 'open') {
    return expectedCashCents(state, session.id);
  }
  return (session.originalExpectedCents ?? 0) + historicalAdjustmentCents(state, session.id);
}

export function sessionFigures(state: AppState, session: CashSession): SessionFigures {
  const cashSales = state.sales.filter(
    (sale) => sale.cashSessionId === session.id && sale.paymentMethod === 'cash' && sale.status === 'valid',
  );
  const transfers = transferSalesForSession(state, session).filter((sale) => sale.status === 'valid');
  const expenses = state.expenses.filter(
    (expense) =>
      expense.cashSessionId === session.id &&
      expense.status === 'valid' &&
      expense.moneyOrigin === 'cash_register' &&
      expense.cashTreatment === 'running',
  );
  const running = state.cashAdjustments
    .filter((adjustment) => adjustment.sessionId === session.id && adjustment.appliesTo === 'running')
    .reduce((sum, adjustment) => sum + adjustment.amountCents, 0);
  const cashSalesCents = cashSales.reduce((sum, sale) => sum + sale.totalCents, 0);
  const transferSalesCents = transfers.reduce((sum, sale) => sum + sale.totalCents, 0);
  const drawerExpensesCents = expenses.reduce((sum, expense) => sum + expense.amountCents, 0);
  return {
    openingCents: session.openingBalanceCents,
    cashSalesCents,
    transferSalesCents,
    drawerExpensesCents,
    runningAdjustmentsCents: running,
    expectedCents: displayedExpectedCents(state, session),
    totalSalesCents: cashSalesCents + transferSalesCents,
    validSales: cashSales.length + transfers.length,
  };
}

export function transferSalesForSession(state: AppState, session: CashSession): Sale[] {
  return state.sales.filter((sale) => {
    if (sale.paymentMethod !== 'transfer') {
      return false;
    }
    if (sale.occurredAt < session.openedAt) {
      return false;
    }
    if (session.closedAt && sale.occurredAt > session.closedAt) {
      return false;
    }
    return true;
  });
}

export function cashLedger(state: AppState, session: CashSession): LedgerRow[] {
  const rows: LedgerRow[] = [
    {
      id: `${session.id}-opening`,
      occurredAt: session.openedAt,
      typeLabel: 'Apertura',
      concept: 'Saldo inicial',
      inflowCents: session.openingBalanceCents,
      outflowCents: 0,
      userId: session.openedBy,
      reference: 'Apertura de caja',
    },
  ];
  const sales = state.sales
    .filter((sale) => sale.cashSessionId === session.id && sale.paymentMethod === 'cash')
    .slice()
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  for (const sale of sales) {
    rows.push({
      id: `${sale.id}-in`,
      occurredAt: sale.occurredAt,
      typeLabel: 'Venta en efectivo',
      concept: sale.number,
      inflowCents: sale.totalCents,
      outflowCents: 0,
      userId: sale.sellerId,
      reference: sale.number,
    });
    if (sale.status === 'voided' && sale.voidedAt && wasBeforeClose(sale.voidedAt, session)) {
      rows.push({
        id: `${sale.id}-void`,
        occurredAt: sale.voidedAt,
        typeLabel: 'Anulación de venta',
        concept: `Reverso de ${sale.number}`,
        inflowCents: 0,
        outflowCents: sale.totalCents,
        userId: sale.voidedBy ?? sale.sellerId,
        reference: sale.number,
      });
    }
  }
  const expenses = state.expenses
    .filter(
      (expense) =>
        expense.cashSessionId === session.id &&
        expense.moneyOrigin === 'cash_register' &&
        expense.cashTreatment === 'running',
    )
    .slice()
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  for (const expense of expenses) {
    rows.push(expenseRow(expense));
    if (expense.status === 'voided' && expense.voidedAt && wasBeforeClose(expense.voidedAt, session)) {
      rows.push({
        id: `${expense.id}-void`,
        occurredAt: expense.voidedAt,
        typeLabel: 'Anulación de gasto',
        concept: `Reverso: ${expense.description}`,
        inflowCents: expense.amountCents,
        outflowCents: 0,
        userId: expense.voidedBy ?? expense.userId,
        reference: 'Gasto',
      });
    }
  }
  const adjustments = state.cashAdjustments
    .filter((adjustment) => adjustment.sessionId === session.id && adjustment.appliesTo === 'running')
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const adjustment of adjustments) {
    rows.push(adjustmentRow(adjustment));
  }
  return rows.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}

function expenseRow(expense: Expense): LedgerRow {
  return {
    id: expense.id,
    occurredAt: expense.recordedAt,
    typeLabel: 'Gasto desde caja',
    concept: expense.description,
    inflowCents: 0,
    outflowCents: expense.amountCents,
    userId: expense.userId,
    reference: 'Gasto',
  };
}

function adjustmentRow(adjustment: CashAdjustment): LedgerRow {
  return {
    id: adjustment.id,
    occurredAt: adjustment.createdAt,
    typeLabel: 'Ajuste de efectivo',
    concept: adjustment.reason,
    inflowCents: adjustment.amountCents > 0 ? adjustment.amountCents : 0,
    outflowCents: adjustment.amountCents < 0 ? Math.abs(adjustment.amountCents) : 0,
    userId: adjustment.userId,
    reference: 'Ajuste',
  };
}

function wasBeforeClose(moment: string, session: CashSession): boolean {
  if (session.status === 'open') {
    return true;
  }
  return !!session.closedAt && moment <= session.closedAt;
}

export function differenceStatus(differenceCents: number): CashDifferenceStatus {
  if (differenceCents === 0) {
    return 'balanced';
  }
  return differenceCents < 0 ? 'shortage' : 'surplus';
}

export function openCash(state: AppState, input: OpenCashInput, ids: IdFn): Result<Mutation<CashSession>> {
  if (!isActiveAdmin(state, input.userId)) {
    return err('Solo un administrador puede abrir la caja.');
  }
  if (openSession(state)) {
    return err('Ya existe una caja abierta. Ciérrala antes de abrir otra.');
  }
  if (!Number.isInteger(input.openingBalanceCents) || input.openingBalanceCents < 0) {
    return err('El saldo inicial debe ser cero o mayor.');
  }
  const session: CashSession = {
    id: ids('cash'),
    openedAt: input.nowIso,
    openedBy: input.userId,
    openingBalanceCents: input.openingBalanceCents,
    openingNotes: input.notes.trim(),
    status: 'open',
    closedAt: null,
    closedBy: null,
    closeNotes: '',
    originalExpectedCents: null,
    countedCashCents: null,
    originalDifferenceCents: null,
    differenceStatus: null,
    differenceReviewed: false,
  };
  let next: AppState = { ...state, cashSessions: [session, ...state.cashSessions] };
  next = pushAudit(next, ids, {
    type: 'cash.opened',
    at: input.nowIso,
    userId: input.userId,
    message: 'Caja abierta',
    entityId: session.id,
  });
  return ok({
    state: next,
    data: session,
    events: [domainEvent('cash.opened', input.nowIso, { sessionId: session.id })],
  });
}

export function closeCash(state: AppState, input: CloseCashInput, ids: IdFn): Result<Mutation<CashSession>> {
  if (!isActiveAdmin(state, input.userId)) {
    return err('Solo un administrador puede cerrar la caja.');
  }
  const session = openSession(state);
  if (!session) {
    return err('No hay una caja abierta.');
  }
  if (!Number.isInteger(input.countedCashCents) || input.countedCashCents < 0) {
    return err('Indica el efectivo contado. No puede ser negativo.');
  }
  const expected = expectedCashCents(state, session.id);
  const difference = input.countedCashCents - expected;
  const closed: CashSession = {
    ...session,
    status: 'closed',
    closedAt: input.nowIso,
    closedBy: input.userId,
    closeNotes: input.notes.trim(),
    originalExpectedCents: expected,
    countedCashCents: input.countedCashCents,
    originalDifferenceCents: difference,
    differenceStatus: differenceStatus(difference),
    differenceReviewed: difference === 0,
  };
  let next: AppState = {
    ...state,
    cashSessions: state.cashSessions.map((item) => (item.id === session.id ? closed : item)),
  };
  next = pushAudit(next, ids, {
    type: 'cash.closed',
    at: input.nowIso,
    userId: input.userId,
    message: `Caja cerrada (${differenceStatus(difference)})`,
    entityId: session.id,
  });
  return ok({
    state: next,
    data: closed,
    events: [domainEvent('cash.closed', input.nowIso, { sessionId: session.id, difference })],
  });
}

export function addRunningAdjustment(
  state: AppState,
  input: ManualAdjustmentInput,
  ids: IdFn,
): Result<Mutation<CashAdjustment>> {
  if (!isActiveAdmin(state, input.userId)) {
    return err('Solo un administrador puede ajustar el efectivo.');
  }
  const session = openSession(state);
  if (!session) {
    return err('Solo se puede ajustar el efectivo de la caja abierta. En una caja cerrada usa un ajuste histórico desde la operación que lo origina.');
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents === 0) {
    return err('El ajuste debe ser un valor distinto de cero.');
  }
  if (input.reason.trim().length < 8) {
    return err('Describe el motivo del ajuste con al menos 8 caracteres.');
  }
  const adjustment: CashAdjustment = {
    id: ids('cadj'),
    sessionId: session.id,
    createdAt: input.nowIso,
    userId: input.userId,
    reason: input.reason.trim(),
    amountCents: input.amountCents,
    sourceType: 'manual',
    sourceId: null,
    appliesTo: 'running',
    reviewed: true,
  };
  let next: AppState = { ...state, cashAdjustments: [adjustment, ...state.cashAdjustments] };
  next = pushAudit(next, ids, {
    type: 'cash.opened',
    at: input.nowIso,
    userId: input.userId,
    message: 'Ajuste de efectivo autorizado',
    entityId: adjustment.id,
  });
  return ok({ state: next, data: adjustment, events: [] });
}

export function reviewCashDifference(
  state: AppState,
  sessionId: string,
  userId: string,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<CashSession>> {
  if (!isActiveAdmin(state, userId)) {
    return err('Solo un administrador puede revisar una diferencia de caja.');
  }
  const session = state.cashSessions.find((item) => item.id === sessionId);
  if (!session || session.status !== 'closed') {
    return err('Selecciona un cierre de caja.');
  }
  const reviewed: CashSession = { ...session, differenceReviewed: true };
  let next: AppState = {
    ...state,
    cashSessions: state.cashSessions.map((item) => (item.id === sessionId ? reviewed : item)),
  };
  next = pushAudit(next, ids, {
    type: 'cash.closed',
    at: nowIso,
    userId,
    message: 'Diferencia de caja marcada como revisada',
    entityId: sessionId,
  });
  return ok({ state: next, data: reviewed, events: [] });
}

export function reviewHistoricalAdjustment(
  state: AppState,
  adjustmentId: string,
  userId: string,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<CashAdjustment>> {
  if (!isActiveAdmin(state, userId)) {
    return err('Solo un administrador puede revisar un ajuste.');
  }
  const current = state.cashAdjustments.find((item) => item.id === adjustmentId);
  if (!current) {
    return err('No se encontró el ajuste.');
  }
  const reviewed = { ...current, reviewed: true };
  let next: AppState = {
    ...state,
    cashAdjustments: state.cashAdjustments.map((item) => (item.id === adjustmentId ? reviewed : item)),
  };
  next = pushAudit(next, ids, {
    type: 'cash.closed',
    at: nowIso,
    userId,
    message: 'Ajuste histórico marcado como revisado',
    entityId: adjustmentId,
  });
  return ok({ state: next, data: reviewed, events: [] });
}

export function sessionBusinessDate(session: CashSession): string {
  return saleTimestampDate(session.openedAt);
}

export function findSessionByDate(state: AppState, isoDate: string): CashSession | null {
  const matches = state.cashSessions.filter((session) => sessionBusinessDate(session) === isoDate);
  if (matches.length === 0) {
    return null;
  }
  return matches.find((session) => session.status === 'open') ?? matches[0];
}

export function sellerName(state: AppState, userId: string): string {
  const user = userById(state, userId);
  return user ? `${user.firstName} ${user.lastName}` : 'Usuario';
}

export function paymentText(method: Sale['paymentMethod']): string {
  return paymentLabel(method);
}
