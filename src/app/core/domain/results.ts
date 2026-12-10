import type { AppState, DateRange, Expense, Sale } from '../models/domain';
import { addDays, daysInclusive, inRange, previousRange, saleTimestampDate } from '../utils/dates';
import { marginPercent } from '../utils/money';
import { fullName } from './labels';
import { saleCogs, saleUnits } from './sales.ops';

export interface ResultsSummary {
  revenueCents: number;
  cogsCents: number;
  grossProfitCents: number;
  expensesCents: number;
  netProfitCents: number;
  grossMarginPct: number | null;
  netMarginPct: number | null;
  unitsSold: number;
  salesCount: number;
  averageTicketCents: number | null;
}

export interface ProductPerformance {
  productId: string;
  name: string;
  units: number;
  revenueCents: number;
  cogsCents: number;
  grossProfitCents: number;
  grossMarginPct: number | null;
}

export interface SellerPerformance {
  sellerId: string;
  name: string;
  salesCount: number;
  units: number;
  revenueCents: number;
  averageTicketCents: number | null;
}

export interface SeriesPoint {
  label: string;
  start: string;
  end: string;
  revenueCents: number;
  profitCents: number;
  cogsCents: number;
  expensesCents: number;
}

export interface NamedAmount {
  id: string;
  name: string;
  amountCents: number;
}

export interface BusinessReport {
  range: DateRange;
  previousRange: DateRange;
  current: ResultsSummary;
  previous: ResultsSummary;
  series: SeriesPoint[];
  expenseCategories: NamedAmount[];
  paymentMix: NamedAmount[];
  products: ProductPerformance[];
  sellers: SellerPerformance[];
}

export function summarize(sales: Sale[], expenses: Expense[]): ResultsSummary {
  const validSales = sales.filter((sale) => sale.status === 'valid');
  const validExpenses = expenses.filter((expense) => expense.status === 'valid');
  const revenueCents = validSales.reduce((sum, sale) => sum + sale.totalCents, 0);
  const cogsCents = validSales.reduce((sum, sale) => sum + saleCogs(sale), 0);
  const grossProfitCents = revenueCents - cogsCents;
  const expensesCents = validExpenses.reduce((sum, expense) => sum + expense.amountCents, 0);
  const netProfitCents = grossProfitCents - expensesCents;
  const salesCount = validSales.length;
  return {
    revenueCents,
    cogsCents,
    grossProfitCents,
    expensesCents,
    netProfitCents,
    grossMarginPct: marginPercent(grossProfitCents, revenueCents),
    netMarginPct: marginPercent(netProfitCents, revenueCents),
    unitsSold: validSales.reduce((sum, sale) => sum + saleUnits(sale), 0),
    salesCount,
    averageTicketCents: salesCount === 0 ? null : Math.round(revenueCents / salesCount),
  };
}

export function salesInRange(state: AppState, range: DateRange): Sale[] {
  return state.sales.filter((sale) => inRange(saleTimestampDate(sale.occurredAt), range));
}

export function expensesInRange(state: AppState, range: DateRange): Expense[] {
  return state.expenses.filter((expense) => inRange(expense.expenseDate, range));
}

export function buildReport(state: AppState, range: DateRange): BusinessReport {
  const previous = previousRange(range);
  const currentSales = salesInRange(state, range);
  const previousSales = salesInRange(state, previous);
  return {
    range,
    previousRange: previous,
    current: summarize(currentSales, expensesInRange(state, range)),
    previous: summarize(previousSales, expensesInRange(state, previous)),
    series: buildSeries(state, range),
    expenseCategories: expenseBreakdown(state, range),
    paymentMix: paymentBreakdown(currentSales),
    products: productBreakdown(state, currentSales),
    sellers: sellerBreakdown(state, currentSales),
  };
}

export function storageLevel(ratio: number): 'normal' | 'preventive' | 'important' | 'urgent' {
  if (ratio >= 0.9) {
    return 'urgent';
  }
  if (ratio >= 0.8) {
    return 'important';
  }
  if (ratio >= 0.7) {
    return 'preventive';
  }
  return 'normal';
}

function buildSeries(state: AppState, range: DateRange): SeriesPoint[] {
  return buckets(range).map((bucket) => {
    const summary = summarize(salesInRange(state, bucket), expensesInRange(state, bucket));
    return {
      label: bucket.label,
      start: bucket.start,
      end: bucket.end,
      revenueCents: summary.revenueCents,
      profitCents: summary.netProfitCents,
      cogsCents: summary.cogsCents,
      expensesCents: summary.expensesCents,
    };
  });
}

