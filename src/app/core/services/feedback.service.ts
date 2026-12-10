import { Service, signal } from '@angular/core';
import { runtimeId } from '../utils/ids';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  reasonLabel?: string;
  reasonRequired?: boolean;
}

export interface ConfirmAnswer {
  confirmed: boolean;
  reason: string;
}

interface PendingConfirm extends ConfirmRequest {
  resolve: (answer: ConfirmAnswer) => void;
}

@Service()
export class Toasts {
  readonly items = signal<ToastMessage[]>([]);

  push(tone: ToastMessage['tone'], title: string, message?: string): void {
    const id = runtimeId('toast');
    this.items.update((items) => [...items, { id, tone, title, message }]);
    setTimeout(() => this.dismiss(id), 4600);
  }

  success(title: string, message?: string): void {
    this.push('success', title, message);
  }

  error(title: string, message?: string): void {
    this.push('error', title, message);
  }

  warning(title: string, message?: string): void {
    this.push('warning', title, message);
  }

  dismiss(id: string): void {
    this.items.update((items) => items.filter((item) => item.id !== id));
  }
}

@Service()
export class ConfirmDialog {
  readonly current = signal<PendingConfirm | null>(null);

  ask(request: ConfirmRequest): Promise<ConfirmAnswer> {
    return new Promise((resolve) => {
      this.current.set({
        confirmLabel: 'Confirmar',
        cancelLabel: 'Cancelar',
        tone: 'primary',
        ...request,
        resolve,
      });
    });
  }

  close(answer: ConfirmAnswer): void {
    this.current()?.resolve(answer);
    this.current.set(null);
  }
}
