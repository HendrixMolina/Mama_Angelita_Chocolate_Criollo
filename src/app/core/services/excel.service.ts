import { Service } from '@angular/core';
import { centsToInput } from '../utils/money';

type Cell = string | number | { value: string | number; fontWeight?: 'bold' };
type Matrix = Cell[][];

@Service()
export class ExcelService {
  async productTemplate(categories: string[]): Promise<void> {
    await this.save(
      [
        {
          sheet: 'Productos',
          data: [
            header(['sku', 'nombre', 'descripcion', 'categoria', 'precio_costo', 'precio_venta', 'stock_minimo', 'estado']),
            ['', 'Chocolate de ejemplo', 'Descripción opcional', categories[0] ?? 'Tabletas', 1.2, 2.4, 8, 'Activo'],
          ],
        },
        {
          sheet: 'Instrucciones',
          data: [
            ['El stock no se modifica con esta plantilla. Las entradas se registran en Inventario.'],
            [`Categorías válidas: ${categories.join(', ')}.`],
            ['Estado: Activo o Inactivo. Si se omite, el producto queda activo.'],
            ['Un código que ya existe no se sobrescribe, salvo que lo autorices en la pantalla.'],
            ['Los precios aceptan decimales con punto o coma y se guardan con dos decimales.'],
          ],
        },
      ],
      'plantilla-productos-hendrix.xlsx',
    );
  }

  async exportRows(filename: string, sheet: string, rows: Matrix): Promise<void> {
    await this.save([{ sheet, data: rows }], filename);
  }

  async readMatrix(file: File): Promise<unknown[][]> {
    const module = await import('read-excel-file/browser');
    const rows = await module.readSheet(file);
    return rows.map((row) => row.map((cell) => (cell instanceof Date ? cell.toISOString().slice(0, 10) : cell)));
  }

  private async save(sheets: { sheet: string; data: Matrix }[], filename: string): Promise<void> {
    const module = await import('write-excel-file/browser');
    await module.default(sheets).toFile(filename);
  }
}

export function header(titles: string[]): Cell[] {
  return titles.map((title) => ({ value: title, fontWeight: 'bold' }));
}

export function moneyCell(cents: number): string {
  return centsToInput(cents);
}
