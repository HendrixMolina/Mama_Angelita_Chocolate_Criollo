import type {
  AdjustmentKind,
  CashDifferenceStatus,
  MovementType,
  Role,
} from '../models/domain';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  seller: 'Vendedor',
};

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  restock: 'Entrada por reposición',
  sale_out: 'Salida por venta',
  sale_void_in: 'Entrada por anulación de venta',
  adjustment_in: 'Ajuste positivo',
  adjustment_out: 'Ajuste negativo',
};

export const ADJUSTMENT_LABELS: Record<AdjustmentKind, string> = {
  correction: 'Corrección de inventario',
  damaged: 'Productos dañados',
  loss: 'Pérdidas',
  other: 'Otras novedades',
};

export const DIFFERENCE_LABELS: Record<CashDifferenceStatus, string> = {
  balanced: 'Caja cuadrada',
  shortage: 'Faltante de efectivo',
  surplus: 'Sobrante de efectivo',
};

export function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

export function stockTone(quantity: number, minStock: number): 'out' | 'low' | 'ok' {
  if (quantity <= 0) {
    return 'out';
  }
  if (quantity <= minStock) {
    return 'low';
  }
  return 'ok';
}

export function stockLabel(quantity: number, minStock: number): string {
  const tone = stockTone(quantity, minStock);
  if (tone === 'out') {
    return 'Agotado';
  }
  if (tone === 'low') {
    return 'Stock bajo';
  }
  return 'Disponible';
}
