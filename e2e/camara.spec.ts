// Cámara de la escena 3D: botones (alternativa a arrastrar, WCAG 2.5.7), pantalla completa y escena a la vista en el teléfono.
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { entrar, revisarAccesibilidad, test, vigilarConsola } from './util';

type Miniatura = number[];
/** La escena en 32 × 20 puntos, para notar que la cámara se movió. */
async function mirar(page: Page): Promise<Miniatura> {
  const jpg = (await page.locator('.escena3d canvas').screenshot({ type: 'jpeg', quality: 80 })).toString('base64');
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
    const c = new OffscreenCanvas(32, 20), k = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
    k.drawImage(await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })), 0, 0, 32, 20);
    return [...k.getImageData(0, 0, 32, 20).data];
  }, jpg);
}
/** Diferencia media por punto (0 a 255). La respiración mueve muy poco la imagen; girar o acercar, mucho. */
const cambio = (a: Miniatura, b: Miniatura) => a.reduce((s, v, i) => s + Math.abs(v - (b[i] ?? 0)), 0) / a.length;

async function hastaElPaso(page: Page): Promise<void> {
  await page.locator('.cargando-escena').waitFor({ state: 'detached', timeout: 30_000 });
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  // La cámara entra desde lejos hasta la vista general (unos 4 s): se espera a que se quede quieta. Las capturas empiezan
  // después, porque cada una detiene la página medio segundo y alargaría la entrada.
  await page.waitForTimeout(4500);
  await expect.poll(async () => { const a = await mirar(page); await page.waitForTimeout(300); return cambio(a, await mirar(page)); }, { timeout: 30_000 }).toBeLessThan(0.3);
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
  await page.goto('arbol.html?persona=h1&calidad=baja');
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
    await page.goto('arbol.html?persona=a1&calidad=baja');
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
    // Al bajar quedan fijos el tiempo, arriba, y la escena justo debajo (27 de diciembre de 2026: antes el tiempo se iba con la página).
    await expect.poll(async () => {
      const tiempo = (await page.locator('.estado').boundingBox())!, e = (await page.locator('.escena3d').boundingBox())!;
      return tiempo.y >= 0 && e.y >= tiempo.y + tiempo.height && e.y < 90;
    }).toBe(true);
    await expect(page.locator('.escena3d')).toBeInViewport({ ratio: 0.95 });
  });
});

test.describe('teléfono acostado', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true });
  test('la escena queda al lado de las opciones y no se pierde al decidir', async ({ page }) => {
    await page.goto('arbol.html?persona=c1&calidad=baja');
    await entrar(page, /ilazina/);
    const revisar = async () => {
      await expect(page.locator('.escena3d')).toBeInViewport({ ratio: 0.95 });
      const escena = (await page.locator('.escena-marco').boundingBox())!, titulo = (await page.locator('#paso-titulo').boundingBox())!;
      expect(titulo.x).toBeGreaterThanOrEqual(escena.x + escena.width);
      expect(titulo.y).toBeGreaterThanOrEqual(0);
      expect(titulo.y).toBeLessThan(390);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(844);
    };
    await hastaElPaso(page);
    await revisar();
    for (const boton of [/^Mirarle los labios/, /^Verificar la respiración/, /frotarle el centro/, /^Continuar con los próximos/, /^Llamar al 9-1-1 y poner/, 'Continuar']) {
      await page.getByRole('button', { name: boton }).click();
      await expect(page.locator('#paso-titulo')).toBeFocused();
      await revisar();
    }
  });
});
