// Hoja de evaluación del equipo (evaluar.html): puntuar, oír los sonidos y llevarse el resultado sin que nada salga del navegador.
import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { revisarAccesibilidad, test, vigilarConsola } from './util';

test('se puntúa, no se pierde al recargar y se descarga y copia el resultado', async ({ page, context }) => {
  const errores = vigilarConsola(page), pedidos: string[] = [];
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  page.on('request', (r) => { if (r.method() !== 'GET') pedidos.push(r.url()); });
  await page.goto('evaluar.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hoja de evaluación del simulador');
  await expect(page.getByRole('button', { name: 'Descargar para Excel' })).toBeDisabled();
  await revisarAccesibilidad(page, 'hoja vacía');
  const jadeo = page.getByRole('group', { name: 'Jadeo' });
  await jadeo.getByRole('radio', { name: /^2:/ }).check();
  await jadeo.getByLabel('¿Qué hay que cambiar?').fill('Parece un suspiro');
  await page.getByRole('group', { name: 'El simulador completo' }).getByRole('radio', { name: /^4:/ }).check();
  // Una puntuación puesta sin querer se puede quitar, y el foco no se pierde.
  const tos = page.getByRole('group', { name: 'Tos' });
  await tos.getByRole('radio', { name: /^5:/ }).check();
  await tos.getByRole('button', { name: /^Quitar/ }).click();
  await expect(tos.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(tos.getByRole('radio').first()).toBeFocused();
  await page.getByRole('radio', { name: 'Sí, con cambios' }).check();
  await expect(page.locator('.promedio')).toContainText('3.0 de 5');
  await revisarAccesibilidad(page, 'hoja con respuestas');
  // El teléfono puede recargar la pestaña mientras se prueba el simulador.
  page.on('dialog', (d) => { d.accept().catch(() => undefined); });
  await page.reload();
  await expect(jadeo.getByRole('radio', { name: /^2:/ })).toBeChecked();
  await expect(jadeo.getByLabel('¿Qué hay que cambiar?')).toHaveValue('Parece un suspiro');
  const [archivo] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Descargar para Excel' }).click()]);
  expect(archivo.suggestedFilename()).toMatch(/^evaluacion-simulador-\d{4}-\d\d-\d\d\.csv$/);
  expect(await readFile(await archivo.path(), 'utf8')).toMatch(/,Lo que se oye,Jadeo,2,Parece un suspiro\r\n/);
  await page.getByRole('button', { name: 'Copiar el resultado' }).click();
  await expect(page.getByRole('status')).toContainText('Se copió el resultado');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('- El simulador completo: 4/5');
  expect(pedidos).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, '']);
  expect(errores).toEqual([]);
});

test('los seis sonidos se pueden oír en la hoja, con la política de seguridad puesta', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('evaluar.html');
  await expect(page.locator('audio')).toHaveCount(6);
  const duran = await page.locator('audio').evaluateAll((xs) => Promise.all((xs as HTMLAudioElement[]).map((a) => new Promise<number>((ok) => {
    a.addEventListener('loadedmetadata', () => ok(a.duration)); a.addEventListener('error', () => ok(0)); a.preload = 'metadata'; a.load();
  }))));
  for (const s of duran) expect(s).toBeGreaterThan(0.2);
  expect(errores).toEqual([]);
});

test('es para el equipo: abre el simulador, no sale en buscadores y cabe en un teléfono', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('evaluar.html');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  expect(await (await request.get('sitemap.xml')).text()).not.toContain('evaluar');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expect(page.getByRole('link', { name: 'Abrir el simulador' })).toHaveAttribute('href', './');
  await page.goto('index.html');
  await expect(page.locator('a[href*="evaluar"]')).toHaveCount(0);
});
