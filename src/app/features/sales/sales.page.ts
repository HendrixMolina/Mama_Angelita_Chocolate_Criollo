import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { fullName } from '../../core/domain/labels';
import { paymentLabel } from '../../core/domain/payment';
import { saleUnits } from '../../core/domain/sales.ops';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService, Clock } from '../../core/services/auth.service';
import type { PeriodPreset } from '../../core/utils/dates';
import { inRange, rangeForPreset, saleTimestampDate } from '../../core/utils/dates';
import { EcDatePipe, MoneyPipe } from '../../shared/pipes/format.pipes';
import { EmptyState, pageSlice, Pagination, PeriodSelect } from '../../shared/ui/widgets.components';

@Component({
  selector: 'app-sales',
  imports: [RouterLink, MoneyPipe, EcDatePipe, PeriodSelect, Pagination, EmptyState],
  templateUrl: './sales.page.html',
})
export class SalesPage {
  private readonly pos = inject(PosRepository);
  private readonly auth = inject(AuthService);
  private readonly clock = inject(Clock);
  readonly scope = input<'all' | 'mine'>('all');
  readonly preset = signal<PeriodPreset>('today');
  readonly start = signal('');
  readonly end = signal('');
  readonly seller = signal('all');
  readonly product = signal('all');
  readonly payment = signal('all');
  readonly status = signal('all');
  readonly page = signal(1);
  readonly isAdmin = this.auth.isAdmin;
  readonly sellers = computed(() => this.pos.state().users.filter((user) => user.role === 'seller' || this.pos.state().sales.some((sale) => sale.sellerId === user.id)));
  readonly products = computed(() => this.pos.state().products);
  readonly rows = computed(() => {
    const range = rangeForPreset(this.preset(), this.clock.now(), { start: this.start() || '1970-01-01', end: this.end() || '2999-12-31' });
    const userId = this.auth.user()?.id;
    return this.pos.state().sales.filter((sale) => {
      if (this.scope() === 'mine' && sale.sellerId !== userId) return false;
      if (!inRange(saleTimestampDate(sale.occurredAt), range)) return false;
      if (this.seller() !== 'all' && sale.sellerId !== this.seller()) return false;
      if (this.product() !== 'all' && !sale.lines.some((line) => line.productId === this.product())) return false;
      if (this.payment() !== 'all' && sale.paymentMethod !== this.payment()) return false;
      if (this.status() !== 'all' && sale.status !== this.status()) return false;
      return true;
    });
  });
  readonly visible = computed(() => pageSlice(this.rows(), this.page(), 8));
  readonly detailBase = computed(() => (this.scope() === 'mine' ? '/vender/mis-ventas' : '/app/ventas'));

  sellerName(id: string): string {
    const user = this.pos.state().users.find((item) => item.id === id);
    return user ? fullName(user) : 'Usuario';
  }

  units(id: string): number {
    const sale = this.rows().find((item) => item.id === id);
    return sale ? saleUnits(sale) : 0;
  }

  pay(method: 'cash' | 'transfer'): string {
    return paymentLabel(method);
  }

  setPage(value: number): void {
    this.page.set(value);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }
}
