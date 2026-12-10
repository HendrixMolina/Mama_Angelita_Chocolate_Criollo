import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { differenceStatus } from '../../core/domain/cash.ops';
import { DIFFERENCE_LABELS, fullName } from '../../core/domain/labels';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { ExcelService, header, moneyCell } from '../../core/services/excel.service';
import { Toasts } from '../../core/services/feedback.service';
import { parseMoneyToCents } from '../../core/utils/money';
import { guayaquilDate } from '../../core/utils/dates';
import { EcDatePipe, MoneyPipe } from '../../shared/pipes/format.pipes';
import { EmptyState } from '../../shared/ui/widgets.components';

@Component({
  selector: 'app-cash',
  imports: [ReactiveFormsModule, MoneyPipe, EcDatePipe, EmptyState],
  templateUrl: './cash.page.html',
})
export class CashPage {
  private readonly pos = inject(PosRepository);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(Toasts);
  private readonly excel = inject(ExcelService);
  readonly tab = signal<'current' | 'history'>('current');
  readonly selected = signal<string | null>(null);
  readonly statusFilter = signal('all');
  readonly labels = DIFFERENCE_LABELS;
  readonly session = this.pos.openCashSession;
  readonly figures = computed(() => {
    const current = this.session();
    return current ? this.pos.figures(current.id) : null;
  });
  readonly ledger = computed(() => (this.session() ? this.pos.ledger(this.session()!.id) : []));
  readonly history = computed(() => {
    const status = this.statusFilter();
    return this.pos.state().cashSessions.filter((item) => status === 'all' || item.differenceStatus === status || (status === 'open' && item.status === 'open'));
  });
  readonly detail = computed(() => this.pos.state().cashSessions.find((item) => item.id === this.selected()) ?? null);
  readonly detailLedger = computed(() => (this.detail() ? this.pos.ledger(this.detail()!.id) : []));
  readonly detailAdjustments = computed(() => this.pos.state().cashAdjustments.filter((item) => item.sessionId === this.detail()?.id && item.appliesTo === 'historical'));
  readonly openForm = this.fb.nonNullable.group({ amount: ['40.00', Validators.required], notes: [''] });
  readonly closeForm = this.fb.nonNullable.group({ amount: ['', Validators.required], notes: [''] });
  readonly adjustForm = this.fb.nonNullable.group({ amount: ['', Validators.required], reason: ['', Validators.required] });

  name(id: string): string {
    const user = this.pos.state().users.find((item) => item.id === id);
    return user ? fullName(user) : 'Usuario';
  }

  openRegister(): void {
    const cents = parseMoneyToCents(this.openForm.controls.amount.value);
    if (cents === null) {
      this.toasts.error('Saldo inicial no válido');
      return;
    }
    const result = this.pos.openCash({ openingBalanceCents: cents, notes: this.openForm.controls.notes.value, userId: this.auth.user()?.id ?? '', nowIso: new Date().toISOString() });
    if (!result.ok) this.toasts.error('No se abrió la caja', result.error);
    else this.toasts.success('Caja abierta');
  }

  closePreview(): { difference: number; status: keyof typeof DIFFERENCE_LABELS } | null {
    const expected = this.figures()?.expectedCents;
    if (expected === undefined) return null;
    const counted = parseMoneyToCents(this.closeForm.controls.amount.value);
    if (counted === null) return null;
    const difference = counted - expected;
    return { difference, status: differenceStatus(difference) };
  }

  closeRegister(): void {
    const cents = parseMoneyToCents(this.closeForm.controls.amount.value);
    if (cents === null) {
      this.toasts.error('Indica el efectivo contado');
      return;
    }
    const result = this.pos.closeCash({ countedCashCents: cents, notes: this.closeForm.controls.notes.value, userId: this.auth.user()?.id ?? '', nowIso: new Date().toISOString() });
    if (!result.ok) this.toasts.error('No se cerró la caja', result.error);
    else {
      this.toasts.success('Caja cerrada', 'El cierre original quedó guardado.');
      this.closeForm.reset({ amount: '', notes: '' });
    }
  }

  adjust(): void {
    const rawAmount = this.adjustForm.controls.amount.value.trim();
    const cents = parseMoneyToCents(rawAmount.replace('-', ''));
    if (cents === null || cents === 0) {
      this.toasts.error('El ajuste debe ser distinto de cero');
      return;
    }
    const signed = rawAmount.startsWith('-') ? -Math.abs(cents) : cents;
    const result = this.pos.adjustCash({ amountCents: signed, reason: this.adjustForm.controls.reason.value, userId: this.auth.user()?.id ?? '', nowIso: new Date().toISOString() });
    if (!result.ok) this.toasts.error('No se registró el ajuste', result.error);
    else {
      this.toasts.success('Ajuste de efectivo registrado');
      this.adjustForm.reset({ amount: '', reason: '' });
    }
  }

  review(id: string): void {
    const result = this.pos.reviewDifference(id);
    if (!result.ok) this.toasts.error('No se marcó la revisión', result.error);
    else this.toasts.success('Diferencia marcada como revisada');
  }

  reviewAdjustment(id: string): void {
    const result = this.pos.reviewAdjustment(id);
    if (!result.ok) this.toasts.error('No se revisó el ajuste', result.error);
  }

  async exportHistory(): Promise<void> {
    await this.excel.exportRows('cajas-hendrix.xlsx', 'Cajas', [
      header(['Fecha', 'Apertura', 'Cierre', 'Inicial', 'Esperado', 'Contado', 'Diferencia', 'Estado', 'Responsable']),
      ...this.history().map((item) => [
        guayaquilDate(new Date(item.openedAt)),
        item.openedAt,
        item.closedAt ?? '',
        moneyCell(item.openingBalanceCents),
        item.originalExpectedCents === null ? '' : moneyCell(item.originalExpectedCents),
        item.countedCashCents === null ? '' : moneyCell(item.countedCashCents),
        item.originalDifferenceCents === null ? '' : moneyCell(item.originalDifferenceCents),
        item.status === 'open' ? 'Abierta' : item.differenceStatus ? this.labels[item.differenceStatus] : '',
        this.name(item.openedBy),
      ]),
    ]);
  }

  adjusted(id: string): number {
    return this.pos.adjusted(id);
  }

  expected(id: string): number {
    return this.pos.expected(id);
  }

  read(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }
}
