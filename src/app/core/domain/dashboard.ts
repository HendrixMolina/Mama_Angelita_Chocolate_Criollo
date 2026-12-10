import { STORAGE_CAPACITY_BYTES } from '../config/app-config';
import type { AppState, Sale } from '../models/domain';
import { addDays, guayaquilDate, saleTimestampDate } from '../utils/dates';
import { fullName, stockTone } from './labels';
import { paymentLabel } from './payment';
import { adjustedExpectedCents, displayedExpectedCents, openSession, sessionBusinessDate } from './cash.ops';
import { quantityOf } from './state';
import { buildReport, storageLevel } from './results';
import { saleUnits } from './sales.ops';

export interface DashboardAlert {
  id: string;
  tone: 'danger' | 'warning' | 'info';
  title: string;
  message: string;
  audience: 'admin' | 'all';
  route: string | null;
}

export interface StorageSnapshot {
  capacityBytes: number;
  usedBytes: number;
  availableBytes: number;
  ratio: number;
  level: ReturnType<typeof storageLevel>;
  simulated: true;
  backupStatus: string;
  backupDetail: string;
  infrastructure: string;
}

export interface DashboardSale {
  id: string;
  number: string;
  seller: string;
  occurredAt: string;
  products: string;
  units: number;
  payment: string;
  totalCents: number;
  status: Sale['status'];
}

export interface DashboardData {
  revenueCents: number;
  netProfitCents: number;
  units: number;
  transactions: number;
  expensesCents: number;
  lowStock: number;
  outOfStock: number;
  expectedCashCents: number | null;
  adjustedCashCents: number | null;
  cashLabel: string;
  cashTone: 'ok' | 'warning' | 'danger' | 'neutral';
  recentSales: DashboardSale[];
  trend: { label: string; totalCents: number }[];
  paymentMix: { name: string; totalCents: number }[];
  topProducts: { name: string; units: number }[];
  sellers: { name: string; totalCents: number; sales: number }[];
  alerts: DashboardAlert[];
  storage: StorageSnapshot;
}

export function measureStorage(state: AppState): StorageSnapshot {
  const usedBytes = new TextEncoder().encode(JSON.stringify(state)).length;
  const ratio = usedBytes / STORAGE_CAPACITY_BYTES;
  return {
    capacityBytes: STORAGE_CAPACITY_BYTES,
    usedBytes,
    availableBytes: Math.max(0, STORAGE_CAPACITY_BYTES - usedBytes),
    ratio,
    level: storageLevel(ratio),
    simulated: true,
    backupStatus: 'No configurado',
    backupDetail: 'Aún no hay respaldos. Esta fecha aparecerá cuando exista la integración.',
    infrastructure: 'Supabase, PostgreSQL y Netlify todavía no están conectados.',
  };
}

export function buildDashboard(state: AppState, now: Date): DashboardData {
  const today = guayaquilDate(now);
  const report = buildReport(state, { start: today, end: today });
  const session = openSession(state);
  const low = state.products.filter((product) => product.status === 'active' && stockTone(quantityOf(state, product.id), product.minStock) === 'low');
  const out = state.products.filter((product) => product.status === 'active' && stockTone(quantityOf(state, product.id), product.minStock) === 'out');
  const weekStart = addDays(today, -6);
  const week = buildReport(state, { start: weekStart, end: today });
  let cashLabel = 'Sin caja abierta';
  let cashTone: DashboardData['cashTone'] = 'warning';
  if (session) {
    const sameDay = sessionBusinessDate(session) === today;
    cashLabel = sameDay ? 'Caja abierta' : 'Caja pendiente de cierre';
    cashTone = sameDay ? 'ok' : 'danger';
  }
  return {
    revenueCents: report.current.revenueCents,
    netProfitCents: report.current.netProfitCents,
    units: report.current.unitsSold,
    transactions: report.current.salesCount,
    expensesCents: report.current.expensesCents,
    lowStock: low.length,
    outOfStock: out.length,
    expectedCashCents: session ? displayedExpectedCents(state, session) : null,
    adjustedCashCents: session ? adjustedExpectedCents(state, session) : null,
    cashLabel,
    cashTone,
    recentSales: state.sales.slice(0, 8).map((sale) => toRecent(state, sale)),
    trend: week.series.map((point) => ({ label: point.label, totalCents: point.revenueCents })),
    paymentMix: report.paymentMix.map((item) => ({ name: item.name, totalCents: item.amountCents })),
    topProducts: week.products.slice(0, 5).map((product) => ({ name: product.name, units: product.units })),
    sellers: week.sellers.map((seller) => ({ name: seller.name, totalCents: seller.revenueCents, sales: seller.salesCount })),
    alerts: buildAlerts(state, now, low.map((product) => product.name), out.map((product) => product.name)),
    storage: measureStorage(state),
  };
}

