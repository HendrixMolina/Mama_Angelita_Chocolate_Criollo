import { describe, expect, it } from 'vitest';
import { expectedCashCents, closeCash, openCash } from './cash.ops';
import { createExpense, voidExpense } from './expenses.ops';
import { adjustStock, restock } from './inventory.ops';
import { previewProductImport, updateProduct } from './products.ops';
import { buildReport, storageLevel, summarize } from './results';
import { registerSale, voidSale } from './sales.ops';
import { quantityOf } from './state';
import { setUserStatus } from './users.ops';
import type { AppState, Expense, Sale } from '../models/domain';
import { sequentialIds } from '../utils/ids';
import { parseMoneyToCents } from '../utils/money';
import { guayaquilDate, rangeForPreset } from '../utils/dates';
import { createSeedState } from '../../data/mocks/seed';

const ids = sequentialIds(1000);
const now = '2026-06-15T18:00:00.000Z';
const today = '2026-06-15';

function state(): AppState {
  return {
    version: 1,
    users: [
      user('usr_admin', 'admin'),
      user('usr_seller', 'seller'),
    ],
    demoSecrets: [
      { userId: 'usr_admin', password: 'AdminDemo123!' },
      { userId: 'usr_seller', password: 'VendedorDemo123!' },
    ],
    productCategories: [{ id: 'cat', name: 'Tabletas' }],
    products: [
      product('prd_1', 'CH-001', 1000, 2500, 2),
      product('prd_2', 'CH-002', 500, 1200, 1),
    ],
    stock: [
      { productId: 'prd_1', quantity: 10 },
      { productId: 'prd_2', quantity: 1 },
    ],
    movements: [],
    sales: [],
    cashSessions: [],
    cashAdjustments: [],
    expenseCategories: [{ id: 'exc', name: 'Transporte', active: true }],
    expenses: [],
    audit: [],
    sequence: { sale: 0, sku: 2 },
  };
}

function user(id: string, role: 'admin' | 'seller'): AppState['users'][number] {
  return {
    id,
    firstName: role === 'admin' ? 'Andrés' : 'Carlos',
    lastName: 'Demo',
    email: `${role}@hendrix.demo`,
    role,
    status: 'active',
    createdAt: now,
    lastAccessAt: null,
    preferences: { sidebarCollapsed: false, showStockAlerts: true },
  };
}

