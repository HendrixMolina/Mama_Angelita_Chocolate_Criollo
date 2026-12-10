import { findSessionByDate } from './cash.ops';
import { isValidPaymentOrigin, paymentOriginHint } from './payment';
import { domainEvent, isActiveAdmin, pushAudit } from './state';
import { err, ok, type Mutation, type Result } from './result';
import type {
  AppState,
  CashAdjustment,
  Expense,
  ExpenseCategory,
  IdFn,
  MoneyOrigin,
  PaymentMethod,
} from '../models/domain';

export interface ExpenseInput {
  expenseDate: string;
  categoryId: string;
  description: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  moneyOrigin: MoneyOrigin;
  notes: string;
  userId: string;
  nowIso: string;
  today: string;
  authorizeHistorical: boolean;
}

export interface ExpenseCategoryInput {
  name: string;
  active: boolean;
  userId: string;
  nowIso: string;
}

function validateExpense(state: AppState, input: ExpenseInput, allowInactiveCategory = false): string | null {
  if (!isActiveAdmin(state, input.userId)) {
    return 'Solo un administrador puede registrar gastos.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expenseDate)) {
    return 'Indica la fecha real del gasto.';
  }
  if (input.expenseDate > input.today) {
    return 'La fecha del gasto no puede ser futura.';
  }
  const category = state.expenseCategories.find((item) => item.id === input.categoryId);
  if (!category || (!category.active && !allowInactiveCategory)) {
    return 'Selecciona una categoría de gasto.';
  }
  if (input.description.trim().length < 3) {
    return 'Describe el gasto con al menos 3 caracteres.';
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    return 'El valor del gasto debe ser mayor a cero.';
  }
  if (!isValidPaymentOrigin(input.paymentMethod, input.moneyOrigin)) {
    return paymentOriginHint(input.paymentMethod, input.moneyOrigin) ?? 'La combinación de pago y origen del dinero no es válida.';
  }
  return null;
}

function stripHistoricalAdjustments(state: AppState, expenseId: string): AppState {
  return {
    ...state,
    cashAdjustments: state.cashAdjustments.filter(
      (adjustment) => !(adjustment.sourceId === expenseId && (adjustment.sourceType === 'retroactive_expense' || adjustment.sourceType === 'expense_reversal')),
    ),
  };
}

function pushAdjustment(state: AppState, adjustment: CashAdjustment): AppState {
  return { ...state, cashAdjustments: [adjustment, ...state.cashAdjustments] };
}

interface CashLink {
  cashSessionId: string | null;
  cashTreatment: Expense['cashTreatment'];
  adjustments: CashAdjustment[];
}

function planCashLink(
  state: AppState,
  input: ExpenseInput,
  expenseId: string,
  ids: IdFn,
  previous: Expense | null,
): Result<CashLink> {
  const adjustments: CashAdjustment[] = [];
  if (previous && previous.cashTreatment === 'running' && previous.cashSessionId) {
    const previousSession = state.cashSessions.find((session) => session.id === previous.cashSessionId);
    if (previousSession?.status === 'closed') {
      if (!input.authorizeHistorical) {
        return err(
          'Este gasto ya formó parte de una caja cerrada. Para cambiarlo se registrará un ajuste histórico y el cierre original se conservará.',
          'historical_cash',
        );
      }
      adjustments.push({
        id: ids('cadj'),
        sessionId: previousSession.id,
        createdAt: input.nowIso,
        userId: input.userId,
        reason: `Reverso por edición o anulación del gasto "${previous.description}".`,
        amountCents: previous.amountCents,
        sourceType: 'expense_reversal',
        sourceId: expenseId,
        appliesTo: 'historical',
        reviewed: false,
      });
    }
  }
  if (input.moneyOrigin !== 'cash_register') {
    return ok({ cashSessionId: null, cashTreatment: 'none', adjustments });
  }
  const session = findSessionByDate(state, input.expenseDate);
  if (!session) {
    return err('No hay una caja del negocio en esa fecha. El efectivo de caja solo puede salir de la caja de ese día.');
  }
  if (session.status === 'open') {
    return ok({ cashSessionId: session.id, cashTreatment: 'running', adjustments });
  }
  if (!input.authorizeHistorical) {
    return err(
      'La caja de esa fecha ya está cerrada. El gasto puede registrarse, pero el efectivo se conciliará con un ajuste histórico sin modificar el cierre original.',
      'historical_cash',
    );
  }
  adjustments.push({
    id: ids('cadj'),
    sessionId: session.id,
    createdAt: input.nowIso,
    userId: input.userId,
    reason: `Gasto retroactivo "${input.description.trim()}" con salida de caja.`,
    amountCents: -input.amountCents,
    sourceType: 'retroactive_expense',
    sourceId: expenseId,
    appliesTo: 'historical',
    reviewed: false,
  });
  return ok({ cashSessionId: session.id, cashTreatment: 'historical', adjustments });
}

