import { DEMO_ACCOUNTS } from '../../core/config/app-config';
import { openCash, closeCash, expectedCashCents } from '../../core/domain/cash.ops';
import { createExpense } from '../../core/domain/expenses.ops';
import { adjustStock, restock } from '../../core/domain/inventory.ops';
import { registerSale, voidSale } from '../../core/domain/sales.ops';
import { quantityOf } from '../../core/domain/state';
import type { AppState, IdFn } from '../../core/models/domain';
import { addDays, ecuadorDateTime, guayaquilDate, guayaquilParts, saleTimestampDate } from '../../core/utils/dates';
import { sequentialIds } from '../../core/utils/ids';
import type { Result, Mutation } from '../../core/domain/result';

interface CatalogItem {
  sku: string;
  name: string;
  category: string;
  cost: number;
  price: number;
  min: number;
  stock: number;
  description: string;
}

const CATALOG: CatalogItem[] = [
  { sku: 'CH-001', name: 'Chocolate con maní', category: 'Frutos secos', cost: 90, price: 175, min: 12, stock: 140, description: 'Pieza con maní tostado.' },
  { sku: 'CH-002', name: 'Chocolate con almendras', category: 'Frutos secos', cost: 110, price: 225, min: 10, stock: 120, description: 'Chocolate con almendras enteras.' },
  { sku: 'CH-003', name: 'Chocolate con pistacho', category: 'Frutos secos', cost: 160, price: 350, min: 8, stock: 72, description: 'Chocolate con pistacho.' },
  { sku: 'CH-004', name: 'Chocolate con caramelo', category: 'Rellenos', cost: 85, price: 170, min: 12, stock: 150, description: 'Relleno de caramelo.' },
  { sku: 'CH-005', name: 'Chocolate oscuro', category: 'Tabletas', cost: 120, price: 240, min: 15, stock: 160, description: 'Tableta de cacao intenso.' },
  { sku: 'CH-006', name: 'Chocolate blanco', category: 'Tabletas', cost: 100, price: 210, min: 10, stock: 64, description: 'Tableta de chocolate blanco.' },
  { sku: 'CH-007', name: 'Chocolate con avellanas', category: 'Frutos secos', cost: 140, price: 290, min: 10, stock: 100, description: 'Chocolate con avellanas.' },
  { sku: 'CH-008', name: 'Chocolate con coco', category: 'Frutos secos', cost: 95, price: 190, min: 8, stock: 58, description: 'Chocolate con coco rallado.' },
  { sku: 'CH-009', name: 'Chocolate con café', category: 'Especiales', cost: 115, price: 240, min: 8, stock: 90, description: 'Chocolate con café.' },
  { sku: 'CH-010', name: 'Chocolate con naranja', category: 'Especiales', cost: 105, price: 220, min: 8, stock: 84, description: 'Chocolate con naranja.' },
  { sku: 'CH-011', name: 'Trufa de cacao', category: 'Rellenos', cost: 180, price: 380, min: 10, stock: 88, description: 'Trufa cubierta de cacao.' },
  { sku: 'CH-012', name: 'Chocolate con dulce de leche', category: 'Rellenos', cost: 130, price: 260, min: 8, stock: 96, description: 'Relleno de dulce de leche.' },
  { sku: 'CH-013', name: 'Chocolate con sal marina', category: 'Tabletas', cost: 150, price: 320, min: 6, stock: 70, description: 'Tableta con sal marina.' },
  { sku: 'CH-014', name: 'Tableta 70% cacao', category: 'Tabletas', cost: 135, price: 280, min: 12, stock: 130, description: 'Tableta con 70% de cacao.' },
  { sku: 'CH-015', name: 'Chocolate con fresas', category: 'Rellenos', cost: 125, price: 250, min: 10, stock: 54, description: 'Chocolate con trozos de fresa.' },
];

const EXPENSE_CATEGORIES = [
  'Transporte',
  'Combustible',
  'Empaques',
  'Publicidad',
  'Arriendo',
  'Servicios básicos',
  'Mantenimiento',
  'Otros',
];

const PROTECTED = new Set(['CH-003', 'CH-006', 'CH-008', 'CH-015']);

function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value |= 0;
    value = (value + 0x6d2b79f5) | 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function apply<T>(result: Result<Mutation<T>>, label: string): Mutation<T> {
  if (!result.ok) {
    throw new Error(`${label}: ${result.error}`);
  }
  return result.value;
}