function product(id: string, sku: string, cost: number, price: number, min: number): AppState['products'][number] {
  return {
    id,
    sku,
    name: sku,
    description: '',
    categoryId: 'cat',
    costCents: cost,
    salePriceCents: price,
    minStock: min,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

function sale(partial: Partial<Sale> & Pick<Sale, 'totalCents' | 'status'>): Sale {
  return {
    id: 'sale',
    number: 'V-00001',
    occurredAt: now,
    sellerId: 'usr_seller',
    lines: [
      {
        productId: 'prd_1',
        sku: 'CH-001',
        name: 'CH-001',
        quantity: 10,
        unitPriceCents: 2500,
        unitCostCents: 1000,
      },
    ],
    paymentMethod: 'cash',
    cashSessionId: null,
    clientRequestId: null,
    voidReason: null,
    voidedAt: null,
    voidedBy: null,
    ...partial,
  };
}

describe('cálculos económicos', () => {
  it('cumple el ejemplo de 250, 100, 150, 20, 130 y 52%', () => {
    const summary = summarize(
      [sale({ totalCents: 25000, status: 'valid' })],
      [{ status: 'valid', amountCents: 2000 } as Expense],
    );
    expect(summary.revenueCents).toBe(25000);
    expect(summary.cogsCents).toBe(10000);
    expect(summary.grossProfitCents).toBe(15000);
    expect(summary.expensesCents).toBe(2000);
    expect(summary.netProfitCents).toBe(13000);
    expect(summary.netMarginPct).toBe(52);
    expect(summary.grossMarginPct).toBe(60);
  });

  it('excluye ventas anuladas y evita dividir entre cero', () => {
    const summary = summarize([sale({ totalCents: 25000, status: 'voided' })], []);
    expect(summary.revenueCents).toBe(0);
    expect(summary.netMarginPct).toBeNull();
    expect(summary.averageTicketCents).toBeNull();
  });

  it('clasifica los umbrales de almacenamiento', () => {
    expect(storageLevel(0.69)).toBe('normal');
    expect(storageLevel(0.7)).toBe('preventive');
    expect(storageLevel(0.8)).toBe('important');
    expect(storageLevel(0.9)).toBe('urgent');
  });
});

describe('ventas, inventario y caja', () => {
  it('registra una venta, descuenta stock y conserva el costo histórico', () => {
    let current = applyOpen(state());
    const sessionId = current.cashSessions[0]?.id ?? '';
    const sold = registerSale(
      current,
      { sellerId: 'usr_seller', paymentMethod: 'cash', items: [{ productId: 'prd_1', quantity: 2 }], nowIso: now, clientRequestId: 'req-1' },
      ids,
    );
    expect(sold.ok).toBe(true);
    if (!sold.ok) return;
    current = sold.value.state;
    expect(quantityOf(current, 'prd_1')).toBe(8);
    expect(sold.value.data.lines[0]?.unitCostCents).toBe(1000);
    expect(expectedCashCents(current, sessionId)).toBe(5000 + 5000);
    const changed = updateProduct(
      current,
      'prd_1',
      {
        sku: 'CH-001',
        name: 'CH-001',
        description: '',
        categoryId: 'cat',
        costCents: 4000,
        salePriceCents: 9000,
        minStock: 2,
        status: 'active',
        userId: 'usr_admin',
        nowIso: now,
      },
      ids,
    );
    expect(changed.ok).toBe(true);
    if (!changed.ok) return;
    expect(changed.value.state.sales[0]?.lines[0]?.unitCostCents).toBe(1000);
    const duplicate = registerSale(
      changed.value.state,
      { sellerId: 'usr_seller', paymentMethod: 'cash', items: [{ productId: 'prd_1', quantity: 9 }], nowIso: now, clientRequestId: 'req-1' },
      ids,
    );
    expect(duplicate.ok).toBe(true);
    if (duplicate.ok) {
      expect(duplicate.value.data.id).toBe(sold.value.data.id);
      expect(quantityOf(duplicate.value.state, 'prd_1')).toBe(8);
    }
  });

  it('impide vender sin stock, sin caja de efectivo o un carrito vacío', () => {
    const closed = state();
    const noCash = registerSale(
      closed,
      { sellerId: 'usr_seller', paymentMethod: 'cash', items: [{ productId: 'prd_1', quantity: 1 }], nowIso: now, clientRequestId: 'a' },
      ids,
    );
    expect(noCash.ok).toBe(false);
    const transfer = registerSale(
      closed,
      { sellerId: 'usr_seller', paymentMethod: 'transfer', items: [{ productId: 'prd_1', quantity: 1 }], nowIso: now, clientRequestId: 'b' },
      ids,
    );
    expect(transfer.ok).toBe(true);
    const opened = applyOpen(state());
    const tooMany = registerSale(
      opened,
      { sellerId: 'usr_seller', paymentMethod: 'cash', items: [{ productId: 'prd_2', quantity: 2 }], nowIso: now, clientRequestId: 'c' },
      ids,
    );
    expect(tooMany.ok).toBe(false);
    const empty = registerSale(opened, { sellerId: 'usr_seller', paymentMethod: 'cash', items: [], nowIso: now, clientRequestId: 'd' }, ids);
    expect(empty.ok).toBe(false);
  });

  it('anula una venta abierta, repone stock y no anula dos veces', () => {
    let current = applyOpen(state());
    const sold = registerSale(
      current,
      { sellerId: 'usr_seller', paymentMethod: 'cash', items: [{ productId: 'prd_1', quantity: 4 }], nowIso: now, clientRequestId: 'v' },
      ids,
    );
    if (!sold.ok) throw new Error(sold.error);
    current = sold.value.state;
    const sessionId = current.cashSessions[0]?.id ?? '';
    const voided = voidSale(current, { saleId: sold.value.data.id, userId: 'usr_admin', reason: 'Error de registro', nowIso: now }, ids);
    if (!voided.ok) throw new Error(voided.error);
    expect(quantityOf(voided.value.state, 'prd_1')).toBe(10);
    expect(voided.value.data.historicalCash).toBe(false);
    expect(expectedCashCents(voided.value.state, sessionId)).toBe(5000);
    const again = voidSale(voided.value.state, { saleId: sold.value.data.id, userId: 'usr_admin', reason: 'Otro motivo', nowIso: now }, ids);
    expect(again.ok).toBe(false);
  });

  it('conserva el cierre y crea un ajuste si la venta anulada ya estaba en una caja cerrada', () => {
    let current = applyOpen(state());
    const sold = registerSale(
      current,
      { sellerId: 'usr_seller', paymentMethod: 'cash', items: [{ productId: 'prd_1', quantity: 1 }], nowIso: now, clientRequestId: 'h' },
      ids,
    );
    if (!sold.ok) throw new Error(sold.error);
    current = sold.value.state;
    const closed = closeCash(current, { countedCashCents: expectedCashCents(current, current.cashSessions[0]?.id ?? ''), notes: '', userId: 'usr_admin', nowIso: now }, ids);
    if (!closed.ok) throw new Error(closed.error);
    const original = closed.value.data.originalExpectedCents;
    const voided = voidSale(closed.value.state, { saleId: sold.value.data.id, userId: 'usr_admin', reason: 'Anulación posterior al cierre', nowIso: now }, ids);
    if (!voided.ok) throw new Error(voided.error);
    expect(voided.value.data.historicalCash).toBe(true);
    expect(voided.value.state.cashSessions[0]?.originalExpectedCents).toBe(original);
    expect(quantityOf(voided.value.state, 'prd_1')).toBe(10);
  });

  it('no deja el inventario en negativo y separa las transferencias del efectivo', () => {
    const opened = applyOpen(state());
    const negative = adjustStock(
      opened,
      { productId: 'prd_2', direction: 'out', quantity: 5, kind: 'loss', justification: 'Pérdida de demostración controlada', userId: 'usr_admin', occurredAt: now },
      ids,
    );
    expect(negative.ok).toBe(false);
    const added = restock(opened, { productId: 'prd_2', quantity: 4, occurredAt: now, reason: 'Reposición', notes: '', userId: 'usr_admin' }, ids);
    if (!added.ok) throw new Error(added.error);
    expect(quantityOf(added.value.state, 'prd_2')).toBe(5);
    const transfer = registerSale(
      opened,
      { sellerId: 'usr_seller', paymentMethod: 'transfer', items: [{ productId: 'prd_1', quantity: 1 }], nowIso: now, clientRequestId: 't' },
      ids,
    );
    if (!transfer.ok) throw new Error(transfer.error);
    expect(expectedCashCents(transfer.value.state, opened.cashSessions[0]?.id ?? '')).toBe(5000);
  });

  it('calcula faltante y sobrante e impide dos cajas abiertas', () => {
    const opened = applyOpen(state());
    const again = openCash(opened, { openingBalanceCents: 100, notes: '', userId: 'usr_admin', nowIso: now }, ids);
    expect(again.ok).toBe(false);
    const short = closeCash(opened, { countedCashCents: 4500, notes: 'Faltan monedas', userId: 'usr_admin', nowIso: now }, ids);
    if (!short.ok) throw new Error(short.error);
    expect(short.value.data.differenceStatus).toBe('shortage');
    expect(short.value.data.originalDifferenceCents).toBe(-500);
    const reopened = openCash(short.value.state, { openingBalanceCents: 4500, notes: '', userId: 'usr_admin', nowIso: now }, ids);
    if (!reopened.ok) throw new Error(reopened.error);
    const over = closeCash(reopened.value.state, { countedCashCents: 4700, notes: '', userId: 'usr_admin', nowIso: now }, ids);
    if (!over.ok) throw new Error(over.error);
    expect(over.value.data.differenceStatus).toBe('surplus');
  });
});

describe('gastos', () => {
  it('descuenta la caja solo cuando el dinero sale de ella', () => {
    const opened = applyOpen(state());
    const sessionId = opened.cashSessions[0]?.id ?? '';
    const drawer = createExpense(opened, expenseInput('cash', 'cash_register', 2000), ids);
    if (!drawer.ok) throw new Error(drawer.error);
    expect(expectedCashCents(drawer.value.state, sessionId)).toBe(3000);
    const bank = createExpense(drawer.value.state, expenseInput('transfer', 'business_bank', 900), ids);
    if (!bank.ok) throw new Error(bank.error);
    expect(expectedCashCents(bank.value.state, sessionId)).toBe(3000);
    const report = buildReport(bank.value.state, { start: today, end: today });
    expect(report.current.expensesCents).toBe(2900);
    const invalid = createExpense(opened, expenseInput('transfer', 'cash_register', 100), ids);
    expect(invalid.ok).toBe(false);
  });

  it('pide autorización para un gasto sobre una caja cerrada y no altera el cierre', () => {
    const closed = closeOf(applyOpen(state()));
    const blocked = createExpense(closed, expenseInput('cash', 'cash_register', 500), ids);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe('historical_cash');
    const original = closed.cashSessions[0]?.originalExpectedCents;
    const allowed = createExpense(closed, { ...expenseInput('cash', 'cash_register', 500), authorizeHistorical: true }, ids);
    if (!allowed.ok) throw new Error(allowed.error);
    expect(allowed.value.state.cashSessions[0]?.originalExpectedCents).toBe(original);
    expect(allowed.value.state.cashAdjustments[0]?.amountCents).toBe(-500);
    const removed = voidExpense(allowed.value.state, allowed.value.data.id, 'Registro duplicado', 'usr_admin', now, false, ids);
    if (!removed.ok) throw new Error(removed.error);
    expect(removed.value.state.expenses[0]?.status).toBe('voided');
    expect(removed.value.state.cashAdjustments.some((item) => item.sourceId === allowed.value.data.id)).toBe(false);
  });
});

describe('usuarios e importación', () => {
  it('impide dejar el sistema sin administrador', () => {
    const result = setUserStatus(state(), 'usr_admin', 'inactive', 'usr_admin', now, ids);
    expect(result.ok).toBe(false);
  });

  it('detecta códigos duplicados y no los sobrescribe si no se autoriza', () => {
    const current = state();
    const preview = previewProductImport(current, [
      ['sku', 'nombre', 'categoria', 'precio_costo', 'precio_venta', 'stock_minimo'],
      ['CH-001', 'Nuevo nombre', 'Tabletas', '1.10', '2.40', '3'],
      ['CH-009', 'Chocolate nuevo', 'Tabletas', '1.00', '2.00', '2'],
    ]);
    expect(preview.rows[0]?.duplicateExisting).toBe(true);
    expect(preview.rows[1]?.errors).toEqual([]);
    expect(parseMoneyToCents('1,25')).toBe(125);
  });
});

describe('datos de demostración', () => {
  it('relaciona ventas, inventario, caja y gastos sin stock negativo', () => {
    const seeded = createSeedState(new Date('2026-06-15T15:00:00-05:00'));
    expect(seeded.products).toHaveLength(15);
    expect(seeded.users).toHaveLength(4);
    expect(seeded.sales.length).toBeGreaterThan(80);
    expect(seeded.sales.some((item) => item.status === 'voided')).toBe(true);
    expect(seeded.cashSessions.some((item) => item.status === 'open')).toBe(true);
    expect(seeded.cashSessions.filter((item) => item.status === 'open')).toHaveLength(1);
    expect(seeded.cashSessions.some((item) => item.differenceStatus === 'shortage')).toBe(true);
    expect(seeded.cashSessions.some((item) => item.differenceStatus === 'surplus')).toBe(true);
    expect(seeded.stock.some((item) => item.quantity === 0)).toBe(true);
    expect(
      seeded.products.some((product) => {
        const quantity = quantityOf(seeded, product.id);
        return quantity > 0 && quantity <= product.minStock;
      }),
    ).toBe(true);
    for (const movement of seeded.movements) {
      expect(movement.nextStock).toBeGreaterThanOrEqual(0);
    }
    const open = seeded.cashSessions.find((item) => item.status === 'open');
    expect(open).toBeTruthy();
    if (open) {
      expect(expectedCashCents(seeded, open.id)).toBeGreaterThanOrEqual(0);
    }
    const day = buildReport(seeded, rangeForPreset('today', new Date('2026-06-15T15:00:00-05:00')));
    expect(day.current.revenueCents).toBeGreaterThan(0);
    expect(guayaquilDate(new Date('2026-06-15T15:00:00-05:00'))).toBe('2026-06-15');
  });
});

function applyOpen(current: AppState): AppState {
  const opened = openCash(current, { openingBalanceCents: 5000, notes: '', userId: 'usr_admin', nowIso: now }, ids);
  if (!opened.ok) {
    throw new Error(opened.error);
  }
  return opened.value.state;
}

function closeOf(current: AppState): AppState {
  const sessionId = current.cashSessions[0]?.id ?? '';
  const closed = closeCash(
    current,
    { countedCashCents: expectedCashCents(current, sessionId), notes: '', userId: 'usr_admin', nowIso: now },
    ids,
  );
  if (!closed.ok) {
    throw new Error(closed.error);
  }
  return closed.value.state;
}

function expenseInput(paymentMethod: 'cash' | 'transfer', moneyOrigin: 'cash_register' | 'business_bank' | 'owner_personal', amountCents: number) {
  return {
    expenseDate: today,
    categoryId: 'exc',
    description: 'Transporte de entrega',
    amountCents,
    paymentMethod,
    moneyOrigin,
    notes: '',
    userId: 'usr_admin',
    nowIso: now,
    today,
    authorizeHistorical: false,
  };
}
