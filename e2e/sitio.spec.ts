// Páginas y archivos del sitio público (diciembre de 2026): privacidad, términos de uso, sitemap y robots.txt.
import { expect, test } from '@playwright/test';
import { revisarAccesibilidad, vigilarConsola } from './util';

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
    await revisarAccesibilidad(page, archivo);
  }
  expect(errores).toEqual([]);
});

test('el pie del árbol y del clásico enlaza a privacidad y términos', async ({ page }) => {
  for (const archivo of ['index.html', 'clasico.html']) {
    await page.goto(archivo);
    const pie = page.getByRole('list', { name: 'Información del sitio' });
    await expect(pie.getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', './privacidad.html');
    await expect(pie.getByRole('link', { name: 'Términos de uso' })).toHaveAttribute('href', './terminos.html');
  }
  await page.goto('index.html');
  await page.getByRole('link', { name: 'Privacidad' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacidad');
});

test('sitemap.xml y robots.txt usan la dirección pública con https', async ({ request }) => {
  const sitemap = await (await request.get('sitemap.xml')).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(urls).toHaveLength(4);
  for (const u of urls) expect(u).toMatch(/^https:\/\//);
  expect(urls.some((u) => u.endsWith('/arbol.html'))).toBe(false); // es la misma página que la principal
  const robots = await (await request.get('robots.txt')).text();
  expect(robots).toMatch(/^User-agent: \*$/m);
  expect(robots).toMatch(/^Sitemap: https:\/\/.+\/sitemap\.xml$/m);
});