export function createExpense(
  state: AppState,
  input: ExpenseInput,
  ids: IdFn,
): Result<Mutation<Expense>> {
  const problem = validateExpense(state, input);
  if (problem) {
    return err(problem);
  }
  const expenseId = ids('exp');
  const link = planCashLink(state, input, expenseId, ids, null);
  if (!link.ok) {
    return link;
  }
  const expense: Expense = {
    id: expenseId,
    expenseDate: input.expenseDate,
    recordedAt: input.nowIso,
    categoryId: input.categoryId,
    description: input.description.trim(),
    amountCents: input.amountCents,
    paymentMethod: input.paymentMethod,
    moneyOrigin: input.moneyOrigin,
    notes: input.notes.trim(),
    userId: input.userId,
    status: 'valid',
    voidReason: null,
    voidedAt: null,
    voidedBy: null,
    cashSessionId: link.value.cashSessionId,
    cashTreatment: link.value.cashTreatment,
  };
  let next: AppState = { ...state, expenses: [expense, ...state.expenses] };
  for (const adjustment of link.value.adjustments) {
    next = pushAdjustment(next, adjustment);
  }
  next = pushAudit(next, ids, {
    type: 'expense.created',
    at: input.nowIso,
    userId: input.userId,
    message: `Gasto registrado: ${expense.description}`,
    entityId: expense.id,
  });
  return ok({
    state: next,
    data: expense,
    events: [domainEvent('expense.created', input.nowIso, { expenseId: expense.id })],
  });
}

export function updateExpense(
  state: AppState,
  expenseId: string,
  input: ExpenseInput,
  ids: IdFn,
): Result<Mutation<Expense>> {
  const current = state.expenses.find((expense) => expense.id === expenseId);
  if (!current) {
    return err('No se encontró el gasto.');
  }
  if (current.status === 'voided') {
    return err('No se puede editar un gasto anulado.');
  }
  const problem = validateExpense(state, input, true);
  if (problem) {
    return err(problem);
  }
  const cashUnchanged =
    current.amountCents === input.amountCents &&
    current.moneyOrigin === input.moneyOrigin &&
    current.paymentMethod === input.paymentMethod &&
    current.expenseDate === input.expenseDate;
  if (cashUnchanged) {
    const expense: Expense = {
      ...current,
      categoryId: input.categoryId,
      description: input.description.trim(),
      notes: input.notes.trim(),
    };
    let next: AppState = {
      ...state,
      expenses: state.expenses.map((item) => (item.id === expenseId ? expense : item)),
    };
    next = pushAudit(next, ids, {
      type: 'expense.updated',
      at: input.nowIso,
      userId: input.userId,
      message: `Gasto actualizado: ${expense.description}`,
      entityId: expense.id,
    });
    return ok({
      state: next,
      data: expense,
      events: [domainEvent('expense.updated', input.nowIso, { expenseId, action: 'updated' })],
    });
  }
  let next = stripHistoricalAdjustments(state, expenseId);
  const link = planCashLink(next, input, expenseId, ids, current);
  if (!link.ok) {
    return link;
  }
  const expense: Expense = {
    ...current,
    expenseDate: input.expenseDate,
    categoryId: input.categoryId,
    description: input.description.trim(),
    amountCents: input.amountCents,
    paymentMethod: input.paymentMethod,
    moneyOrigin: input.moneyOrigin,
    notes: input.notes.trim(),
    cashSessionId: link.value.cashSessionId,
    cashTreatment: link.value.cashTreatment,
  };
  next = {
    ...next,
    expenses: next.expenses.map((item) => (item.id === expenseId ? expense : item)),
  };
  for (const adjustment of link.value.adjustments) {
    next = pushAdjustment(next, adjustment);
  }
  next = pushAudit(next, ids, {
    type: 'expense.updated',
    at: input.nowIso,
    userId: input.userId,
    message: `Gasto actualizado: ${expense.description}`,
    entityId: expense.id,
  });
  return ok({
    state: next,
    data: expense,
    events: [domainEvent('expense.updated', input.nowIso, { expenseId, action: 'updated' })],
  });
}

