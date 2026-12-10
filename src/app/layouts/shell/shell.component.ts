import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { fullName, ROLE_LABELS } from '../../core/domain/labels';
import { PosRepository } from '../../core/repositories/pos.repository';
import { AuthService, Clock } from '../../core/services/auth.service';
import { ConfirmDialog, Toasts } from '../../core/services/feedback.service';
import { formatDate } from '../../core/utils/dates';
import { BrandMark } from '../../shared/ui/brand.component';
import { Icon, type IconName } from '../../shared/ui/icon.component';

export interface NavItem {
  label: string;
  path: string;
  icon: IconName;
}

export const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', path: '/app/dashboard', icon: 'layout-dashboard' },
  { label: 'Productos', path: '/app/productos', icon: 'package' },
  { label: 'Inventario', path: '/app/inventario', icon: 'warehouse' },
  { label: 'Ventas', path: '/app/ventas', icon: 'shopping-cart' },
  { label: 'Caja', path: '/app/caja', icon: 'wallet' },
  { label: 'Gastos', path: '/app/gastos', icon: 'receipt' },
  { label: 'Resultados', path: '/app/resultados', icon: 'pie-chart' },
  { label: 'Usuarios', path: '/app/usuarios', icon: 'users' },
];

export const SELLER_NAV: NavItem[] = [
  { label: 'Nueva venta', path: '/vender/nueva', icon: 'shopping-cart' },
  { label: 'Mis ventas', path: '/vender/mis-ventas', icon: 'clipboard' },
  { label: 'Mi perfil', path: '/vender/perfil', icon: 'user' },
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, BrandMark, Icon],
  templateUrl: './shell.component.html',
})
export class ShellLayout {
  readonly auth = inject(AuthService);
  readonly pos = inject(PosRepository);
  readonly clock = inject(Clock);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmDialog);
  private readonly toasts = inject(Toasts);

  constructor() {
    if (typeof matchMedia !== 'function') return;
    const query = matchMedia('(max-width: 1023px)');
    const update = () => this.compact.set(query.matches);
    query.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
  }
  readonly mobileOpen = signal(false);
  readonly compact = signal(typeof matchMedia === 'function' && matchMedia('(max-width: 1023px)').matches);
  readonly noticesOpen = signal(false);
  readonly userOpen = signal(false);
  readonly area = computed(() => (this.router.url.startsWith('/vender') ? 'seller' : 'admin'));
  readonly nav = computed(() => (this.area() === 'admin' ? ADMIN_NAV : SELLER_NAV));
  readonly collapsed = computed(() => this.auth.user()?.preferences.sidebarCollapsed ?? false);
  readonly onPos = computed(() => this.router.url.includes('/nueva'));
  readonly profileLink = computed(() => (this.area() === 'admin' ? '/app/perfil' : '/vender/perfil'));
  readonly today = computed(() => formatDate(this.clock.now()));
  readonly title = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.readTitle()),
    ),
    { initialValue: 'Hendrix POS' },
  );
  readonly alerts = computed(() => {
    const user = this.auth.user();
    return this.pos.dashboard().alerts
      .filter((alert) => {
        if (alert.audience === 'admin' && user?.role !== 'admin') return false;
        if (alert.audience === 'all' && user && !user.preferences.showStockAlerts && alert.id.startsWith('low')) return false;
        return true;
      })
      .map((alert) =>
        user?.role === 'seller' && alert.route?.startsWith('/app/') ? { ...alert, route: '/vender/nueva' } : alert,
      );
  });

  toggleSidebar(): void {
    const user = this.auth.user();
    if (!user) return;
    this.pos.savePreferences({ ...user.preferences, sidebarCollapsed: !user.preferences.sidebarCollapsed });
  }

  async logout(): Promise<void> {
    this.auth.logout();
    await this.router.navigateByUrl('/login');
  }

  async resetDemo(): Promise<void> {
    const answer = await this.confirm.ask({
      title: 'Restablecer demostración',
      message: 'Se reemplazarán los datos locales de esta demostración por el conjunto inicial. Esta acción no afecta ningún servidor.',
      confirmLabel: 'Restablecer',
      tone: 'danger',
    });
    if (!answer.confirmed) return;
    this.pos.resetDemo();
    this.userOpen.set(false);
    this.toasts.success('Datos de demostración restablecidos');
  }

  roleLabel(): string {
    const role = this.auth.user()?.role;
    return role ? ROLE_LABELS[role] : '';
  }

  name(): string {
    const user = this.auth.user();
    return user ? fullName(user) : '';
  }

  private readTitle(): string {
    let route = this.router.routerState.snapshot.root;
    let title = 'Hendrix POS';
    while (route.firstChild) {
      route = route.firstChild;
      const value = route.data['title'];
      if (typeof value === 'string') title = value;
    }
    document.title = `${title} · Hendrix POS`;
    return title;
  }
}
