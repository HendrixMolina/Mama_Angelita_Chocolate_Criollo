import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MONEY_ORIGIN_LABELS, PAYMENT_METHODS } from '../../core/config/app-config';
import { fullName } from '../../core/domain/labels';
import { paymentLabel } from '../../core/domain/payment';
import type { Expense, MoneyOrigin, PaymentMethod } from '../../core/models/domain';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { ExcelService, header, moneyCell } from '../../core/services/excel.service';
import { ConfirmDialog, Toasts } from '../../core/services/feedback.service';
import { guayaquilDate, inRange, rangeForPreset, type PeriodPreset } from '../../core/utils/dates';
import { centsToInput, parseMoneyToCents } from '../../core/utils/money';
import { EcDatePipe, MoneyPipe } from '../../shared/pipes/format.pipes';
import { Modal } from '../../shared/ui/feedback.components';
import { EmptyState, pageSlice, Pagination, PeriodSelect, SearchBox } from '../../shared/ui/widgets.components';

@Component({
  selector: 'app-expenses',
  imports: [ReactiveFormsModule, MoneyPipe, EcDatePipe, Modal, EmptyState, Pagination, PeriodSelect, SearchBox],
  templateUrl: './expenses.page.html',
})
export class ExpensesPage {
  private readonly pos = inject(PosRepository);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(ConfirmDialog);
  private readonly excel = inject(ExcelService);
  readonly methods = PAYMENT_METHODS;
  readonly origins = MONEY_ORIGIN_LABELS;
  readonly preset = signal<PeriodPreset>('this_month');
  readonly start = signal('');
  readonly end = signal('');
  readonly search = signal('');
  readonly category = signal('all');
  readonly origin = signal('all');
  readonly page = signal(1);
  readonly formOpen = signal(false);
  readonly categoriesOpen = signal(false);
  readonly editing = signal<string | null>(null);
  readonly categoryName = signal('');
  readonly rows = computed(() => {
    const range = rangeForPreset(this.preset(), new Date(), { start: this.start() || '1970-01-01', end: this.end() || '2999-12-31' });
    const term = this.search().trim().toLowerCase();
    return this.pos.state().expenses.filter((expense) => {
      if (!inRange(expense.expenseDate, range)) return false;
      if (this.category() !== 'all' && expense.categoryId !== this.category()) return false;
      if (this.origin() !== 'all' && expense.moneyOrigin !== this.origin()) return false;
      return !term || expense.description.toLowerCase().includes(term);
    });
  });
  readonly visible = computed(() => pageSlice(this.rows(), this.page(), 8));
  readonly categories = computed(() => this.pos.state().expenseCategories);
  readonly kpis = computed(() => {
    const today = guayaquilDate(new Date());
    const month = rangeForPreset('this_month', new Date());
    const valid = this.pos.state().expenses.filter((expense) => expense.status === 'valid');
    const byCategory = new Map<string, number>();
    for (const expense of valid.filter((item) => inRange(item.expenseDate, month))) {
      byCategory.set(expense.categoryId, (byCategory.get(expense.categoryId) ?? 0) + expense.amountCents);
    }
    const top = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      today: valid.filter((item) => item.expenseDate === today).reduce((sum, item) => sum + item.amountCents, 0),
      month: valid.filter((item) => inRange(item.expenseDate, month)).reduce((sum, item) => sum + item.amountCents, 0),
      count: valid.length,
      top: top ? (this.categories().find((item) => item.id === top[0])?.name ?? '—') : '—',
    };
  });
  readonly form = this.fb.nonNullable.group({
    expenseDate: [guayaquilDate(new Date()), Validators.required],
    categoryId: ['', Validators.required],
    description: ['', Validators.required],
    amount: ['', Validators.required],
    paymentMethod: ['cash' as PaymentMethod, Validators.required],
    moneyOrigin: ['cash_register' as MoneyOrigin, Validators.required],
    notes: [''],
  });

  categoryNameOf(id: string): string {
    return this.categories().find((item) => item.id === id)?.name ?? 'Categoría';
  }

  userName(id: string): string {
    const user = this.pos.state().users.find((item) => item.id === id);
    return user ? fullName(user) : 'Usuario';
  }

  pay(method: PaymentMethod): string {
    return paymentLabel(method);
  }

  openCreate(): void {
    this.editing.set(null);
    this.form.reset({ expenseDate: guayaquilDate(new Date()), categoryId: this.categories()[0]?.id ?? '', description: '', amount: '', paymentMethod: 'cash', moneyOrigin: 'cash_register', notes: '' });
    this.formOpen.set(true);
  }

  openEdit(expense: Expense): void {
    this.editing.set(expense.id);
    this.form.reset({
      expenseDate: expense.expenseDate,
      categoryId: expense.categoryId,
      description: expense.description,
      amount: centsToInput(expense.amountCents),
      paymentMethod: expense.paymentMethod,
      moneyOrigin: expense.moneyOrigin,
      notes: expense.notes,
    });
    this.formOpen.set(true);
  }

  save(authorizeHistorical = false): void {
    if (this.form.invalid) return;
    const raw = this.form.getRawValue();
    const amount = parseMoneyToCents(raw.amount);
    if (amount === null) {
      this.toasts.error('El valor no es válido');
      return;
    }
    const input = {
      ...raw,
      amountCents: amount,
      userId: this.auth.user()?.id ?? '',
      nowIso: new Date().toISOString(),
      today: guayaquilDate(new Date()),
      authorizeHistorical,
    };
    const result = this.editing() ? this.pos.updateExpense(this.editing()!, input) : this.pos.createExpense(input);
    if (!result.ok && result.code === 'historical_cash') {
      void this.confirm.ask({
        title: 'Caja cerrada',
        message: `${result.error} ¿Autorizas el ajuste histórico?`,
        confirmLabel: 'Autorizar ajuste',
        tone: 'danger',
      }).then((answer) => {
        if (answer.confirmed) this.save(true);
      });
      return;
    }
    if (!result.ok) {
      this.toasts.error('No se guardó el gasto', result.error);
      return;
    }
    this.formOpen.set(false);
    this.toasts.success('Gasto guardado');
  }

  async voidExpense(expense: Expense): Promise<void> {
    const answer = await this.confirm.ask({
      title: 'Anular gasto',
      message: 'El gasto dejará de contar en los resultados. Si ya afectó una caja cerrada, se pedirá un ajuste histórico.',
      reasonLabel: 'Motivo',
      reasonRequired: true,
      tone: 'danger',
      confirmLabel: 'Anular',
    });
    if (!answer.confirmed) return;
    const result = this.pos.voidExpense(expense.id, answer.reason, false);
    if (!result.ok && result.code === 'historical_cash') {
      const again = await this.confirm.ask({ title: 'Caja cerrada', message: result.error, confirmLabel: 'Autorizar ajuste', tone: 'danger' });
      if (!again.confirmed) return;
      const retry = this.pos.voidExpense(expense.id, answer.reason, true);
      if (!retry.ok) this.toasts.error('No se anuló el gasto', retry.error);
      else this.toasts.warning('Gasto anulado', 'Se registró un ajuste histórico.');
      return;
    }
    if (!result.ok) this.toasts.error('No se anuló el gasto', result.error);
    else this.toasts.success('Gasto anulado');
  }

  saveCategory(id: string | null, active = true): void {
    const result = this.pos.saveExpenseCategory(id, id ? this.categoryName() : this.categoryName(), active);
    if (!result.ok) this.toasts.error('No se guardó la categoría', result.error);
    else {
      this.categoryName.set('');
      this.toasts.success('Categoría guardada');
    }
  }

  rename(id: string, name: string, active: boolean): void {
    this.categoryName.set(name);
    const result = this.pos.saveExpenseCategory(id, name, !active);
    if (!result.ok) this.toasts.error('No se actualizó la categoría', result.error);
  }

  async exportFile(): Promise<void> {
    await this.excel.exportRows('gastos-hendrix.xlsx', 'Gastos', [
      header(['Fecha del gasto', 'Registro', 'Categoría', 'Descripción', 'Valor', 'Pago', 'Origen', 'Responsable', 'Estado']),
      ...this.rows().map((row) => [row.expenseDate, row.recordedAt, this.categoryNameOf(row.categoryId), row.description, moneyCell(row.amountCents), this.pay(row.paymentMethod), this.origins[row.moneyOrigin], this.userName(row.userId), row.status === 'valid' ? 'Válido' : 'Anulado']),
    ]);
  }

  read(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }
}
