import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PosRepository } from '../../core/repositories/pos.repository';
import { formatBytes } from '../../core/utils/money';
import { EcDatePipe, MoneyPipe } from '../../shared/pipes/format.pipes';
import { ChartPanel, type ChartSpec } from '../../shared/ui/chart-panel.component';
import { Icon } from '../../shared/ui/icon.component';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MoneyPipe, EcDatePipe, ChartPanel, Icon],
  templateUrl: './dashboard.page.html',
})
export class DashboardPage {
  private readonly pos = inject(PosRepository);
  readonly data = this.pos.dashboard;
  readonly storageText = computed(() => formatBytes(this.data().storage.usedBytes));
  readonly capacityText = computed(() => formatBytes(this.data().storage.capacityBytes));
  readonly availableText = computed(() => formatBytes(this.data().storage.availableBytes));
  readonly storagePercent = computed(() => Math.min(100, this.data().storage.ratio * 100));
  readonly trend = computed<ChartSpec>(() => ({
    type: 'line',
    scale: 'cents',
    labels: this.data().trend.map((item) => item.label),
    datasets: [{ label: 'Ventas', data: this.data().trend.map((item) => item.totalCents) }],
  }));
  readonly payments = computed<ChartSpec>(() => ({
    type: 'doughnut',
    scale: 'cents',
    labels: this.data().paymentMix.map((item) => item.name),
    datasets: [{ label: 'Método', data: this.data().paymentMix.map((item) => item.totalCents) }],
  }));
  readonly products = computed<ChartSpec>(() => ({
    type: 'bar',
    scale: 'units',
    labels: this.data().topProducts.map((item) => item.name),
    datasets: [{ label: 'Unidades', data: this.data().topProducts.map((item) => item.units) }],
  }));
  readonly sellers = computed<ChartSpec>(() => ({
    type: 'bar',
    scale: 'cents',
    labels: this.data().sellers.map((item) => item.name),
    datasets: [{ label: 'Ingresos', data: this.data().sellers.map((item) => item.totalCents) }],
  }));
}
