import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { fullName } from '../../core/domain/labels';
import { paymentLabel } from '../../core/domain/payment';
import { saleCogs, saleGrossProfit, saleUnits } from '../../core/domain/sales.ops';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialog, Toasts } from '../../core/services/feedback.service';
import { EcDatePipe, MoneyPipe } from '../../shared/pipes/format.pipes';

@Component({
  selector: 'app-sale-detail',
  imports: [RouterLink, MoneyPipe, EcDatePipe],
  templateUrl: './sale-detail.page.html',
})
export class SaleDetailPage {
  private readonly pos = inject(PosRepository);
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmDialog);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  readonly id = input.required<string>();
  readonly busy = signal(false);
  readonly sale = computed(() => this.pos.state().sales.find((item) => item.id === this.id()) ?? null);
  readonly allowed = computed(() => {
    const sale = this.sale();
    const user = this.auth.user();
    if (!sale || !user) return false;
    return user.role === 'admin' || sale.sellerId === user.id;
  });
  readonly seller = computed(() => {
    const sale = this.sale();
    const user = this.pos.state().users.find((item) => item.id === sale?.sellerId);
    return user ? fullName(user) : 'Usuario';
  });
  readonly isAdmin = this.auth.isAdmin;
  readonly units = computed(() => (this.sale() ? saleUnits(this.sale()!) : 0));
  readonly profit = computed(() => (this.sale() ? saleGrossProfit(this.sale()!) : 0));
  readonly cogs = computed(() => (this.sale() ? saleCogs(this.sale()!) : 0));
  readonly back = computed(() => (this.auth.isAdmin() ? '/app/ventas' : '/vender/mis-ventas'));

  pay(method: 'cash' | 'transfer'): string {
    return paymentLabel(method);
  }

  async voidSale(): Promise<void> {
    const sale = this.sale();
    if (!sale || this.busy()) return;
    const answer = await this.confirm.ask({
      title: `Anular ${sale.number}`,
      message: 'La venta se conservará como anulada y las unidades volverán al inventario. Si la caja de ese día ya fue cerrada, el cierre original no se modifica: se pedirá un ajuste histórico.',
      confirmLabel: 'Anular venta',
      tone: 'danger',
      reasonLabel: 'Motivo de la anulación',
      reasonRequired: true,
    });
    if (!answer.confirmed) return;
    this.busy.set(true);
    const result = this.pos.voidSale({
      saleId: sale.id,
      userId: this.auth.user()?.id ?? '',
      reason: answer.reason,
      nowIso: new Date().toISOString(),
    });
    this.busy.set(false);
    if (!result.ok) {
      this.toasts.error('No se anuló la venta', result.error);
      return;
    }
    if (result.value.historicalCash) {
      this.toasts.warning('Venta anulada con ajuste histórico', 'El cierre original de la caja se conservó. Revisa el ajuste en Caja.');
    } else {
      this.toasts.success('Venta anulada', 'El inventario y los resultados ya no la consideran válida.');
    }
    await this.router.navigateByUrl(this.back());
  }
}
