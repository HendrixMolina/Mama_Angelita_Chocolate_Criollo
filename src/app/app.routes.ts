import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard, homeGuard } from './core/guards/access.guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [homeGuard], children: [] },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login.page').then((module) => module.LoginPage),
    data: { title: 'Ingresar' },
  },
  {
    path: 'recuperar',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/recovery.page').then((module) => module.RecoveryPage),
    data: { title: 'Recuperar acceso' },
  },
  {
    path: 'acceso-denegado',
    loadComponent: () => import('./features/auth/status.pages').then((module) => module.ForbiddenPage),
    data: { title: 'Acceso denegado' },
  },
  {
    path: 'app',
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./layouts/shell/shell.component').then((module) => module.ShellLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', data: { title: 'Dashboard' }, loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage) },
      { path: 'productos', data: { title: 'Productos' }, loadComponent: () => import('./features/products/products.page').then((m) => m.ProductsPage) },
      { path: 'inventario', data: { title: 'Inventario' }, loadComponent: () => import('./features/inventory/inventory.page').then((m) => m.InventoryPage) },
      { path: 'ventas', data: { title: 'Ventas', scope: 'all' }, loadComponent: () => import('./features/sales/sales.page').then((m) => m.SalesPage) },
      { path: 'ventas/nueva', data: { title: 'Nueva venta' }, loadComponent: () => import('./features/sales/pos.page').then((m) => m.PosPage) },
      { path: 'ventas/:id', data: { title: 'Detalle de venta' }, loadComponent: () => import('./features/sales/sale-detail.page').then((m) => m.SaleDetailPage) },
      { path: 'caja', data: { title: 'Caja' }, loadComponent: () => import('./features/cash/cash.page').then((m) => m.CashPage) },
      { path: 'gastos', data: { title: 'Gastos' }, loadComponent: () => import('./features/expenses/expenses.page').then((m) => m.ExpensesPage) },
      { path: 'resultados', data: { title: 'Resultados del negocio' }, loadComponent: () => import('./features/results/results.page').then((m) => m.ResultsPage) },
      { path: 'usuarios', data: { title: 'Usuarios' }, loadComponent: () => import('./features/users/users.page').then((m) => m.UsersPage) },
      { path: 'perfil', data: { title: 'Mi perfil' }, loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage) },
    ],
  },
  {
    path: 'vender',
    canActivate: [authGuard],
    loadComponent: () => import('./layouts/shell/shell.component').then((module) => module.ShellLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'nueva' },
      { path: 'nueva', data: { title: 'Nueva venta' }, loadComponent: () => import('./features/sales/pos.page').then((m) => m.PosPage) },
      { path: 'mis-ventas', data: { title: 'Mis ventas', scope: 'mine' }, loadComponent: () => import('./features/sales/sales.page').then((m) => m.SalesPage) },
      { path: 'mis-ventas/:id', data: { title: 'Detalle de venta' }, loadComponent: () => import('./features/sales/sale-detail.page').then((m) => m.SaleDetailPage) },
      { path: 'perfil', data: { title: 'Mi perfil' }, loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage) },
    ],
  },
  {
    path: '**',
    loadComponent: () => import('./features/auth/status.pages').then((module) => module.NotFoundPage),
    data: { title: 'Página no encontrada' },
  },
];
