// Cámara de la escena 3D: botones (alternativa a arrastrar, WCAG 2.5.7), pantalla completa y escena a la vista en el teléfono.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { entrar, revisarAccesibilidad, vigilarConsola } from './util';

type Miniatura = number[];
/** La escena en 32 × 20 puntos, para notar que la cámara se movió. */
async function mirar(page: Page): Promise<Miniatura> {
  const png = [...await page.locator('.escena3d canvas').screenshot()];
  return page.evaluate(async (bytes) => {
    const c = new OffscreenCanvas(32, 20), k = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
    k.drawImage(await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' })), 0, 0, 32, 20);
    return [...k.getImageData(0, 0, 32, 20).data];
  }, png);
}
/** Diferencia media por punto (0 a 255). La respiración mueve muy poco la imagen; girar o acercar, mucho. */
const cambio = (a: Miniatura, b: Miniatura) => a.reduce((s, v, i) => s + Math.abs(v - (b[i] ?? 0)), 0) / a.length;

async function hastaElPaso(page: Page): Promise<void> {
  await page.locator('.cargando-escena').waitFor({ state: 'detached', timeout: 30_000 });
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
}

test('los botones giran y acercan la cámara, también con el teclado', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html?persona=h1');
  await entrar(page);
  await hastaElPaso(page);
  let antes = await mirar(page);
  await page.waitForTimeout(1200);
  expect(cambio(antes, await mirar(page)), 'sin tocar nada').toBeLessThan(1);
  for (const n of ['Girar la cámara a la izquierda', 'Girar la cámara a la derecha', 'Acercar la cámara', 'Alejar la cámara']) {
    await page.getByRole('button', { name: n }).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1200);
    const despues = await mirar(page);
    expect(cambio(antes, despues), n).toBeGreaterThan(2);
    antes = despues;
  }
  await page.getByRole('button', { name: 'Pecho y abdomen' }).click();
  await expect(page.getByRole('button', { name: 'Pecho y abdomen' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Vista general' })).toHaveAttribute('aria-pressed', 'false');
  await revisarAccesibilidad(page, 'barra de la cámara');
  expect(errores).toEqual([]);
});

test('al verificar la respiración la cámara se acerca al abdomen y después vuelve a donde estaba', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html?persona=h1');
  await entrar(page);
  await hastaElPaso(page);
  const pecho = page.getByRole('button', { name: 'Pecho y abdomen' }), general = page.getByRole('button', { name: 'Vista general' });
  const antes = await mirar(page);
  await page.getByRole('button', { name: /^Verificar la respiración/ }).click();
  await expect(pecho).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(1500);
  expect(cambio(antes, await mirar(page)), 'se acercó').toBeGreaterThan(5);
  await page.getByRole('button', { name: /frotarle el centro/ }).click();
  await expect(general).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(1500);
  expect(cambio(antes, await mirar(page)), 'volvió a la vista general').toBeLessThan(3);
  // Si la persona escoge otra vista mientras tanto, se queda en esa.
  await page.getByRole('button', { name: /mirarle las pupilas/ }).click();
  await page.getByRole('button', { name: 'Cara', exact: true }).click();
  await page.getByRole('button', { name: /^Mirarle los labios/ }).click();
  await expect(page.getByRole('button', { name: 'Cara', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(errores).toEqual([]);
});

test('pantalla completa muestra la escena y las opciones, y se puede salir', async ({ page }) => {
  await page.goto('arbol.html?persona=h1');
  await entrar(page);
  await hastaElPaso(page);
  await page.getByRole('button', { name: 'Pantalla completa', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Salir de pantalla completa' })).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement?.className)).toBe('sim-arbol');
  await expect(page.locator('#paso-titulo')).toBeInViewport();
  await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
  await expect(page.getByRole('button', { name: 'Pantalla completa', exact: true })).toBeVisible();
});

test.describe('teléfono', () => {
  test.use({ viewport: { width: 400, height: 800 }, hasTouch: true });
  test('la escena sigue a la vista al bajar y no tapa el título del paso', async ({ page }) => {
    await page.goto('arbol.html?persona=a1');
    await entrar(page, /^Pastilla/);
    await hastaElPaso(page);
    // Deslizar hacia arriba o abajo sobre la escena mueve la página.
    await expect(page.locator('.escena3d canvas')).toHaveCSS('touch-action', 'pan-y');
    const revisar = async () => {
      const escena = (await page.locator('.escena3d').boundingBox())!, titulo = (await page.locator('#paso-titulo').boundingBox())!;
      expect(escena.y).toBeGreaterThanOrEqual(-1);
      expect(titulo.y).toBeGreaterThanOrEqual(escena.y + escena.height - 1);
      expect(titulo.y).toBeLessThan(800);
    };
    await revisar();
    // Lo que se observa queda a la vista, entre la escena y el título del paso.
    await page.getByRole('button', { name: /^Verificar la respiración/ }).click();
    await expect(page.locator('#paso-titulo')).toBeFocused();
    await revisar();
    const escena = (await page.locator('.escena3d').boundingBox())!, dato = (await page.getByText(/^Respira muy lento/).boundingBox())!;
    expect(dato.y).toBeGreaterThanOrEqual(escena.y + escena.height);
    await page.getByRole('button', { name: /frotarle el centro/ }).click();
    await revisar();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(async () => (await page.locator('.escena3d').boundingBox())!.y).toBeLessThan(1);
    await expect(page.locator('.escena3d')).toBeInViewport({ ratio: 0.5 });
  });
});