function buckets(range: DateRange): { start: string; end: string; label: string }[] {
  const total = daysInclusive(range);
  const points: { start: string; end: string; label: string }[] = [];
  if (total <= 31) {
    let cursor = range.start;
    while (cursor <= range.end) {
      points.push({ start: cursor, end: cursor, label: cursor.slice(8, 10) + '/' + cursor.slice(5, 7) });
      cursor = addDays(cursor, 1);
    }
    return points;
  }
  if (total <= 120) {
    let cursor = range.start;
    while (cursor <= range.end) {
      const end = addDays(cursor, 6) > range.end ? range.end : addDays(cursor, 6);
      points.push({ start: cursor, end, label: `${cursor.slice(8, 10)}/${cursor.slice(5, 7)}` });
      cursor = addDays(end, 1);
    }
    return points;
  }
  let cursor = range.start;
  while (cursor <= range.end) {
    const [year, month] = cursor.split('-').map(Number);
    const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const end = monthEnd > range.end ? range.end : monthEnd;
    points.push({ start: cursor, end, label: `${month.toString().padStart(2, '0')}/${year}` });
    cursor = addDays(end, 1);
  }
  return points;
}

function expenseBreakdown(state: AppState, range: DateRange): NamedAmount[] {
  const map = new Map<string, number>();
  for (const expense of expensesInRange(state, range)) {
    if (expense.status !== 'valid') {
      continue;
    }
    map.set(expense.categoryId, (map.get(expense.categoryId) ?? 0) + expense.amountCents);
  }
  return [...map.entries()]
    .map(([id, amountCents]) => ({
      id,
      name: state.expenseCategories.find((category) => category.id === id)?.name ?? 'Otros',
      amountCents,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);
}

function paymentBreakdown(sales: Sale[]): NamedAmount[] {
  const cash = sales.filter((sale) => sale.status === 'valid' && sale.paymentMethod === 'cash').reduce((sum, sale) => sum + sale.totalCents, 0);
  const transfer = sales
    .filter((sale) => sale.status === 'valid' && sale.paymentMethod === 'transfer')
    .reduce((sum, sale) => sum + sale.totalCents, 0);
  return [
    { id: 'cash', name: 'Efectivo', amountCents: cash },
    { id: 'transfer', name: 'Transferencia bancaria', amountCents: transfer },
  ];
}

function productBreakdown(state: AppState, sales: Sale[]): ProductPerformance[] {
  const map = new Map<string, ProductPerformance>();
  for (const sale of sales) {
    if (sale.status !== 'valid') {
      continue;
    }
    for (const line of sale.lines) {
      const current = map.get(line.productId) ?? {
        productId: line.productId,
        name: state.products.find((product) => product.id === line.productId)?.name ?? line.name,
        units: 0,
        revenueCents: 0,
        cogsCents: 0,
        grossProfitCents: 0,
        grossMarginPct: null,
      };
      const revenue = line.quantity * line.unitPriceCents;
      const cogs = line.quantity * line.unitCostCents;
      current.units += line.quantity;
      current.revenueCents += revenue;
      current.cogsCents += cogs;
      current.grossProfitCents += revenue - cogs;
      current.grossMarginPct = marginPercent(current.grossProfitCents, current.revenueCents);
      map.set(line.productId, current);
    }
  }
  return [...map.values()].sort((a, b) => b.units - a.units);
}

function sellerBreakdown(state: AppState, sales: Sale[]): SellerPerformance[] {
  const map = new Map<string, SellerPerformance>();
  for (const sale of sales) {
    if (sale.status !== 'valid') {
      continue;
    }
    const user = state.users.find((item) => item.id === sale.sellerId);
    const current = map.get(sale.sellerId) ?? {
      sellerId: sale.sellerId,
      name: user ? fullName(user) : 'Vendedor',
      salesCount: 0,
      units: 0,
      revenueCents: 0,
      averageTicketCents: null,
    };
    current.salesCount += 1;
    current.units += saleUnits(sale);
    current.revenueCents += sale.totalCents;
    current.averageTicketCents = Math.round(current.revenueCents / current.salesCount);
    map.set(sale.sellerId, current);
  }
  return [...map.values()].sort((a, b) => b.revenueCents - a.revenueCents);
}
