import type {
  AppState,
  IdFn,
  Product,
  ProductStatus,
} from '../models/domain';
import { err, ok, type Result, type Mutation } from './result';
import { domainEvent, isActiveAdmin, pushAudit } from './state';

export interface ProductInput {
  sku: string;
  name: string;
  description: string;
  categoryId: string;
  costCents: number;
  salePriceCents: number;
  minStock: number;
  status: ProductStatus;
  userId: string;
  nowIso: string;
}

export interface ImportPreviewRow {
  rowNumber: number;
  sku: string;
  name: string;
  description: string;
  categoryName: string;
  categoryId: string | null;
  costCents: number | null;
  salePriceCents: number | null;
  minStock: number | null;
  status: ProductStatus | null;
  errors: string[];
  duplicateInFile: boolean;
  duplicateExisting: boolean;
}

export interface ImportPreview {
  rows: ImportPreviewRow[];
  missingColumns: string[];
}

export interface ImportSummary {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

const HEADER_ALIASES: Record<string, keyof Pick<
  ImportPreviewRow,
  'sku' | 'name' | 'description' | 'categoryName' | 'costCents' | 'salePriceCents' | 'minStock' | 'status'
>> = {
  sku: 'sku',
  codigo: 'sku',
  nombre: 'name',
  descripcion: 'description',
  categoria: 'categoryName',
  precio_costo: 'costCents',
  costo: 'costCents',
  precio_venta: 'salePriceCents',
  precio: 'salePriceCents',
  stock_minimo: 'minStock',
  estado: 'status',
};

export function normalizeHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');
}

export function nextSku(state: AppState): { sku: string; sequence: number } {
  const numbers = state.products.map((product) => {
    const match = /^CH-(\d+)$/i.exec(product.sku.trim());
    return match ? Number(match[1]) : 0;
  });
  const sequence = Math.max(state.sequence.sku, ...numbers) + 1;
  return { sku: `CH-${sequence.toString().padStart(3, '0')}`, sequence };
}

function validateProductFields(
  state: AppState,
  input: ProductInput,
  ignoreProductId?: string,
): string | null {
  const name = input.name.trim();
  const sku = input.sku.trim().toUpperCase();
  if (name.length < 2) {
    return 'Escribe el nombre del producto.';
  }
  if (!sku) {
    return 'El código del producto es obligatorio.';
  }
  if (state.products.some((product) => product.sku.toUpperCase() === sku && product.id !== ignoreProductId)) {
    return `Ya existe un producto con el código ${sku}.`;
  }
  if (!state.productCategories.some((category) => category.id === input.categoryId)) {
    return 'Selecciona una categoría válida.';
  }
  if (!Number.isInteger(input.costCents) || input.costCents < 0) {
    return 'El precio de costo no es válido.';
  }
  if (!Number.isInteger(input.salePriceCents) || input.salePriceCents <= 0) {
    return 'El precio de venta debe ser mayor a cero.';
  }
  if (!Number.isInteger(input.minStock) || input.minStock < 0) {
    return 'El stock mínimo debe ser un número entero igual o mayor a cero.';
  }
  if (input.status !== 'active' && input.status !== 'inactive') {
    return 'El estado del producto no es válido.';
  }
  if (!isActiveAdmin(state, input.userId)) {
    return 'Solo un administrador puede modificar el catálogo.';
  }
  return null;
}

export function createProduct(
  state: AppState,
  input: ProductInput,
  ids: IdFn,
): Result<Mutation<Product>> {
  const sku = input.sku.trim() ? input.sku.trim().toUpperCase() : nextSku(state).sku;
  const sequence = /^CH-(\d+)$/i.exec(sku)?.[1];
  const draft = { ...input, sku };
  const problem = validateProductFields(state, draft);
  if (problem) {
    return err(problem);
  }
  const product: Product = {
    id: ids('prd'),
    sku,
    name: input.name.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    costCents: input.costCents,
    salePriceCents: input.salePriceCents,
    minStock: input.minStock,
    status: input.status,
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
  };
  let next: AppState = {
    ...state,
    products: [product, ...state.products],
    stock: [...state.stock, { productId: product.id, quantity: 0 }],
    sequence: {
      ...state.sequence,
      sku: Math.max(state.sequence.sku, sequence ? Number(sequence) : state.sequence.sku),
    },
  };
  next = pushAudit(next, ids, {
    type: 'product.updated',
    at: input.nowIso,
    userId: input.userId,
    message: `Producto ${product.name} creado`,
    entityId: product.id,
  });
  return ok({
    state: next,
    data: product,
    events: [domainEvent('product.updated', input.nowIso, { productId: product.id, action: 'created' })],
  });
}

