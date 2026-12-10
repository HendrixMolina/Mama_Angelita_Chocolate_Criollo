import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ROLE_LABELS, fullName } from '../../core/domain/labels';
import type { AccountStatus, Role, User } from '../../core/models/domain';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService } from '../../core/services/auth.service';
import { Toasts } from '../../core/services/feedback.service';
import { EcDatePipe } from '../../shared/pipes/format.pipes';
import { Modal } from '../../shared/ui/feedback.components';
import { EmptyState, SearchBox } from '../../shared/ui/widgets.components';

@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule, EcDatePipe, Modal, EmptyState, SearchBox],
  templateUrl: './users.page.html',
})
export class UsersPage {
  private readonly pos = inject(PosRepository);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(Toasts);
  readonly roles = ROLE_LABELS;
  readonly search = signal('');
  readonly role = signal('all');
  readonly status = signal('all');
  readonly formOpen = signal(false);
  readonly editing = signal<string | null>(null);
  readonly temporary = signal('');
  readonly rows = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.pos.state().users.filter((user) => {
      if (this.role() !== 'all' && user.role !== this.role()) return false;
      if (this.status() !== 'all' && user.status !== this.status()) return false;
      const text = `${user.firstName} ${user.lastName} ${user.email}`.toLowerCase();
      return !term || text.includes(term);
    });
  });
  readonly form = this.fb.nonNullable.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    role: ['seller' as Role, Validators.required],
    status: ['active' as AccountStatus, Validators.required],
  });

  name(user: User): string {
    return fullName(user);
  }

  openCreate(): void {
    this.editing.set(null);
    this.temporary.set('');
    this.form.reset({ firstName: '', lastName: '', email: '', role: 'seller', status: 'active' });
    this.formOpen.set(true);
  }

  openEdit(user: User): void {
    this.editing.set(user.id);
    this.temporary.set('');
    this.form.reset({ firstName: user.firstName, lastName: user.lastName, email: user.email, role: user.role, status: user.status });
    this.formOpen.set(true);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const payload = { ...raw, actorId: this.auth.user()?.id ?? '', nowIso: new Date().toISOString() };
    const result = this.editing() ? this.pos.updateUser(this.editing()!, payload) : this.pos.createUser(payload);
    if (!result.ok) {
      this.toasts.error('No se guardó el usuario', result.error);
      return;
    }
    if (!this.editing() && result.ok && typeof result.value === 'object' && result.value && 'temporaryPassword' in result.value) {
      this.temporary.set(String(result.value.temporaryPassword));
    }
    this.formOpen.set(false);
    this.toasts.success(this.editing() ? 'Usuario actualizado' : 'Usuario creado');
  }

  toggle(user: User): void {
    const result = this.pos.setUserStatus(user.id, user.status === 'active' ? 'inactive' : 'active');
    if (!result.ok) this.toasts.error('No se cambió el estado', result.error);
  }

  reset(user: User): void {
    const result = this.pos.resetPassword(user.id);
    if (!result.ok) {
      this.toasts.error('No se restableció la contraseña', result.error);
      return;
    }
    this.temporary.set(result.value.temporaryPassword);
    this.toasts.success('Contraseña temporal generada', 'Se muestra una sola vez. Es solo de demostración.');
  }

  read(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }
}
