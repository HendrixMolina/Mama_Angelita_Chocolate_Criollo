import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ROLE_LABELS, fullName } from '../../core/domain/labels';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmDialog, Toasts } from '../../core/services/feedback.service';
import { EcDatePipe } from '../../shared/pipes/format.pipes';

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, EcDatePipe],
  templateUrl: './profile.page.html',
})
export class ProfilePage {
  private readonly auth = inject(AuthService);
  private readonly pos = inject(PosRepository);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(Toasts);
  private readonly confirm = inject(ConfirmDialog);
  private readonly router = inject(Router);
  readonly roles = ROLE_LABELS;
  readonly user = this.auth.user;
  readonly name = () => {
    const user = this.user();
    return user ? fullName(user) : '';
  };
  readonly form = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    nextPassword: ['', [Validators.required, Validators.minLength(8)]],
  });
  readonly saving = signal(false);

  savePassword(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    const result = this.pos.changePassword(this.form.controls.currentPassword.value, this.form.controls.nextPassword.value);
    this.saving.set(false);
    if (!result.ok) {
      this.toasts.error('No se cambió la contraseña', result.error);
      return;
    }
    this.form.reset();
    this.toasts.success('Contraseña de demostración actualizada');
  }

  onAlerts(event: Event): void {
    this.savePreferences((event.target as HTMLInputElement).checked);
  }

  savePreferences(showStockAlerts: boolean): void {
    const user = this.user();
    if (!user) return;
    this.pos.savePreferences({ ...user.preferences, showStockAlerts });
  }

  async logout(): Promise<void> {
    this.auth.logout();
    await this.router.navigateByUrl('/login');
  }

  async resetDemo(): Promise<void> {
    const answer = await this.confirm.ask({
      title: 'Restablecer datos de demostración',
      message: 'Volverás al conjunto inicial de productos, ventas, caja y gastos en este navegador.',
      confirmLabel: 'Restablecer',
      tone: 'danger',
    });
    if (!answer.confirmed) return;
    this.pos.resetDemo();
    this.toasts.success('Demostración restablecida');
  }
}
