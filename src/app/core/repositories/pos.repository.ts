import { Service, computed, inject } from '@angular/core';
import { createExpense, createExpenseCategory, updateExpense, updateExpenseCategory, voidExpense } from '../domain/expenses.ops';
import { adjustStock, restock } from '../domain/inventory.ops';
import {
  addRunningAdjustment,
  adjustedExpectedCents,
  cashLedger,
  closeCash,
  displayedExpectedCents,
  historicalAdjustmentCents,
  openCash,
  openSession,
  reviewCashDifference,
  reviewHistoricalAdjustment,
  sessionFigures,
} from '../domain/cash.ops';
import { applyProductImport, createProduct, previewProductImport, setProductStatus, updateProduct } from '../domain/products.ops';
import { buildDashboard } from '../domain/dashboard';
import { buildReport } from '../domain/results';
import { registerSale, voidSale } from '../domain/sales.ops';
import { quantityOf } from '../domain/state';
import {
  changePassword,
  createUser,
  resetDemoPassword,
  setUserStatus,
  updatePreferences,
  updateUser,
} from '../domain/users.ops';
import { ok, type Mutation, type Result } from '../domain/result';
import type { DateRange, UserPreferences } from '../models/domain';
import { runtimeId } from '../utils/ids';
import { makeTemporaryPassword, AuthService, Clock } from '../services/auth.service';
import { PosStore } from '../services/pos-store.service';

/**
 * Fachada de la demostración. Los componentes dependen de estos métodos, no de los datos semilla.
 * Una implementación Supabase puede reemplazar esta clase manteniendo las mismas operaciones.
 */
@Service()
export class PosRepository {
  private readonly store = inject(PosStore);
  private readonly clock = inject(Clock);
  private readonly auth = inject(AuthService);
  readonly state = this.store.state.asReadonly();
  readonly reseeded = this.store.reseeded.asReadonly();
  readonly dashboard = computed(() => buildDashboard(this.state(), this.clock.now()));
  readonly openCashSession = computed(() => openSession(this.state()));

  report(range: DateRange) {
    return buildReport(this.state(), range);
  }

  quantity(productId: string): number {
    return quantityOf(this.state(), productId);
  }

  figures(sessionId: string) {
    const session = this.state().cashSessions.find((item) => item.id === sessionId);
    return session ? sessionFigures(this.state(), session) : null;
  }

  ledger(sessionId: string) {
    const session = this.state().cashSessions.find((item) => item.id === sessionId);
    return session ? cashLedger(this.state(), session) : [];
  }

  expected(sessionId: string): number {
    const session = this.state().cashSessions.find((item) => item.id === sessionId);
    return session ? displayedExpectedCents(this.state(), session) : 0;
  }

  adjusted(sessionId: string): number {
    const session = this.state().cashSessions.find((item) => item.id === sessionId);
    return session ? adjustedExpectedCents(this.state(), session) : 0;
  }

  historical(sessionId: string): number {
    return historicalAdjustmentCents(this.state(), sessionId);
  }

  resetDemo(): void {
    this.store.reset();
  }

  acknowledgeReseed(): void {
    this.store.reseeded.set(false);
  }

  createProduct(input: Parameters<typeof createProduct>[1]): Result<unknown> {
    return this.apply(createProduct(this.state(), input, runtimeId));
  }

  updateProduct(id: string, input: Parameters<typeof updateProduct>[2]): Result<unknown> {
    return this.apply(updateProduct(this.state(), id, input, runtimeId));
  }

  setProductStatus(id: string, status: 'active' | 'inactive'): Result<unknown> {
    const userId = this.auth.user()?.id ?? '';
    return this.apply(setProductStatus(this.state(), id, status, userId, new Date().toISOString(), runtimeId));
  }

  previewImport(matrix: unknown[][]) {
    return previewProductImport(this.state(), matrix);
  }

  applyImport(rows: Parameters<typeof applyProductImport>[1], updateExisting: boolean): Result<unknown> {
    const userId = this.auth.user()?.id ?? '';
    return this.apply(applyProductImport(this.state(), rows, updateExisting, userId, new Date().toISOString(), runtimeId));
  }

  restock(input: Parameters<typeof restock>[1]): Result<unknown> {
    return this.apply(restock(this.state(), input, runtimeId));
  }

