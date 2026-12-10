import { DestroyRef, Service, computed, effect, inject, signal } from '@angular/core';
import { err, ok, type Result } from '../domain/result';
import { recoverDemoPassword, touchLastAccess } from '../domain/users.ops';
import { runtimeId } from '../utils/ids';
import { delay } from '../utils/ids';
import type { Role, User } from '../models/domain';
import { DemoPersistence, type DemoSession } from './demo-persistence.service';
import { PosStore } from './pos-store.service';

@Service()
export class Clock {
  readonly now = signal(new Date());

  constructor() {
    const id = setInterval(() => this.now.set(new Date()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}

@Service()
export class AuthService {
  private readonly store = inject(PosStore);
  private readonly persistence = inject(DemoPersistence);
  private readonly clock = inject(Clock);
  private readonly session = signal<DemoSession | null>(this.persistence.loadSession());
  readonly loading = signal(false);
  readonly expired = signal(false);

  readonly user = computed(() => {
    const current = this.session();
    if (!current || new Date(current.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    const found = this.store.state().users.find((item) => item.id === current.userId) ?? null;
    if (!found || found.status !== 'active') {
      return null;
    }
    return found;
  });

  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  constructor() {
    this.persistence.watchSession((session) => this.session.set(session));
    effect(() => {
      this.clock.now();
      const current = this.session();
      if (current && new Date(current.expiresAt).getTime() <= Date.now()) {
        this.expired.set(true);
        this.logout();
      }
    });
  }

  homeFor(role: Role): string {
    return role === 'admin' ? '/app/dashboard' : '/vender/nueva';
  }

  async login(email: string, password: string, remember: boolean): Promise<Result<User>> {
    this.loading.set(true);
    try {
      await delay(280);
      const normalized = email.trim().toLowerCase();
      const snapshot = this.store.state();
      const user = snapshot.users.find((item) => item.email.toLowerCase() === normalized);
      const secret = user ? snapshot.demoSecrets.find((item) => item.userId === user.id) : undefined;
      if (!user || !secret || secret.password !== password) {
        return err('Correo o contraseña incorrectos.');
      }
      if (user.status !== 'active') {
        return err('Esta cuenta está desactivada. Pide a un administrador que la active.');
      }
      const issued = new Date();
      const hours = remember ? 24 * 7 : 8;
      const session: DemoSession = {
        userId: user.id,
        remember,
        issuedAt: issued.toISOString(),
        expiresAt: new Date(issued.getTime() + hours * 3_600_000).toISOString(),
      };
      this.session.set(session);
      this.expired.set(false);
      this.persistence.saveSession(session);
      this.store.commit(touchLastAccess(snapshot, user.id, issued.toISOString()), []);
      return ok(user);
    } finally {
      this.loading.set(false);
    }
  }

  logout(): void {
    this.session.set(null);
    this.persistence.saveSession(null);
  }

  recover(email: string): Result<{ email: string; temporaryPassword: string }> {
    const temporaryPassword = makeTemporaryPassword();
    const result = recoverDemoPassword(this.store.state(), email, temporaryPassword, new Date().toISOString(), runtimeId);
    if (!result.ok) {
      return result;
    }
    this.store.commit(result.value.state, result.value.events);
    return ok(result.value.data);
  }
}

export function makeTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const letter = alphabet[Math.floor(Math.random() * alphabet.length)] ?? 'H';
  const numbers = Math.floor(1000 + Math.random() * 9000);
  return `Hx${letter}${numbers}!`;
}