export function updateProduct(
  state: AppState,
  productId: string,
  input: ProductInput,
  ids: IdFn,
): Result<Mutation<Product>> {
  const current = state.products.find((product) => product.id === productId);
  if (!current) {
    return err('No se encontró el producto.');
  }
  const problem = validateProductFields(state, { ...input, sku: input.sku.trim().toUpperCase() }, productId);
  if (problem) {
    return err(problem);
  }
  const product: Product = {
    ...current,
    sku: input.sku.trim().toUpperCase(),
    name: input.name.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    costCents: input.costCents,
    salePriceCents: input.salePriceCents,
    minStock: input.minStock,
    status: input.status,
    updatedAt: input.nowIso,
  };
  let next: AppState = {
    ...state,
    products: state.products.map((item) => (item.id === productId ? product : item)),
  };
  next = pushAudit(next, ids, {
    type: 'product.updated',
    at: input.nowIso,
    userId: input.userId,
    message: `Producto ${product.name} actualizado`,
    entityId: product.id,
  });
  return ok({
    state: next,
    data: product,
    events: [domainEvent('product.updated', input.nowIso, { productId, action: 'updated' })],
  });
}

export function setProductStatus(
  state: AppState,
  productId: string,
  status: ProductStatus,
  userId: string,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<Product>> {
  const current = state.products.find((product) => product.id === productId);
  if (!current) {
    return err('No se encontró el producto.');
  }
  return updateProduct(
    state,
    productId,
    {
      sku: current.sku,
      name: current.name,
      description: current.description,
      categoryId: current.categoryId,
      costCents: current.costCents,
      salePriceCents: current.salePriceCents,
      minStock: current.minStock,
      status,
      userId,
      nowIso,
    },
    ids,
  );
}

export function previewProductImport(state: AppState, matrix: unknown[][]): ImportPreview {
  if (matrix.length === 0) {
    return { rows: [], missingColumns: ['nombre', 'categoria', 'precio_costo', 'precio_venta', 'stock_minimo'] };
  }
  const header = (matrix[0] ?? []).map((cell) => normalizeHeader(String(cell ?? '')));
  const index = new Map<string, number>();
  header.forEach((name, position) => {
    const field = HEADER_ALIASES[name];
    if (field && !index.has(field)) {
      index.set(field, position);
    }
  });
  const required = ['name', 'categoryName', 'costCents', 'salePriceCents', 'minStock'];
  const missingColumns = required
    .filter((field) => !index.has(field))
    .map((field) => {
      if (field === 'name') return 'nombre';
      if (field === 'categoryName') return 'categoria';
      if (field === 'costCents') return 'precio_costo';
      if (field === 'salePriceCents') return 'precio_venta';
      return 'stock_minimo';
    });
  if (missingColumns.length > 0) {
    return { rows: [], missingColumns };
  }
  const seen = new Set<string>();
  const rows: ImportPreviewRow[] = [];
  matrix.slice(1).forEach((source, offset) => {
    const read = (field: string) => {
      const position = index.get(field);
      if (position === undefined) {
        return '';
      }
      const value = source[position];
      return value === null || value === undefined ? '' : String(value).trim();
    };
    const name = read('name');
    const sku = read('sku').toUpperCase();
    const categoryName = read('categoryName');
    const description = read('description');
    const statusRaw = normalizeHeader(read('status'));
    const joined = [sku, name, categoryName, description, read('costCents'), read('salePriceCents'), read('minStock'), statusRaw]
      .join('')
      .trim();
    if (!joined) {
      return;
    }
    const errors: string[] = [];
    if (name.length < 2) {
      errors.push('El nombre es obligatorio.');
    }
    const category = state.productCategories.find(
      (item) => normalizeHeader(item.name) === normalizeHeader(categoryName),
    );
    if (!category) {
      errors.push(categoryName ? `La categoría "${categoryName}" no existe.` : 'La categoría es obligatoria.');
    }
    const costCents = parseImportedMoney(read('costCents'));
    const salePriceCents = parseImportedMoney(read('salePriceCents'));
    const minStock = parseImportedInt(read('minStock'));
    if (costCents === null || costCents < 0) {
      errors.push('El precio de costo no es válido.');
    }
    if (salePriceCents === null || salePriceCents <= 0) {
      errors.push('El precio de venta debe ser mayor a cero.');
    }
    if (minStock === null || minStock < 0) {
      errors.push('El stock mínimo no es válido.');
    }
    let status: ProductStatus | null = 'active';
    if (statusRaw) {
      if (statusRaw === 'activo' || statusRaw === 'active') {
        status = 'active';
      } else if (statusRaw === 'inactivo' || statusRaw === 'inactive') {
        status = 'inactive';
      } else {
        status = null;
        errors.push('El estado debe ser Activo o Inactivo.');
      }
    }
    const duplicateInFile = sku ? seen.has(sku) : false;
    if (sku) {
      seen.add(sku);
    }
    if (duplicateInFile) {
      errors.push('El código está repetido en el archivo.');
    }
    const duplicateExisting = sku
      ? state.products.some((product) => product.sku.toUpperCase() === sku)
      : false;
    rows.push({
      rowNumber: offset + 2,
      sku,
      name,
      description,
      categoryName,
      categoryId: category?.id ?? null,
      costCents,
      salePriceCents,
      minStock,
      status,
      errors,
      duplicateInFile,
      duplicateExisting,
    });
  });
  return { rows, missingColumns: [] };
}

export function applyProductImport(
  state: AppState,
  rows: ImportPreviewRow[],
  updateExisting: boolean,
  userId: string,
  nowIso: string,
  ids: IdFn,
): Result<Mutation<ImportSummary>> {
  if (!isActiveAdmin(state, userId)) {
    return err('Solo un administrador puede importar productos.');
  }
  let next = state;
  const summary: ImportSummary = { created: 0, updated: 0, skipped: 0, failed: 0 };
  for (const row of rows) {
    if (row.errors.length > 0 || !row.categoryId || row.costCents === null || row.salePriceCents === null || row.minStock === null || !row.status) {
      summary.failed += 1;
      continue;
    }
    const existing = row.sku
      ? next.products.find((product) => product.sku.toUpperCase() === row.sku.toUpperCase())
      : undefined;
    if (existing && !updateExisting) {
      summary.skipped += 1;
      continue;
    }
    const input: ProductInput = {
      sku: row.sku,
      name: row.name,
      description: row.description,
      categoryId: row.categoryId,
      costCents: row.costCents,
      salePriceCents: row.salePriceCents,
      minStock: row.minStock,
      status: row.status,
      userId,
      nowIso,
    };
    const result = existing
      ? updateProduct(next, existing.id, { ...input, sku: existing.sku }, ids)
      : createProduct(next, input, ids);
    if (!result.ok) {
      summary.failed += 1;
      continue;
    }
    next = result.value.state;
    if (existing) {
      summary.updated += 1;
    } else {
      summary.created += 1;
    }
  }
  return ok({
    state: next,
    data: summary,
    events: [domainEvent('product.updated', nowIso, { action: 'import', created: summary.created, updated: summary.updated })],
  });
}

function parseImportedMoney(raw: string): number | null {
  if (!raw) {
    return null;
  }
  const normalized = raw.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const [whole, fraction = ''] = normalized.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

function parseImportedInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  return Number(raw);
}
