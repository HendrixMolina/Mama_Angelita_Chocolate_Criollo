import { Component, ElementRef, inject, input, model, viewChild, afterNextRender } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmDialog, Toasts } from '../../core/services/feedback.service';
import { Icon } from './icon.component';

@Component({
  selector: 'app-modal',
  imports: [Icon],
  host: { '(document:keydown.escape)': 'onEscape()' },
  template: `
    @if (open()) {
      <div class="overlay" (click)="requestClose()">
        <div class="dialog" [class.dialog-lg]="size() === 'lg'" role="dialog" aria-modal="true" [attr.aria-labelledby]="titleId" tabindex="-1" #panel (click)="$event.stopPropagation()">
          <header>
            <h2 [id]="titleId">{{ title() }}</h2>
            <button type="button" class="btn btn-ghost btn-sm" (click)="requestClose()" aria-label="Cerrar">
              <app-icon name="x" />
            </button>
          </header>
          <div class="body"><ng-content /></div>
          <footer><ng-content select="[modalFooter]" /></footer>
        </div>
      </div>
    }
  `,
})
export class Modal {
  readonly open = model(false);
  readonly title = input('');
  readonly size = input<'md' | 'lg'>('md');
  readonly titleId = `dialog-${Math.random().toString(36).slice(2, 8)}`;
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  closed = model(false);

  constructor() {
    afterNextRender(() => {
      this.panel()?.nativeElement.focus();
    });
  }

  requestClose(): void {
    this.open.set(false);
  }

  onEscape(): void {
    if (this.open()) {
      this.requestClose();
    }
  }
}

@Component({
  selector: 'app-toast-host',
  imports: [Icon],
  template: `
    <div class="toasts" aria-live="polite" aria-atomic="true">
      @for (toast of toasts.items(); track toast.id) {
        <article class="toast" [class]="'toast toast-' + toast.tone">
          <strong>{{ toast.title }}</strong>
          @if (toast.message) { <p>{{ toast.message }}</p> }
          <button type="button" class="btn btn-ghost btn-sm" (click)="toasts.dismiss(toast.id)" aria-label="Cerrar aviso">
            <app-icon name="x" />
          </button>
        </article>
      }
    </div>
  `,
})
export class ToastHost {
  readonly toasts = inject(Toasts);
}

@Component({
  selector: 'app-confirm-host',
  imports: [FormsModule, Icon],
  template: `
    @if (dialog.current(); as current) {
      <div class="overlay">
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <header>
            <h2 id="confirm-title">{{ current.title }}</h2>
            <button type="button" class="btn btn-ghost btn-sm" (click)="dialog.close({ confirmed: false, reason })" aria-label="Cerrar">
              <app-icon name="x" />
            </button>
          </header>
          <div class="body">
            <p>{{ current.message }}</p>
            @if (current.reasonLabel) {
              <label class="field">
                <span class="field-label">{{ current.reasonLabel }}</span>
                <textarea [(ngModel)]="reason" [attr.aria-required]="current.reasonRequired"></textarea>
              </label>
            }
          </div>
          <footer>
            <button type="button" class="btn btn-secondary" (click)="dialog.close({ confirmed: false, reason })">{{ current.cancelLabel }}</button>
            <button type="button" class="btn" [class.btn-danger]="current.tone === 'danger'" [class.btn-primary]="current.tone !== 'danger'" (click)="accept(current.reasonRequired ?? false)">
              {{ current.confirmLabel }}
            </button>
          </footer>
        </div>
      </div>
    }
  `,
})
export class ConfirmHost {
  readonly dialog = inject(ConfirmDialog);
  reason = '';

  accept(required: boolean): void {
    if (required && this.reason.trim().length < 5) {
      return;
    }
    this.dialog.close({ confirmed: true, reason: this.reason.trim() });
    this.reason = '';
  }
}
