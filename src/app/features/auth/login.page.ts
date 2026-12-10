import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DEMO_ACCOUNTS } from '../../core/config/app-config';
import { ROLE_LABELS } from '../../core/domain/labels';
import { AuthService } from '../../core/services/auth.service';
import { BrandMark } from '../../shared/ui/brand.component';
import { fieldError } from '../../shared/ui/form-error';
import { Icon } from '../../shared/ui/icon.component';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, BrandMark, Icon],
  templateUrl: './login.page.html',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  readonly accounts = DEMO_ACCOUNTS;
  readonly roles = ROLE_LABELS;
  readonly loading = this.auth.loading;
  readonly submitted = signal(false);
  readonly error = signal('');
  readonly showPassword = signal(false);
  readonly expired = this.route.snapshot.queryParamMap.get('expired') === '1';
  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [false],
  });

  errorOf(name: 'email' | 'password'): string | null {
    const labels = { required: 'Este campo es obligatorio.', email: 'Escribe un correo válido.' };
    return fieldError(this.form.controls[name], this.submitted(), labels);
  }

  fill(email: string, password: string): void {
    this.form.patchValue({ email, password });
    this.error.set('');
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.error.set('');
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const result = await this.auth.login(value.email, value.password, value.remember);
    if (!result.ok) {
      this.error.set(result.error);
      return;
    }
    const requested = this.route.snapshot.queryParamMap.get('returnUrl') ?? '';
    const home = this.auth.homeFor(result.value.role);
    const allowed = result.value.role === 'admin' ? requested.startsWith('/app') : requested.startsWith('/vender');
    await this.router.navigateByUrl(allowed ? requested : home);
  }
}
