import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { BrandMark } from '../../shared/ui/brand.component';
import { fieldError } from '../../shared/ui/form-error';

@Component({
  selector: 'app-recovery',
  imports: [ReactiveFormsModule, RouterLink, BrandMark],
  template: `
    <main class="auth" id="contenido">
      <section class="auth-aside">
        <app-brand />
        <h2>Recuperación simulada</h2>
        <p>No se envía ningún correo. Si la cuenta existe, verás una contraseña temporal de demostración.</p>
      </section>
      <section class="auth-panel">
        <form class="auth-card" [formGroup]="form" (ngSubmit)="submit()">
          <h1>Recuperar acceso</h1>
          <label class="field">
            <span class="field-label">Correo electrónico</span>
            <input type="email" formControlName="email" autocomplete="username" />
            @if (errorOf(); as message) { <span class="field-error" role="alert">{{ message }}</span> }
          </label>
          @if (message()) { <div class="alert" [class.alert-danger]="failed()" [class.alert-success]="!failed()" role="status">{{ message() }}</div> }
          @if (temporary()) {
            <div class="panel">
              <p class="muted">Contraseña temporal de demostración</p>
              <strong>{{ temporary() }}</strong>
              <p class="help">Cámbiala desde el perfil después de ingresar. No queda guardada fuera de este navegador.</p>
            </div>
          }
          <button class="btn btn-primary" type="submit" [disabled]="busy()">Generar contraseña temporal</button>
          <a routerLink="/login">Volver al ingreso</a>
        </form>
      </section>
    </main>
  `,
})
export class RecoveryPage {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]] });
  readonly submitted = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly failed = signal(false);
  readonly temporary = signal('');

  errorOf(): string | null {
    return fieldError(this.form.controls.email, this.submitted(), {
      required: 'Escribe el correo de la cuenta.',
      email: 'El correo no es válido.',
    });
  }

  submit(): void {
    this.submitted.set(true);
    this.temporary.set('');
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    const result = this.auth.recover(this.form.controls.email.value);
    this.busy.set(false);
    this.failed.set(!result.ok);
    if (!result.ok) {
      this.message.set(result.error);
      return;
    }
    this.message.set('Listo. Usa esta contraseña temporal para ingresar. En un sistema real se enviaría un enlace y no se mostraría aquí.');
    this.temporary.set(result.value.temporaryPassword);
  }
}