  adjust(input: Parameters<typeof adjustStock>[1]): Result<unknown> {
    return this.apply(adjustStock(this.state(), input, runtimeId));
  }

  registerSale(input: Parameters<typeof registerSale>[1]): Result<unknown> {
    return this.apply(registerSale(this.state(), input, runtimeId));
  }

  voidSale(input: Parameters<typeof voidSale>[1]) {
    const result = voidSale(this.state(), input, runtimeId);
    if (!result.ok) {
      return result;
    }
    this.store.commit(result.value.state, result.value.events);
    return { ok: true as const, value: result.value.data };
  }

  openCash(input: Parameters<typeof openCash>[1]): Result<unknown> {
    return this.apply(openCash(this.state(), input, runtimeId));
  }

  closeCash(input: Parameters<typeof closeCash>[1]): Result<unknown> {
    return this.apply(closeCash(this.state(), input, runtimeId));
  }

  adjustCash(input: Parameters<typeof addRunningAdjustment>[1]): Result<unknown> {
    return this.apply(addRunningAdjustment(this.state(), input, runtimeId));
  }

  reviewDifference(sessionId: string): Result<unknown> {
    const userId = this.auth.user()?.id ?? '';
    return this.apply(reviewCashDifference(this.state(), sessionId, userId, new Date().toISOString(), runtimeId));
  }

  reviewAdjustment(adjustmentId: string): Result<unknown> {
    const userId = this.auth.user()?.id ?? '';
    return this.apply(reviewHistoricalAdjustment(this.state(), adjustmentId, userId, new Date().toISOString(), runtimeId));
  }

  createExpense(input: Parameters<typeof createExpense>[1]): Result<unknown> {
    return this.apply(createExpense(this.state(), input, runtimeId));
  }

  updateExpense(id: string, input: Parameters<typeof updateExpense>[2]): Result<unknown> {
    return this.apply(updateExpense(this.state(), id, input, runtimeId));
  }

  voidExpense(id: string, reason: string, authorizeHistorical: boolean): Result<unknown> {
    const userId = this.auth.user()?.id ?? '';
    return this.apply(voidExpense(this.state(), id, reason, userId, new Date().toISOString(), authorizeHistorical, runtimeId));
  }

  saveExpenseCategory(id: string | null, name: string, active: boolean): Result<unknown> {
    const user = this.auth.user();
    const input = { name, active, userId: user?.id ?? '', nowIso: new Date().toISOString() };
    return this.apply(
      id ? updateExpenseCategory(this.state(), id, input, runtimeId) : createExpenseCategory(this.state(), input, runtimeId),
    );
  }

  createUser(input: Parameters<typeof createUser>[1]) {
    const result = createUser(this.state(), input, makeTemporaryPassword(), runtimeId);
    if (!result.ok) return result;
    this.store.commit(result.value.state, result.value.events);
    return { ok: true as const, value: result.value.data };
  }

  updateUser(id: string, input: Parameters<typeof updateUser>[2]): Result<unknown> {
    return this.apply(updateUser(this.state(), id, input, runtimeId));
  }

  setUserStatus(id: string, status: 'active' | 'inactive'): Result<unknown> {
    const actorId = this.auth.user()?.id ?? '';
    return this.apply(setUserStatus(this.state(), id, status, actorId, new Date().toISOString(), runtimeId));
  }

  resetPassword(userId: string) {
    const actorId = this.auth.user()?.id ?? '';
    const result = resetDemoPassword(this.state(), userId, actorId, makeTemporaryPassword(), new Date().toISOString(), runtimeId);
    if (!result.ok) return result;
    this.store.commit(result.value.state, result.value.events);
    return { ok: true as const, value: result.value.data };
  }

  changePassword(currentPassword: string, nextPassword: string): Result<unknown> {
    const userId = this.auth.user()?.id ?? '';
    return this.apply(
      changePassword(this.state(), { userId, currentPassword, nextPassword, nowIso: new Date().toISOString() }, runtimeId),
    );
  }

  savePreferences(preferences: UserPreferences): Result<unknown> {
    const userId = this.auth.user()?.id ?? '';
    return this.apply(updatePreferences(this.state(), userId, preferences, new Date().toISOString(), runtimeId));
  }

  private apply<T>(result: Result<Mutation<T>>): Result<T> {
    if (!result.ok) {
      return result;
    }
    this.store.commit(result.value.state, result.value.events);
    return ok(result.value.data);
  }
}