export function voidExpense(
  state: AppState,
  expenseId: string,
  reason: string,
  userId: string,
  nowIso: string,
  authorizeHistorical: boolean,
  ids: IdFn,
): Result<Mutation<Expense>> {
  const current = state.expenses.find((expense) => expense.id === expenseId);
  if (!current) {
    return err('No se encontró el gasto.');
  }
  if (current.status === 'voided') {
    return err('Este gasto ya fue anulado.');
  }
  if (reason.trim().length < 5) {
    return err('Indica un motivo de anulación de al menos 5 caracteres.');
  }
  if (!isActiveAdmin(state, userId)) {
    return err('Solo un administrador puede anular gastos.');
  }
  let next = state;
  let cashTreatment = current.cashTreatment;
  let cashSessionId = current.cashSessionId;
  if (current.moneyOrigin === 'cash_register' && current.cashSessionId) {
    const session = state.cashSessions.find((item) => item.id === current.cashSessionId);
    if (current.cashTreatment === 'historical') {
      next = stripHistoricalAdjustments(next, current.id);
      cashTreatment = 'none';
      cashSessionId = null;
    } else if (current.cashTreatment === 'running' && session?.status === 'closed') {
      if (!authorizeHistorical) {
        return err(
          'Este gasto ya formó parte de una caja cerrada. Al anularlo se registrará un ajuste histórico y el cierre original se conservará.',
          'historical_cash',
        );
      }
      next = pushAdjustment(next, {
        id: ids('cadj'),
        sessionId: session.id,
        createdAt: nowIso,
        userId,
        reason: `Anulación del gasto "${current.description}" incluido en un cierre.`,
        amountCents: current.amountCents,
        sourceType: 'expense_reversal',
        sourceId: current.id,
        appliesTo: 'historical',
        reviewed: false,
      });
    }
  }
  const voided: Expense = {
    ...current,
    status: 'voided',
    voidReason: reason.trim(),
    voidedAt: nowIso,
    voidedBy: userId,
    cashTreatment,
    cashSessionId,
  };
  next = {
    ...next,
    expenses: next.expenses.map((expense) => (expense.id === expenseId ? voided : expense)),
  };
  next = pushAudit(next, ids, {
    type: 'expense.updated',
    at: nowIso,
    userId,
    message: `Gasto anulado: ${current.description}`,
    entityId: expenseId,
  });
  return ok({
    state: next,
    data: voided,
    events: [domainEvent('expense.updated', nowIso, { expenseId, action: 'voided' })],
  });
}

export function createExpenseCategory(
  state: AppState,
  input: ExpenseCategoryInput,
  ids: IdFn,
): Result<Mutation<ExpenseCategory>> {
  if (!isActiveAdmin(state, input.userId)) {
    return err('Solo un administrador puede crear categorías.');
  }
  const name = input.name.trim();
  if (name.length < 3) {
    return err('El nombre de la categoría es demasiado corto.');
  }
  if (state.expenseCategories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
    return err('Ya existe una categoría con ese nombre.');
  }
  const category: ExpenseCategory = { id: ids('exc'), name, active: input.active };
  let next: AppState = { ...state, expenseCategories: [...state.expenseCategories, category] };
  next = pushAudit(next, ids, {
    type: 'expense.updated',
    at: input.nowIso,
    userId: input.userId,
    message: `Categoría de gasto creada: ${name}`,
    entityId: category.id,
  });
  return ok({
    state: next,
    data: category,
    events: [domainEvent('expense.updated', input.nowIso, { categoryId: category.id, action: 'category' })],
  });
}

export function updateExpenseCategory(
  state: AppState,
  categoryId: string,
  input: ExpenseCategoryInput,
  ids: IdFn,
): Result<Mutation<ExpenseCategory>> {
  if (!isActiveAdmin(state, input.userId)) {
    return err('Solo un administrador puede editar categorías.');
  }
  const current = state.expenseCategories.find((category) => category.id === categoryId);
  if (!current) {
    return err('No se encontró la categoría.');
  }
  const name = input.name.trim();
  if (name.length < 3) {
    return err('El nombre de la categoría es demasiado corto.');
  }
  if (
    state.expenseCategories.some(
      (category) => category.id !== categoryId && category.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    return err('Ya existe una categoría con ese nombre.');
  }
  const category: ExpenseCategory = { ...current, name, active: input.active };
  let next: AppState = {
    ...state,
    expenseCategories: state.expenseCategories.map((item) => (item.id === categoryId ? category : item)),
  };
  next = pushAudit(next, ids, {
    type: 'expense.updated',
    at: input.nowIso,
    userId: input.userId,
    message: `Categoría de gasto actualizada: ${name}`,
    entityId: category.id,
  });
  return ok({
    state: next,
    data: category,
    events: [domainEvent('expense.updated', input.nowIso, { categoryId, action: 'category' })],
  });
}
