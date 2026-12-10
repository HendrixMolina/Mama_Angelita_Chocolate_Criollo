import { expect, test } from '@playwright/test';

async function login(page: import('@playwright/test').Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
}

test('rechaza credenciales incorrectas', async ({ page }) => {
  await login(page, 'admin@hendrix.demo', 'clave-incorrecta');
  await expect(page.getByRole('alert')).toContainText('incorrectos');
  await expect(page).toHaveURL(/\/login/);
});

test('el administrador entra al dashboard', async ({ page }) => {
  await login(page, 'admin@hendrix.demo', 'AdminDemo123!');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Resultados' })).toBeVisible();
  await expect(page.getByText('Demostración local')).toBeVisible();
});

test('el vendedor no entra a la administración', async ({ page }) => {
  await login(page, 'vendedor@hendrix.demo', 'VendedorDemo123!');
  await expect(page.getByRole('heading', { name: 'Nueva venta' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Resultados' })).toHaveCount(0);
  await page.goto('/app/dashboard');
  await expect(page.getByRole('heading', { name: 'Acceso denegado' })).toBeVisible();
});

test('el administrador cierra sesión', async ({ page }) => {
  await login(page, 'admin@hendrix.demo', 'AdminDemo123!');
  await page.getByRole('button', { name: /Andrés/ }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Bienvenido' })).toBeVisible();
});
