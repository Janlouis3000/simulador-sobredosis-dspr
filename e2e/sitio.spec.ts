// Páginas y archivos del sitio público (diciembre de 2026): privacidad, términos de uso, sitemap y robots.txt.
import { expect } from '@playwright/test';
import { revisarAccesibilidad, test, vigilarConsola } from './util';

test('privacidad y términos: accesibles, con título, descripción y enlace de vuelta', async ({ page }) => {
  const errores = vigilarConsola(page);
  for (const [archivo, titulo] of [['privacidad.html', 'Privacidad'], ['terminos.html', 'Términos de uso']] as const) {
    await page.goto(archivo);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-PR');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(titulo);
    await expect(page).toHaveTitle(new RegExp(`^${titulo} · `));
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{60,}/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/${archivo}$`));
    await expect(page.getByRole('link', { name: titulo, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: 'Volver al simulador' })).toHaveAttribute('href', './');
    // El equipo de prevención pidió quitar estas secciones (23 de diciembre de 2026).
    await expect(page.locator('main')).not.toContainText(/En pocas palabras|Servicios de otras|dentro de otra página|Cambios y contacto|Recursos de otras|PrimerosAuxilios|RCP/);
    await revisarAccesibilidad(page, archivo);
  }
  expect(errores).toEqual([]);
});

test('el pie enlaza a privacidad y términos, también en arbol.html (la dirección anterior)', async ({ page }) => {
  for (const archivo of ['index.html', 'arbol.html']) {
    await page.goto(archivo);
    const pie = page.getByRole('list', { name: 'Información del sitio' });
    await expect(pie.getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', './privacidad.html');
    await expect(pie.getByRole('link', { name: 'Términos de uso' })).toHaveAttribute('href', './terminos.html');
  }
  await page.goto('index.html');
  await page.getByRole('link', { name: 'Privacidad' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacidad');
});

test('si Google Fonts no contesta, las páginas se ven igual', async ({ page }) => {
  await page.route(/fonts\.googleapis\.com/, () => { /* nunca contesta */ });
  for (const [ruta, titulo] of [['./', 'Identifica, actúa y salva una vida'], ['./privacidad.html', /privacidad/i], ['./terminos.html', /términos/i]] as const) {
    await page.goto(ruta, { waitUntil: 'commit' });
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    // Que esté en el documento no quiere decir que se vea: tiene que haberse dibujado.
    await expect.poll(() => page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length), ruta).toBe(1);
  }
});

test('sitemap.xml y robots.txt usan la dirección pública con https', async ({ request }) => {
  const sitemap = await (await request.get('sitemap.xml')).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(urls).toHaveLength(3);
  for (const u of urls) expect(u).toMatch(/^https:\/\//);
  expect(urls.some((u) => /arbol|clasico/.test(u))).toBe(false); // arbol.html es la misma página que la principal
  const robots = await (await request.get('robots.txt')).text();
  expect(robots).toMatch(/^User-agent: \*$/m);
  expect(robots).toMatch(/^Sitemap: https:\/\/.+\/sitemap\.xml$/m);
});