function toRecent(state: AppState, sale: Sale): DashboardSale {
  const seller = state.users.find((user) => user.id === sale.sellerId);
  return {
    id: sale.id,
    number: sale.number,
    seller: seller ? fullName(seller) : 'Vendedor',
    occurredAt: sale.occurredAt,
    products: sale.lines.map((line) => line.name).join(', '),
    units: saleUnits(sale),
    payment: paymentLabel(sale.paymentMethod),
    totalCents: sale.totalCents,
    status: sale.status,
  };
}

function buildAlerts(state: AppState, now: Date, low: string[], out: string[]): DashboardAlert[] {
  const alerts: DashboardAlert[] = [];
  const today = guayaquilDate(now);
  for (const name of out) {
    alerts.push({
      id: `out-${name}`,
      tone: 'danger',
      title: 'Producto agotado',
      message: `${name} no tiene unidades disponibles.`,
      audience: 'all',
      route: '/app/inventario',
    });
  }
  for (const name of low) {
    alerts.push({
      id: `low-${name}`,
      tone: 'warning',
      title: 'Stock bajo',
      message: `${name} llegó al mínimo de alerta.`,
      audience: 'all',
      route: '/app/inventario',
    });
  }
  const session = openSession(state);
  if (session && sessionBusinessDate(session) < today) {
    alerts.push({
      id: 'cash-pending',
      tone: 'danger',
      title: 'Caja pendiente de cierre',
      message: 'Hay una caja abierta de un día anterior. Ciérrala antes de continuar la jornada.',
      audience: 'admin',
      route: '/app/caja',
    });
  }
  for (const closed of state.cashSessions) {
    if (closed.status !== 'closed' || closed.differenceReviewed || !closed.originalDifferenceCents) {
      continue;
    }
    if (closed.closedAt && saleTimestampDate(closed.closedAt) < addDays(today, -14)) {
      continue;
    }
    alerts.push({
      id: `diff-${closed.id}`,
      tone: closed.originalDifferenceCents < 0 ? 'danger' : 'warning',
      title: 'Diferencia de caja por revisar',
      message: 'Un cierre reciente no quedó cuadrado. Revisa el historial antes de darlo por conciliado.',
      audience: 'admin',
      route: '/app/caja',
    });
  }
  for (const adjustment of state.cashAdjustments) {
    if (adjustment.appliesTo !== 'historical' || adjustment.reviewed) {
      continue;
    }
    alerts.push({
      id: `hist-${adjustment.id}`,
      tone: 'warning',
      title: 'Ajuste histórico pendiente',
      message: adjustment.reason,
      audience: 'admin',
      route: '/app/caja',
    });
  }
  const storage = measureStorage(state);
  if (storage.level !== 'normal') {
    alerts.push({
      id: 'storage',
      tone: storage.level === 'urgent' ? 'danger' : 'warning',
      title: 'Almacenamiento de referencia',
      message: 'La estimación simulada superó un umbral de capacidad. No corresponde a un servidor real.',
      audience: 'admin',
      route: '/app/dashboard',
    });
  }
  return alerts;
}