export function createSeedState(now = new Date()): AppState {
  const ids = sequentialIds();
  const rng = mulberry32(0x48454e44);
  const today = guayaquilDate(now);
  const createdAt = ecuadorDateTime(addDays(today, -420), 9, 0);
  let state: AppState = {
    version: 1,
    users: DEMO_ACCOUNTS.map((account) => ({
      id: account.id,
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
      role: account.role,
      status: 'active',
      createdAt,
      lastAccessAt: account.role === 'admin' ? now.toISOString() : ecuadorDateTime(addDays(today, -1), 18, 10),
      preferences: { sidebarCollapsed: false, showStockAlerts: true },
    })),
    demoSecrets: DEMO_ACCOUNTS.map((account) => ({ userId: account.id, password: account.password })),
    productCategories: [
      { id: 'cat_nuts', name: 'Frutos secos' },
      { id: 'cat_bars', name: 'Tabletas' },
      { id: 'cat_filled', name: 'Rellenos' },
      { id: 'cat_special', name: 'Especiales' },
    ],
    products: [],
    stock: [],
    movements: [],
    sales: [],
    cashSessions: [],
    cashAdjustments: [],
    expenseCategories: EXPENSE_CATEGORIES.map((name, index) => ({
      id: `exc_${index + 1}`,
      name,
      active: true,
    })),
    expenses: [],
    audit: [],
    sequence: { sale: 0, sku: 15 },
  };
  const categoryId = (name: string) => state.productCategories.find((category) => category.name === name)?.id ?? 'cat_bars';
  state = {
    ...state,
    products: CATALOG.map((item, index) => ({
      id: `prd_${(index + 1).toString().padStart(4, '0')}`,
      sku: item.sku,
      name: item.name,
      description: item.description,
      categoryId: categoryId(item.category),
      costCents: item.cost,
      salePriceCents: item.price,
      minStock: item.min,
      status: 'active' as const,
      createdAt,
      updatedAt: createdAt,
    })),
    stock: CATALOG.map((item, index) => ({
      productId: `prd_${(index + 1).toString().padStart(4, '0')}`,
      quantity: item.stock,
    })),
  };

  for (let ago = 89; ago >= 0; ago -= 1) {
    const date = addDays(today, -ago);
    state = replenish(state, date, ago, rng, ids);
    const saleMoments = saleTimes(date, ago, now, rng);
    const openedAt = ago === 0 ? minutesBefore(date, saleMoments[0], 20) : ecuadorDateTime(date, 8, 0);
    state = apply(
      openCash(state, { openingBalanceCents: 3500 + Math.floor(rng() * 2500), notes: '', userId: 'usr_admin', nowIso: openedAt }, ids),
      'apertura',
    ).state;
    state = recordSales(state, saleMoments, ago, rng, ids);
    state = recordExpense(state, date, ago, today, rng, ids);
    if (date.endsWith('-01')) {
      state = apply(
        createExpense(
          state,
          {
            expenseDate: date,
            categoryId: 'exc_5',
            description: 'Arriendo del local',
            amountCents: 18000,
            paymentMethod: 'transfer',
            moneyOrigin: 'business_bank',
            notes: 'Pago mensual de demostración.',
            userId: 'usr_maria',
            nowIso: ecuadorDateTime(date, 11, 0),
            today,
            authorizeHistorical: false,
          },
          ids,
        ),
        'arriendo',
      ).state;
    }
    if (ago !== 0) {
      const session = state.cashSessions.find((item) => item.status === 'open');
      if (!session) {
        throw new Error('La jornada no tiene caja abierta.');
      }
      const expected = expectedCashCents(state, session.id);
      let counted = expected;
      if (ago % 17 === 0) {
        counted = Math.max(0, expected - (250 + Math.floor(rng() * 450)));
      } else if (ago % 19 === 0) {
        counted = expected + (150 + Math.floor(rng() * 350));
      }
      state = apply(
        closeCash(
          state,
          { countedCashCents: counted, notes: 'Cierre de jornada', userId: 'usr_admin', nowIso: ecuadorDateTime(date, 19, 30) },
          ids,
        ),
        'cierre',
      ).state;
    }
  }

  state = voidExamples(state, today, now, ids);
  state = forceStock(state, now, ids);
  state = retroactiveExpense(state, today, ids);
  state = {
    ...state,
    cashSessions: state.cashSessions.map((session) => {
      if (session.status !== 'closed' || !session.originalDifferenceCents) {
        return { ...session, differenceReviewed: session.status === 'closed' };
      }
      const recent = !!session.closedAt && saleTimestampDate(session.closedAt) >= addDays(today, -14);
      return { ...session, differenceReviewed: !recent };
    }),
  };
  return state;
}

