import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { marginPercent } from '../../core/utils/money';
import { stockLabel, stockTone } from '../../core/domain/labels';
import type { ImportPreview } from '../../core/domain/products.ops';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { ExcelService, header, moneyCell } from '../../core/services/excel.service';
import { ConfirmDialog, Toasts } from '../../core/services/feedback.service';
import { parseMoneyToCents, centsToInput } from '../../core/utils/money';
import { MoneyPipe, PercentPipe } from '../../shared/pipes/format.pipes';
import { fieldError } from '../../shared/ui/form-error';
import { Icon } from '../../shared/ui/icon.component';
import { Modal } from '../../shared/ui/feedback.components';
import { EmptyState, pageSlice, Pagination, SearchBox } from '../../shared/ui/widgets.components';

@Component({
  selector: 'app-products',
  imports: [ReactiveFormsModule, MoneyPipe, PercentPipe, Icon, Modal, EmptyState, Pagination, SearchBox],
  templateUrl: './products.page.html',
})
export class ProductsPage {
  private readonly pos = inject(PosRepository);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly excel = inject(ExcelService);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(ConfirmDialog);
  readonly search = signal('');
  readonly category = signal('all');
  readonly status = signal('all');
  readonly sortKey = signal('name');
  readonly sortDir = signal<'asc' | 'desc'>('asc');
  readonly page = signal(1);
  readonly formOpen = signal(false);
  readonly importOpen = signal(false);
  readonly mode = signal<'create' | 'edit'>('create');
  readonly editingId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitted = signal(false);
  readonly preview = signal<ImportPreview | null>(null);
  readonly updateExisting = signal(false);
  readonly importing = signal(false);
  readonly stockLabel = stockLabel;
  readonly stockTone = stockTone;
  readonly categories = computed(() => this.pos.state().productCategories);
  readonly form = this.fb.nonNullable.group({
    sku: [''],
    name: ['', Validators.required],
    description: [''],
    categoryId: ['', Validators.required],
    cost: ['', Validators.required],
    price: ['', Validators.required],
    minStock: [0, [Validators.required, Validators.min(0)]],
    status: ['active' as 'active' | 'inactive'],
  });
  readonly rows = computed(() => {
    const state = this.pos.state();
    const term = this.search().trim().toLowerCase();
    const mapped = state.products
      .filter((product) => this.category() === 'all' || product.categoryId === this.category())
      .filter((product) => this.status() === 'all' || product.status === this.status())
      .filter((product) => !term || product.name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term))
      .map((product) => {
        const quantity = this.pos.quantity(product.id);
        return {
          ...product,
          quantity,
          categoryName: state.productCategories.find((category) => category.id === product.categoryId)?.name ?? '',
          profit: product.salePriceCents - product.costCents,
          margin: marginPercent(product.salePriceCents - product.costCents, product.salePriceCents),
        };
      });
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    const key = this.sortKey();
    return mapped.sort((a, b) => {
      const left = key === 'price' ? a.salePriceCents : key === 'stock' ? a.quantity : key === 'sku' ? a.sku : a.name;
      const right = key === 'price' ? b.salePriceCents : key === 'stock' ? b.quantity : key === 'sku' ? b.sku : b.name;
      return (typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'es')) * dir;
    });
  });
  readonly visible = computed(() => pageSlice(this.rows(), this.page(), 8));

  sort(key: string): void {
    if (this.sortKey() === key) this.sortDir.update((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    else {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    }
  }

  openCreate(): void {
    this.mode.set('create');
    this.editingId.set(null);
    this.submitted.set(false);
    this.form.reset({ sku: '', name: '', description: '', categoryId: this.categories()[0]?.id ?? '', cost: '', price: '', minStock: 8, status: 'active' });
    this.formOpen.set(true);
  }

  openEdit(id: string): void {
    const product = this.pos.state().products.find((item) => item.id === id);
    if (!product) return;
    this.mode.set('edit');
    this.editingId.set(id);
    this.submitted.set(false);
    this.form.reset({
      sku: product.sku,
      name: product.name,
      description: product.description,
      categoryId: product.categoryId,
      cost: centsToInput(product.costCents),
      price: centsToInput(product.salePriceCents),
      minStock: product.minStock,
      status: product.status,
    });
    this.formOpen.set(true);
  }

  errorOf(name: 'name' | 'categoryId' | 'cost' | 'price' | 'minStock'): string | null {
    return fieldError(this.form.controls[name], this.submitted(), {
      required: 'Este campo es obligatorio.',
      min: 'No puede ser negativo.',
    });
  }

  async save(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid || this.saving()) return;
    const raw = this.form.getRawValue();
    const cost = parseMoneyToCents(raw.cost);
    const price = parseMoneyToCents(raw.price);
    if (cost === null || price === null) {
      this.toasts.error('Revisa los precios', 'Usa valores con hasta dos decimales.');
      return;
    }
    const input = {
      sku: raw.sku,
      name: raw.name,
      description: raw.description,
      categoryId: raw.categoryId,
      costCents: cost,
      salePriceCents: price,
      minStock: Number(raw.minStock),
      status: raw.status,
      userId: this.auth.user()?.id ?? '',
      nowIso: new Date().toISOString(),
    };
    this.saving.set(true);
    const result = this.editingId() ? this.pos.updateProduct(this.editingId()!, input) : this.pos.createProduct(input);
    this.saving.set(false);
    if (!result.ok) {
      this.toasts.error('No se guardó el producto', result.error);
      return;
    }
    this.formOpen.set(false);
    this.toasts.success(this.editingId() ? 'Producto actualizado' : 'Producto creado', 'El stock se administra desde Inventario.');
  }

  async toggle(id: string, active: boolean): Promise<void> {
    const answer = await this.confirm.ask({
      title: active ? 'Desactivar producto' : 'Activar producto',
      message: active ? 'Dejará de aparecer en el punto de venta. Las ventas históricas no cambian.' : 'Volverá a estar disponible para la venta.',
      tone: active ? 'danger' : 'primary',
      confirmLabel: active ? 'Desactivar' : 'Activar',
    });
    if (!answer.confirmed) return;
    const result = this.pos.setProductStatus(id, active ? 'inactive' : 'active');
    if (!result.ok) this.toasts.error('No se cambió el estado', result.error);
  }

  async exportFile(): Promise<void> {
    const rows = [
      header(['Código', 'Nombre', 'Categoría', 'Costo', 'Precio', 'Ganancia', 'Margen', 'Stock', 'Estado']),
      ...this.rows().map((row) => [row.sku, row.name, row.categoryName, moneyCell(row.costCents), moneyCell(row.salePriceCents), moneyCell(row.profit), row.margin === null ? '' : row.margin.toFixed(1), row.quantity, row.status === 'active' ? 'Activo' : 'Inactivo']),
    ];
    await this.excel.exportRows('catalogo-hendrix.xlsx', 'Productos', rows);
  }

  async template(): Promise<void> {
    await this.excel.productTemplate(this.categories().map((category) => category.name));
  }

  async onFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.importing.set(true);
    try {
      const matrix = await this.excel.readMatrix(file);
      const preview = this.pos.previewImport(matrix);
      this.preview.set(preview);
      if (preview.missingColumns.length) {
        this.toasts.error('El archivo no tiene el formato esperado', `Faltan columnas: ${preview.missingColumns.join(', ')}`);
      }
    } catch {
      this.toasts.error('No se pudo leer el archivo', 'Usa la plantilla de Excel.');
    } finally {
      this.importing.set(false);
    }
  }

  confirmImport(): void {
    const preview = this.preview();
    if (!preview || this.importing()) return;
    this.importing.set(true);
    const result = this.pos.applyImport(preview.rows, this.updateExisting());
    this.importing.set(false);
    if (!result.ok) {
      this.toasts.error('No se importó el catálogo', result.error);
      return;
    }
    const summary = result.value as { created: number; updated: number; skipped: number; failed: number };
    this.toasts.success('Importación terminada', `${summary.created} nuevos, ${summary.updated} actualizados, ${summary.skipped} omitidos y ${summary.failed} con error.`);
    this.preview.set(null);
    this.importOpen.set(false);
  }

  onUpdateExisting(event: Event): void {
    this.updateExisting.set((event.target as HTMLInputElement).checked);
  }

  read(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
