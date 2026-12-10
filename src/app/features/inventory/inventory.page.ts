import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MOVEMENT_LABELS, fullName, stockLabel, stockTone } from '../../core/domain/labels';
import type { AdjustmentKind } from '../../core/models/domain';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { Toasts } from '../../core/services/feedback.service';
import { MoneyPipe } from '../../shared/pipes/format.pipes';
import { EcDatePipe } from '../../shared/pipes/format.pipes';
import { fieldError } from '../../shared/ui/form-error';
import { Modal } from '../../shared/ui/feedback.components';
import { EmptyState, pageSlice, Pagination, SearchBox } from '../../shared/ui/widgets.components';

@Component({
  selector: 'app-inventory',
  imports: [ReactiveFormsModule, MoneyPipe, EcDatePipe, Modal, EmptyState, Pagination, SearchBox],
  templateUrl: './inventory.page.html',
})
export class InventoryPage {
  protected readonly pos = inject(PosRepository);
  protected readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(Toasts);
  readonly tab = signal<'stock' | 'moves'>('stock');
  readonly search = signal('');
  readonly page = signal(1);
  readonly movePage = signal(1);
  readonly restockOpen = signal(false);
  readonly adjustOpen = signal(false);
  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly labels = MOVEMENT_LABELS;
  readonly stockLabel = stockLabel;
  readonly stockTone = stockTone;
  readonly rows = computed(() => {
    const term = this.search().trim().toLowerCase();
    const state = this.pos.state();
    return state.products
      .filter((product) => !term || product.name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term))
      .map((product) => {
        const quantity = this.pos.quantity(product.id);
        const last = state.movements.find((movement) => movement.productId === product.id);
        return {
          ...product,
          quantity,
          categoryName: state.productCategories.find((category) => category.id === product.categoryId)?.name ?? '',
          last,
          value: quantity * product.costCents,
        };
      });
  });
  readonly visible = computed(() => pageSlice(this.rows(), this.page(), 8));
  readonly moves = computed(() => pageSlice(this.pos.state().movements, this.movePage(), 8));
  readonly totals = computed(() => {
    const rows = this.rows().filter((row) => row.status === 'active');
    return {
      units: rows.reduce((sum, row) => sum + row.quantity, 0),
      active: rows.length,
      low: rows.filter((row) => this.stockTone(row.quantity, row.minStock) === 'low').length,
      out: rows.filter((row) => row.quantity <= 0).length,
      value: rows.reduce((sum, row) => sum + row.value, 0),
    };
  });
  readonly restockForm = this.fb.nonNullable.group({
    productId: ['', Validators.required],
    quantity: [1, [Validators.required, Validators.min(1)]],
    date: [new Date().toISOString().slice(0, 10), Validators.required],
    reason: ['Reposición de mercadería', Validators.required],
    notes: [''],
  });
  readonly adjustForm = this.fb.nonNullable.group({
    productId: ['', Validators.required],
    direction: ['out' as 'in' | 'out', Validators.required],
    quantity: [1, [Validators.required, Validators.min(1)]],
    kind: ['correction' as AdjustmentKind, Validators.required],
    justification: ['', [Validators.required, Validators.minLength(10)]],
  });

  userName(id: string): string {
    const user = this.pos.state().users.find((item) => item.id === id);
    return user ? fullName(user) : 'Usuario';
  }

  productName(id: string): string {
    return this.pos.state().products.find((item) => item.id === id)?.name ?? 'Producto';
  }

  openRestock(productId = ''): void {
    this.submitted.set(false);
    this.restockForm.reset({ productId, quantity: 1, date: new Date().toISOString().slice(0, 10), reason: 'Reposición de mercadería', notes: '' });
    this.restockOpen.set(true);
  }

  openAdjust(productId = ''): void {
    this.submitted.set(false);
    this.adjustForm.reset({ productId, direction: 'out', quantity: 1, kind: 'correction', justification: '' });
    this.adjustOpen.set(true);
  }

  saveRestock(): void {
    this.submitted.set(true);
    if (this.restockForm.invalid || this.saving()) return;
    const raw = this.restockForm.getRawValue();
    this.saving.set(true);
    const result = this.pos.restock({
      productId: raw.productId,
      quantity: Number(raw.quantity),
      occurredAt: new Date(`${raw.date}T12:00:00-05:00`).toISOString(),
      reason: raw.reason,
      notes: raw.notes,
      userId: this.auth.user()?.id ?? '',
    });
    this.saving.set(false);
    if (!result.ok) {
      this.toasts.error('No se registró la reposición', result.error);
      return;
    }
    this.restockOpen.set(false);
    this.toasts.success('Reposición registrada');
  }

  saveAdjust(): void {
    this.submitted.set(true);
    if (this.adjustForm.invalid || this.saving()) return;
    const raw = this.adjustForm.getRawValue();
    this.saving.set(true);
    const result = this.pos.adjust({
      productId: raw.productId,
      direction: raw.direction,
      quantity: Number(raw.quantity),
      kind: raw.kind,
      justification: raw.justification,
      userId: this.auth.user()?.id ?? '',
      occurredAt: new Date().toISOString(),
    });
    this.saving.set(false);
    if (!result.ok) {
      this.toasts.error('No se registró el ajuste', result.error);
      return;
    }
    this.adjustOpen.set(false);
    this.toasts.success('Ajuste registrado');
  }

  error(control: 'productId' | 'quantity' | 'reason' | 'justification', form: 'restock' | 'adjust'): string | null {
    const group: FormGroup = form === 'restock' ? this.restockForm : this.adjustForm;
    const target = group.get(control);
    return fieldError(target, this.submitted(), {
      required: 'Este campo es obligatorio.',
      min: 'La cantidad debe ser mayor a cero.',
      minlength: 'Escribe una justificación de al menos 10 caracteres.',
    });
  }
}
