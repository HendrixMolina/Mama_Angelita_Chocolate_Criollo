import { Component, computed, inject, signal } from '@angular/core';
import { PosRepository } from '../../core/repositories/pos.repository';
import { ExcelService, header, moneyCell } from '../../core/services/excel.service';
import { Clock } from '../../core/services/auth.service';
import { rangeForPreset, type PeriodPreset } from '../../core/utils/dates';
import { MoneyPipe, PercentPipe } from '../../shared/pipes/format.pipes';
import { ChartPanel, type ChartSpec } from '../../shared/ui/chart-panel.component';
import { PeriodSelect } from '../../shared/ui/widgets.components';

@Component({
  selector: 'app-results',
  imports: [MoneyPipe, PercentPipe, ChartPanel, PeriodSelect],
  templateUrl: './results.page.html',
})
export class ResultsPage {
  private readonly pos = inject(PosRepository);
  private readonly clock = inject(Clock);
  private readonly excel = inject(ExcelService);
  readonly preset = signal<PeriodPreset>('this_month');
  readonly start = signal('');
  readonly end = signal('');
  readonly report = computed(() => {
    const range = rangeForPreset(this.preset(), this.clock.now(), {
      start: this.start() || this.end() || '1970-01-01',
      end: this.end() || this.start() || '2999-12-31',
    });
    return this.pos.report(range);
  });
  readonly revenue = computed<ChartSpec>(() => this.line('Ingresos', this.report().series.map((item) => item.revenueCents)));
  readonly profit = computed<ChartSpec>(() => this.line('Ganancia neta estimada', this.report().series.map((item) => item.profitCents)));
  readonly compare = computed<ChartSpec>(() => ({
    type: 'bar',
    scale: 'cents',
    labels: ['Ingresos', 'Costo', 'Gastos', 'Ganancia neta'],
    datasets: [
      { label: 'Período actual', data: [this.report().current.revenueCents, this.report().current.cogsCents, this.report().current.expensesCents, this.report().current.netProfitCents] },
      { label: 'Período anterior', data: [this.report().previous.revenueCents, this.report().previous.cogsCents, this.report().previous.expensesCents, this.report().previous.netProfitCents] },
    ],
  }));
  readonly expenseChart = computed<ChartSpec>(() => ({
    type: 'doughnut',
    scale: 'cents',
    labels: this.report().expenseCategories.map((item) => item.name),
    datasets: [{ label: 'Gastos', data: this.report().expenseCategories.map((item) => item.amountCents) }],
  }));
  readonly paymentChart = computed<ChartSpec>(() => ({
    type: 'doughnut',
    scale: 'cents',
    labels: this.report().paymentMix.map((item) => item.name),
    datasets: [{ label: 'Ventas', data: this.report().paymentMix.map((item) => item.amountCents) }],
  }));

  private line(label: string, data: number[]): ChartSpec {
    return { type: 'line', scale: 'cents', labels: this.report().series.map((item) => item.label), datasets: [{ label, data }] };
  }

  async exportFile(): Promise<void> {
    const report = this.report();
    await this.excel.exportRows('resultados-hendrix.xlsx', 'Resultados', [
      header(['Indicador', 'Actual', 'Anterior']),
      ['Ingresos', moneyCell(report.current.revenueCents), moneyCell(report.previous.revenueCents)],
      ['Costo de productos vendidos', moneyCell(report.current.cogsCents), moneyCell(report.previous.cogsCents)],
      ['Ganancia bruta', moneyCell(report.current.grossProfitCents), moneyCell(report.previous.grossProfitCents)],
      ['Gastos operativos', moneyCell(report.current.expensesCents), moneyCell(report.previous.expensesCents)],
      ['Ganancia neta estimada', moneyCell(report.current.netProfitCents), moneyCell(report.previous.netProfitCents)],
      ['Margen bruto %', report.current.grossMarginPct ?? '', report.previous.grossMarginPct ?? ''],
      ['Margen neto estimado %', report.current.netMarginPct ?? '', report.previous.netMarginPct ?? ''],
      ['Unidades', report.current.unitsSold, report.previous.unitsSold],
      ['Ventas', report.current.salesCount, report.previous.salesCount],
      ['Ticket promedio', report.current.averageTicketCents === null ? '' : moneyCell(report.current.averageTicketCents), report.previous.averageTicketCents === null ? '' : moneyCell(report.previous.averageTicketCents)],
    ]);
  }
}
