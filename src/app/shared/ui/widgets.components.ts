import { Component, computed, effect, input, model, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, skip } from 'rxjs';
import type { PeriodPreset } from '../../core/utils/dates';
import { Icon, type IconName } from './icon.component';

@Component({
  selector: 'app-search',
  imports: [Icon],
  template: `
    <label class="search grow">
      <app-icon name="search" />
      <input [value]="draft()" (input)="onInput($event)" [placeholder]="placeholder()" [attr.aria-label]="label()" />
    </label>
  `,
})
export class SearchBox {
  readonly label = input('Buscar');
  readonly placeholder = input('Buscar');
  readonly query = output<string>();
  readonly draft = model('');

  constructor() {
    const changes = toSignal(toObservable(this.draft).pipe(skip(1), debounceTime(250), distinctUntilChanged()), {
      initialValue: this.draft(),
    });
    effect(() => this.query.emit(changes()));
  }

  onInput(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
  }
}

@Component({
  selector: 'app-pagination',
  imports: [Icon],
  template: `
    <div class="pager">
      <span class="muted">{{ from() }}–{{ to() }} de {{ total() }}</span>
      <button type="button" class="btn btn-secondary btn-sm" (click)="move(-1)" [disabled]="page() <= 1" aria-label="Página anterior">
        <app-icon name="chevron-left" />
      </button>
      <span>Página {{ page() }} de {{ pages() }}</span>
      <button type="button" class="btn btn-secondary btn-sm" (click)="move(1)" [disabled]="page() >= pages()" aria-label="Página siguiente">
        <app-icon name="chevron-right" />
      </button>
    </div>
  `,
})
export class Pagination {
  readonly page = model(1);
  readonly total = input(0);
  readonly pageSize = input(8);
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  readonly from = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1));
  readonly to = computed(() => Math.min(this.total(), this.page() * this.pageSize()));

  move(delta: number): void {
    this.page.set(Math.min(this.pages(), Math.max(1, this.page() + delta)));
  }
}

@Component({
  selector: 'app-period-select',
  template: `
    <div class="filters">
      <label class="field">
        <span class="field-label">Período</span>
        <select [value]="preset()" (change)="onPreset($event)">
          @for (option of options(); track option.id) {
            <option [value]="option.id">{{ option.label }}</option>
          }
        </select>
      </label>
      @if (preset() === 'custom') {
        <label class="field">
          <span class="field-label">Desde</span>
          <input type="date" [value]="start()" (input)="start.set(read($event))" />
        </label>
        <label class="field">
          <span class="field-label">Hasta</span>
          <input type="date" [value]="end()" (input)="end.set(read($event))" />
        </label>
      }
    </div>
  `,
})
export class PeriodSelect {
  readonly preset = model<PeriodPreset>('this_month');
  readonly start = model('');
  readonly end = model('');
  readonly includeYear = input(false);
  readonly options = computed(() => {
    const base: { id: PeriodPreset; label: string }[] = [
      { id: 'today', label: 'Hoy' },
      { id: 'yesterday', label: 'Ayer' },
      { id: 'this_week', label: 'Esta semana' },
      { id: 'last_week', label: 'Semana pasada' },
      { id: 'this_month', label: 'Este mes' },
      { id: 'last_month', label: 'Mes pasado' },
    ];
    if (this.includeYear()) {
      base.push({ id: 'this_year', label: 'Este año' });
    }
    base.push({ id: 'custom', label: 'Rango personalizado' });
    return base;
  });

  onPreset(event: Event): void {
    this.preset.set((event.target as HTMLSelectElement).value as PeriodPreset);
  }

  read(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}

@Component({
  selector: 'app-empty',
  imports: [Icon],
  template: `
    <div class="empty panel">
      <app-icon [name]="icon()" />
      <h2>{{ title() }}</h2>
      <p class="muted">{{ message() }}</p>
      <ng-content />
    </div>
  `,
})
export class EmptyState {
  readonly title = input('Sin resultados');
  readonly message = input('Prueba con otros filtros o registra el primer movimiento.');
  readonly icon = input<IconName>('info');
}

export function pageSlice<T>(items: T[], page: number, pageSize: number): T[] {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const safe = Math.min(Math.max(1, page), pages);
  const start = (safe - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
