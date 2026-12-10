import { Component, computed, inject, signal } from '@angular/core';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { Toasts } from '../../core/services/feedback.service';
import { PAYMENT_METHODS } from '../../core/config/app-config';
import type { PaymentMethod } from '../../core/models/domain';
import { stockLabel, stockTone } from '../../core/domain/labels';
import { MoneyPipe } from '../../shared/pipes/format.pipes';
import { Icon } from '../../shared/ui/icon.component';
import { EmptyState } from '../../shared/ui/widgets.components';

interface CartLine {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  stock: number;
}

@Component({
  selector: 'app-pos',
  imports: [MoneyPipe, Icon, EmptyState],
  templateUrl: './pos.page.html',
})
export class PosPage {
  private readonly pos = inject(PosRepository);
  private readonly auth = inject(AuthService);
  private readonly toasts = inject(Toasts);
  readonly methods = PAYMENT_METHODS;
  readonly query = signal('');
  readonly category = signal('all');
  readonly quantities = signal<Record<string, number>>({});
  readonly payment = signal<PaymentMethod | null>(null);
  readonly cartOpen = signal(false);
  readonly saving = signal(false);
  readonly success = signal<{ number: string; total: number } | null>(null);
  private requestId = '';
  readonly labels = stockLabel;
  readonly tones = stockTone;
  readonly categories = computed(() => this.pos.state().productCategories);
  readonly openCash = this.pos.openCashSession;
  readonly products = computed(() => {
    const state = this.pos.state();
    const term = this.query().trim().toLowerCase();
    return state.products
      .filter((product) => product.status === 'active')
      .filter((product) => this.category() === 'all' || product.categoryId === this.category())
      .filter((product) => !term || product.name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term))
      .map((product) => ({
        ...product,
        stock: this.pos.quantity(product.id),
        categoryName: state.productCategories.find((category) => category.id === product.categoryId)?.name ?? '',
      }));
  });
  readonly cart = computed<CartLine[]>(() => {
    const qty = this.quantities();
    return this.pos.state().products
      .filter((product) => (qty[product.id] ?? 0) > 0)
      .map((product) => ({
        productId: product.id,
        name: product.name,
        price: product.salePriceCents,
        quantity: qty[product.id] ?? 0,
        stock: this.pos.quantity(product.id),
      }));
  });
  readonly units = computed(() => this.cart().reduce((sum, line) => sum + line.quantity, 0));
  readonly total = computed(() => this.cart().reduce((sum, line) => sum + line.quantity * line.price, 0));

  onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  qty(id: string): number {
    return this.quantities()[id] ?? 0;
  }

  change(id: string, stock: number, delta: number): void {
    const next = Math.min(stock, Math.max(0, this.qty(id) + delta));
    this.quantities.update((current) => ({ ...current, [id]: next }));
    this.requestId = '';
  }

  async confirm(): Promise<void> {
    if (this.saving()) return;
    const user = this.auth.user();
    if (!user) return;
    if (this.cart().length === 0) {
      this.toasts.error('El pedido está vacío', 'Agrega al menos un producto.');
      return;
    }
    if (!this.payment()) {
      this.toasts.error('Falta el método de pago', 'Elige efectivo o transferencia.');
      return;
    }
    if (!this.requestId) this.requestId = crypto.randomUUID();
    this.saving.set(true);
    const result = this.pos.registerSale({
      sellerId: user.id,
      paymentMethod: this.payment() ?? 'cash',
      items: this.cart().map((line) => ({ productId: line.productId, quantity: line.quantity })),
      nowIso: new Date().toISOString(),
      clientRequestId: this.requestId,
    });
    this.saving.set(false);
    if (!result.ok) {
      this.toasts.error('No se registró la venta', result.error);
      return;
    }
    const sale = result.value as { number: string; totalCents: number };
    this.success.set({ number: sale.number, total: sale.totalCents });
    this.quantities.set({});
    this.payment.set(null);
    this.cartOpen.set(false);
    this.requestId = '';
    this.toasts.success('Venta registrada', sale.number);
  }

  another(): void {
    this.success.set(null);
  }
}
