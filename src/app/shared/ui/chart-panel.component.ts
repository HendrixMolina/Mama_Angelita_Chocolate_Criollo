import { Component, DestroyRef, ElementRef, effect, inject, input, viewChild } from '@angular/core';
import type { Chart } from 'chart.js';
import { formatMoney } from '../../core/utils/money';

export interface ChartSpec {
  type: 'line' | 'bar' | 'doughnut';
  labels: string[];
  datasets: { label: string; data: number[]; color?: string }[];
  scale: 'cents' | 'units';
}

const COLORS = ['#6f4334', '#c4844a', '#345f7a', '#1c7a4d', '#9a6700', '#8d6a4a', '#b42318'];

@Component({
  selector: 'app-chart-panel',
  template: `
    <div class="chart-box">
      <canvas #canvas [attr.aria-label]="title()"></canvas>
    </div>
    <details>
      <summary>Ver datos del gráfico</summary>
      <div class="table-scroll">
        <table class="data">
          <thead>
            <tr>
              <th>Etiqueta</th>
              @for (set of spec().datasets; track set.label) { <th>{{ set.label }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (label of spec().labels; track label; let index = $index) {
              <tr>
                <td>{{ label }}</td>
                @for (set of spec().datasets; track set.label) {
                  <td>{{ text(set.data[index] ?? 0) }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
})
export class ChartPanel {
  readonly spec = input.required<ChartSpec>();
  readonly title = input('Gráfico');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
    effect(() => {
      const spec = this.spec();
      const canvas = this.canvas()?.nativeElement;
      if (!canvas) {
        return;
      }
      void this.draw(canvas, spec);
    });
  }

  text(value: number): string {
    return this.spec().scale === 'cents' ? formatMoney(value) : String(value);
  }

  private async draw(canvas: HTMLCanvasElement, spec: ChartSpec): Promise<void> {
    const chart = await import('chart.js');
    chart.Chart.register(...chart.registerables);
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }
    this.chart?.destroy();
    const scale = spec.scale;
    this.chart = new chart.Chart(context, {
      type: spec.type,
      data: {
        labels: spec.labels,
        datasets: spec.datasets.map((set, index) => ({
          label: set.label,
          data: set.data.map((value) => (scale === 'cents' ? value / 100 : value)),
          backgroundColor: set.color ?? COLORS[index % COLORS.length],
          borderColor: set.color ?? COLORS[index % COLORS.length],
          tension: 0.3,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (item) => {
                const raw = Number(item.raw ?? 0);
                const text = scale === 'cents' ? formatMoney(Math.round(raw * 100)) : String(raw);
                return `${item.dataset.label}: ${text}`;
              },
            },
          },
        },
      },
    });
  }
}
