export type Role = 'admin' | 'seller';
export type AccountStatus = 'active' | 'inactive';
export type ProductStatus = 'active' | 'inactive';
export type PaymentMethod = 'cash' | 'transfer';
export type MoneyOrigin = 'cash_register' | 'business_bank' | 'owner_personal';
export type SaleStatus = 'valid' | 'voided';
export type MovementType =
  | 'restock'
  | 'sale_out'
  | 'sale_void_in'
  | 'adjustment_in'
  | 'adjustment_out';
export type AdjustmentKind = 'correction' | 'damaged' | 'loss' | 'other';
export type CashSessionStatus = 'open' | 'closed';
export type CashDifferenceStatus = 'balanced' | 'shortage' | 'surplus';
export type ExpenseStatus = 'valid' | 'voided';
export type CashTreatment = 'none' | 'running' | 'historical';
export type DomainEventType =
  | 'sale.created'
  | 'sale.voided'
  | 'inventory.updated'
  | 'product.updated'
  | 'expense.created'
  | 'expense.updated'
  | 'cash.opened'
  | 'cash.closed'
  | 'user.updated';

export interface DomainEvent {
  type: DomainEventType;
  at: string;
  payload: Record<string, string | number | boolean | null>;
}

export interface UserPreferences {
  sidebarCollapsed: boolean;
  showStockAlerts: boolean;
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  status: AccountStatus;
  createdAt: string;
  lastAccessAt: string | null;
  preferences: UserPreferences;
}

/** Contraseña de demostración. No es un mecanismo de seguridad. */
export interface DemoSecret {
  userId: string;
  password: string;
}

export interface ProductCategory {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  categoryId: string;
  costCents: number;
  salePriceCents: number;
  minStock: number;
  status: ProductStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StockLevel {
  productId: string;
  quantity: number;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  type: MovementType;
  quantity: number;
  previousStock: number;
  nextStock: number;
  userId: string;
  saleId: string | null;
  reason: string;
  notes: string;
  occurredAt: string;
}

export interface SaleLine {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
}

export interface Sale {
  id: string;
  number: string;
  occurredAt: string;
  sellerId: string;
  lines: SaleLine[];
  totalCents: number;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  cashSessionId: string | null;
  clientRequestId: string | null;
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
}

export interface CashSession {
  id: string;
  openedAt: string;
  openedBy: string;
  openingBalanceCents: number;
  openingNotes: string;
  status: CashSessionStatus;
  closedAt: string | null;
  closedBy: string | null;
  closeNotes: string;
  originalExpectedCents: number | null;
  countedCashCents: number | null;
  originalDifferenceCents: number | null;
  differenceStatus: CashDifferenceStatus | null;
  differenceReviewed: boolean;
}

export interface CashAdjustment {
  id: string;
  sessionId: string;
  createdAt: string;
  userId: string;
  reason: string;
  amountCents: number;
  sourceType: 'voided_sale' | 'retroactive_expense' | 'expense_reversal' | 'manual';
  sourceId: string | null;
  appliesTo: 'running' | 'historical';
  reviewed: boolean;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  active: boolean;
}

export interface Expense {
  id: string;
  expenseDate: string;
  recordedAt: string;
  categoryId: string;
  description: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
  moneyOrigin: MoneyOrigin;
  notes: string;
  userId: string;
  status: ExpenseStatus;
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
  cashSessionId: string | null;
  cashTreatment: CashTreatment;
}

export interface AuditEvent {
  id: string;
  type: DomainEventType;
  at: string;
  userId: string;
  message: string;
  entityId: string | null;
}

export interface AppState {
  version: 1;
  users: User[];
  demoSecrets: DemoSecret[];
  productCategories: ProductCategory[];
  products: Product[];
  stock: StockLevel[];
  movements: InventoryMovement[];
  sales: Sale[];
  cashSessions: CashSession[];
  cashAdjustments: CashAdjustment[];
  expenseCategories: ExpenseCategory[];
  expenses: Expense[];
  audit: AuditEvent[];
  sequence: { sale: number; sku: number };
}

export interface DateRange {
  start: string;
  end: string;
}

export type IdFn = (prefix: string) => string;