function replenish(state: AppState, date: string, ago: number, rng: () => number, ids: IdFn): AppState {
  if (ago === 0 || ago % 12 !== 0) {
    return state;
  }
  let next = state;
  for (const product of next.products) {
    if (ago <= 24 && PROTECTED.has(product.sku)) {
      continue;
    }
    const quantity = quantityOf(next, product.id);
    if (quantity >= product.minStock * 3) {
      continue;
    }
    next = apply(
      restock(
        next,
        {
          productId: product.id,
          quantity: 30 + Math.floor(rng() * 25),
          occurredAt: ecuadorDateTime(date, 7, 40),
          reason: 'Reposición de mercadería',
          notes: 'Ingreso de demostración.',
          userId: 'usr_maria',
        },
        ids,
      ),
      'reposición',
    ).state;
  }
  return next;
}

function saleTimes(date: string, ago: number, now: Date, rng: () => number): string[] {
  const count = ago === 0 ? 6 : 4 + Math.floor(rng() * 4);
  if (ago !== 0) {
    return Array.from({ length: count }, () => {
      const minute = 8 * 60 + 25 + Math.floor(rng() * 600);
      return ecuadorDateTime(date, Math.floor(minute / 60), minute % 60);
    }).sort();
  }
  const parts = guayaquilParts(now);
  const end = Math.max(30, parts.hour * 60 + parts.minute - 1);
  const start = Math.max(20, end - 7 * 60);
  return Array.from({ length: count }, (_, index) => {
    const minute = start + Math.floor(((index + 1) * (end - start)) / (count + 1));
    return ecuadorDateTime(date, Math.floor(minute / 60), minute % 60);
  });
}

function minutesBefore(date: string, iso: string, minutes: number): string {
  const stamp = new Date(new Date(iso).getTime() - minutes * 60_000);
  const parts = guayaquilParts(stamp);
  const stampDate = guayaquilDate(stamp);
  return ecuadorDateTime(stampDate < date ? date : stampDate, stampDate < date ? 0 : parts.hour, stampDate < date ? 5 : parts.minute);
}

function recordSales(state: AppState, moments: string[], ago: number, rng: () => number, ids: IdFn): AppState {
  const sellers = ['usr_carlos', 'usr_ana'];
  let next = state;
  moments.forEach((moment, index) => {
    const items = pickItems(next, ago, rng);
    if (items.length === 0) {
      return;
    }
    const paymentMethod = ago === 0 && index === 1 ? 'transfer' : rng() < 0.66 ? 'cash' : 'transfer';
    const result = registerSale(
      next,
      {
        sellerId: sellers[Math.floor(rng() * sellers.length)] ?? 'usr_carlos',
        paymentMethod,
        items,
        nowIso: moment,
        clientRequestId: `seed-${moment}-${index}`,
      },
      ids,
    );
    if (result.ok) {
      next = result.value.state;
    }
  });
  return next;
}

function pickItems(state: AppState, ago: number, rng: () => number): { productId: string; quantity: number }[] {
  const chosen: { productId: string; quantity: number }[] = [];
  const used = new Set<string>();
  const count = 1 + Math.floor(rng() * 3);
  for (let index = 0; index < count; index += 1) {
    const pool = state.products.filter((product) => product.status === 'active' && !used.has(product.id) && quantityOf(state, product.id) > 0);
    if (pool.length === 0) {
      break;
    }
    const weights = pool.map((product) => weightOf(product.sku, ago));
    const product = weighted(pool, weights, rng);
    const available = quantityOf(state, product.id);
    const quantity = 1 + Math.floor(rng() * Math.min(3, available));
    chosen.push({ productId: product.id, quantity });
    used.add(product.id);
  }
  return chosen;
}

function weightOf(sku: string, ago: number): number {
  if (ago <= 21 && (sku === 'CH-003' || sku === 'CH-015')) {
    return 12;
  }
  if (ago <= 18 && (sku === 'CH-006' || sku === 'CH-008')) {
    return 5;
  }
  return 1;
}

function weighted<T>(items: T[], weights: number[], rng: () => number): T {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let ticket = rng() * total;
  for (let index = 0; index < items.length; index += 1) {
    ticket -= weights[index] ?? 0;
    if (ticket <= 0) {
      return items[index];
    }
  }
  return items[items.length - 1];
}

function recordExpense(state: AppState, date: string, ago: number, today: string, rng: () => number, ids: IdFn): AppState {
  if (rng() > 0.72) {
    return state;
  }
  const options = [
    { paymentMethod: 'cash' as const, moneyOrigin: 'cash_register' as const },
    { paymentMethod: 'cash' as const, moneyOrigin: 'cash_register' as const },
    { paymentMethod: 'cash' as const, moneyOrigin: 'owner_personal' as const },
    { paymentMethod: 'transfer' as const, moneyOrigin: 'business_bank' as const },
    { paymentMethod: 'transfer' as const, moneyOrigin: 'owner_personal' as const },
  ];
  const option = options[Math.floor(rng() * options.length)] ?? options[0];
  const category = state.expenseCategories[Math.floor(rng() * state.expenseCategories.length)];
  if (!category || category.id === 'exc_5') {
    return state;
  }
  const descriptions = ['Movilización', 'Combustible de entrega', 'Fundas y cajas', 'Aviso en redes', 'Recarga de datos', 'Reparación menor', 'Compra menor'];
  return apply(
    createExpense(
      state,
      {
        expenseDate: date,
        categoryId: category.id,
        description: descriptions[Math.floor(rng() * descriptions.length)] ?? 'Gasto operativo',
        amountCents: 450 + Math.floor(rng() * 2800),
        paymentMethod: option.paymentMethod,
        moneyOrigin: option.moneyOrigin,
        notes: '',
        userId: rng() > 0.5 ? 'usr_admin' : 'usr_maria',
        nowIso: ecuadorDateTime(date, 13, 15),
        today,
        authorizeHistorical: false,
      },
      ids,
    ),
    'gasto',
  ).state;
}

function voidExamples(state: AppState, today: string, now: Date, ids: IdFn): AppState {
  let next = state;
  const historical = next.sales.find(
    (sale) =>
      sale.status === 'valid' &&
      sale.paymentMethod === 'cash' &&
      saleTimestampDate(sale.occurredAt) === addDays(today, -12),
  );
  if (historical) {
    next = apply(
      voidSale(
        next,
        {
          saleId: historical.id,
          userId: 'usr_admin',
          reason: 'Pedido registrado por error durante la demostración.',
          nowIso: ecuadorDateTime(addDays(today, -11), 10, 15),
        },
        ids,
      ),
      'anulación histórica',
    ).state;
  }
  const todaySale = next.sales.find(
    (sale) => sale.status === 'valid' && sale.paymentMethod === 'cash' && saleTimestampDate(sale.occurredAt) === today,
  );
  if (todaySale) {
    next = apply(
      voidSale(
        next,
        {
          saleId: todaySale.id,
          userId: 'usr_maria',
          reason: 'El cliente desistió antes de retirar el pedido.',
          nowIso: now.toISOString(),
        },
        ids,
      ),
      'anulación del día',
    ).state;
  }
  return next;
}

function forceStock(state: AppState, now: Date, ids: IdFn): AppState {
  const targets: Record<string, number> = { 'CH-003': 0, 'CH-015': 0, 'CH-006': 4, 'CH-008': 3 };
  let next = state;
  for (const product of next.products) {
    const current = quantityOf(next, product.id);
    const target = targets[product.sku] ?? (current <= product.minStock ? product.minStock * 3 : current);
    if (current === target) {
      continue;
    }
    if (current > target) {
      next = apply(
        adjustStock(
          next,
          {
            productId: product.id,
            direction: 'out',
            quantity: current - target,
            kind: target === 0 ? 'loss' : 'correction',
            justification: 'Ajuste de demostración para reflejar el stock de ejemplo.',
            userId: 'usr_admin',
            occurredAt: now.toISOString(),
          },
          ids,
        ),
        'ajuste de stock',
      ).state;
    } else {
      next = apply(
        restock(
          next,
          {
            productId: product.id,
            quantity: target - current,
            occurredAt: now.toISOString(),
            reason: 'Reposición de mercadería',
            notes: 'Completa el stock de ejemplo.',
            userId: 'usr_admin',
          },
          ids,
        ),
        'completar stock',
      ).state;
    }
  }
  return next;
}

function retroactiveExpense(state: AppState, today: string, ids: IdFn): AppState {
  const date = addDays(today, -20);
  return apply(
    createExpense(
      state,
      {
        expenseDate: date,
        categoryId: 'exc_3',
        description: 'Empaques registrados con retraso',
        amountCents: 750,
        paymentMethod: 'cash',
        moneyOrigin: 'cash_register',
        notes: 'El cierre original de esa caja se conserva.',
        userId: 'usr_admin',
        nowIso: ecuadorDateTime(today, 9, 5),
        today,
        authorizeHistorical: true,
      },
      ids,
    ),
    'gasto retroactivo',
  ).state;
}
