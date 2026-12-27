// Tocar, leer y volver a entrar: un doble toque no decide dos veces, el tiempo no se pierde de vista, la letra grande cabe,
// salir a mitad del caso avisa y un modelo que no bajó se pide otra vez.
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { entrar, jugarHastaInforme, test, vigilarConsola } from './util';

const EVALUAR = [/frotarle el centro/, /^Verificar la respiración/, /^Mirarle los labios/, /mirarle las pupilas/];
/** Hasta "Mirar rápido", que abre los cuatro botones para evaluar. */
async function hastaMirar(page: Page) {
  await entrar(page);
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Continuar' }).click();
  return page.getByRole('button', { name: /Mirar rápido/ });
}
/** Los cuatro siguen ahí: cada uno desaparece al escogerlo, así que el segundo toque no escogió ninguno. */
async function ningunoEscogido(page: Page) {
  await expect(page.getByRole('button', { name: EVALUAR[0] })).toBeVisible();
  await page.waitForTimeout(600);
  for (const n of EVALUAR) await expect(page.getByRole('button', { name: n })).toHaveCount(1);
}

test('un doble clic toma una sola decisión, y los botones de avanzar la demostración sí se pueden oprimir seguido', async ({ page }) => {
  await page.goto('./?calidad=baja');
  await page.getByRole('button', { name: 'Cómo usar la naloxona' }).click();
  // Desde el paso 2: el primero lleva tres fotos y, al pasarlo, el botón cambia de lugar.
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.locator('.demo')).toContainText('Paso 2 de 7');
  await page.getByRole('button', { name: 'Siguiente' }).dblclick();
  await expect(page.locator('.demo')).toContainText('Paso 4 de 7');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await (await hastaMirar(page)).dblclick();
  await ningunoEscogido(page);
});

test.describe('con el dedo', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('un doble toque toma una sola decisión', async ({ page }) => {
    await page.goto('./?calidad=baja');
    const boton = await hastaMirar(page), c = (await boton.boundingBox())!;
    const x = c.x + c.width / 2, y = c.y + c.height / 2;
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x + 3, y - 2);
    await ningunoEscogido(page);
  });

  test('el tiempo y la escena siguen a la vista en cada paso', async ({ page }) => {
    await page.goto('./?calidad=baja');
    await entrar(page);
    const revisar = async (paso: string) => {
      if (await page.locator('.informe').count()) return;
      const tiempo = (await page.locator('.estado').boundingBox())!, escena = (await page.locator('.escena3d').boundingBox())!;
      expect(tiempo.y, `tiempo: ${paso}`).toBeGreaterThanOrEqual(-1);
      expect(escena.y, `escena debajo del tiempo: ${paso}`).toBeGreaterThanOrEqual(tiempo.y + tiempo.height - 1);
      expect(escena.y + escena.height, `queda sitio para las opciones: ${paso}`).toBeLessThan(844 / 2);
    };
    await jugarHastaInforme(page, revisar);
    await expect(page.locator('.informe')).toBeVisible();
  });
});

/** El título del paso se ve completo en la ventana, y no lo tapan el tiempo ni la escena, que quedan fijos arriba. */
async function tituloALaVista(page: Page, paso: string) {
  if (await page.locator('.informe').count() || await page.locator('.practica').count()) return; // la práctica tiene su propio título
  const seVe = await page.locator('#paso-titulo').evaluate((h) => {
    const c = h.getBoundingClientRect(), x = c.left + 12;
    return [c.top + 4, c.bottom - 4].every((y) => y > 0 && y < innerHeight && document.elementFromPoint(x, y)?.closest('#paso-titulo') === h);
  });
  expect(seVe, `título a la vista: ${paso}`).toBe(true);
}

for (const [nombre, width, height] of [['un teléfono bajo', 375, 553], ['un teléfono acostado', 667, 375], ['una ventana con mucho zoom', 320, 256]] as const) {
  test(`en ${nombre} (${width} × ${height}) el título de cada paso queda a la vista`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./?calidad=baja');
    await entrar(page);
    await jugarHastaInforme(page, (paso) => tituloALaVista(page, paso));
    await expect(page.locator('.informe')).toBeVisible();
  });
}

test('en pantalla completa, en el teléfono, la escena no tapa el paso; y reiniciar no confunde el botón', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./?calidad=baja');
  await (await hastaMirar(page)).click();
  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await expect(page.locator('.sim-arbol:fullscreen')).toHaveCount(1);
  for (const n of EVALUAR) { await page.getByRole('button', { name: n }).click(); await tituloALaVista(page, String(n)); }
  await page.getByRole('button', { name: 'Reiniciar el caso' }).click();
  await expect(page.getByRole('button', { name: 'Salir de pantalla completa' })).toBeVisible();
});

test('en un marco que crece con la página, la escena no cambia de tamaño y el paso queda a la vista', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.route(`${baseURL}anfitrion-crece.html`, (r) => r.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Anfitrión</title></head><body style="margin:0">
      <header style="height:220px">Otra página</header>
      <iframe src="arbol.html?calidad=baja" title="Simulador" sandbox="allow-scripts allow-same-origin allow-popups allow-modals" style="width:800px;height:720px;border:0"></iframe>
      <footer style="height:600px">Pie</footer>
      <script>addEventListener('message', (e) => { if (e.data && e.data.tipo === 'dspr-simulador-altura') document.querySelector('iframe').style.height = e.data.altura + 'px'; });</script>
      </body></html>`,
  }));
  await page.goto('anfitrion-crece.html');
  const f = page.frameLocator('iframe'), altos = new Set<number>();
  await entrar(f);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, ...EVALUAR]) {
    await f.getByRole('button', { name: n }).click();
    // En la ventana de afuera: ahí es donde mira la persona.
    await expect.poll(async () => { const c = await f.locator('#paso-titulo').boundingBox(); return c !== null && c.y >= 0 && c.y + c.height <= 768; }, { message: String(n) }).toBe(true);
    altos.add(Math.round((await f.locator('.escena3d').boundingBox())!.height));
  }
  expect([...altos]).toHaveLength(1);
});

test('si se acaba el tiempo en la práctica de la naloxona, al añadir más sigue donde estaba', async ({ page }) => {
  await page.clock.install();
  await page.goto('./?calidad=baja');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, /frotarle el centro/, /^Verificar la respiración/, /^Continuar con los próximos pasos/, /^Llamar al 9-1-1 y poner/, 'Continuar', /inclinarle la cabeza/, /^Dar respiraciones de rescate/])
    await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.locator('.practica h3')).toContainText('2 de');
  await page.clock.fastForward(16 * 60_000); // de un salto: cuadro por cuadro serían 16 minutos de escena
  await page.getByRole('button', { name: /^Añadir/ }).click();
  await expect(page.locator('.practica h3')).toContainText('2 de');
});

test('en una computadora baja (1366 × 641) el tiempo y la escena se ven completos en cada paso', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 641 });
  await page.goto('./?calidad=baja');
  await entrar(page);
  await jugarHastaInforme(page, async (paso) => {
    if (await page.locator('.informe').count()) return;
    await expect(page.locator('.estado'), paso).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.escena3d'), paso).toBeInViewport({ ratio: 0.99 });
  });
  await expect(page.locator('.informe')).toBeVisible();
});

test('con la letra del navegador al doble nada se sale de la pantalla del teléfono (WCAG 1.4.4 y 1.4.10)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Es el ajuste de tamaño de letra del navegador, no el zoom ni una regla de CSS.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
  const cabe = async (donde: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth), donde).toBeLessThanOrEqual(390);
  await page.goto('./?calidad=baja');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px');
  await cabe('inicio');
  for (const n of ['Instrucciones', 'Tutorial', 'Cómo usar la naloxona', 'Cómo hacer resucitación cardiopulmonar (CPR)']) {
    await page.getByRole('button', { name: n, exact: true }).click();
    await cabe(n);
    await page.getByRole('button', { name: 'Menú principal' }).first().click();
  }
  await page.getByRole('button', { name: 'Jugar' }).click();
  await page.getByRole('button', { name: /^Escoger escenario/ }).or(page.getByRole('button', { name: /^Fentanilo/ })).first().click();
  if (await page.getByRole('button', { name: /^Fentanilo/ }).count()) { await cabe('escenarios'); await page.getByRole('button', { name: /^Fentanilo/ }).click(); }
  await cabe('perfil');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await jugarHastaInforme(page, cabe);
  await cabe('informe');
});

test('recargar a mitad del caso avisa antes; en el menú y en el informe, no', async ({ page }) => {
  const avisos: string[] = [];
  page.on('dialog', (d) => { avisos.push(d.type()); void d.dismiss(); });
  await page.goto('./?calidad=baja');
  await (await hastaMirar(page)).click();
  await expect(page.getByRole('button', { name: EVALUAR[0] })).toBeVisible();
  await page.evaluate(() => { location.reload(); });
  await expect.poll(() => avisos).toEqual(['beforeunload']);
  // Se quedó: el caso sigue donde estaba.
  await expect(page.getByRole('button', { name: EVALUAR[0] })).toBeVisible();
  await jugarHastaInforme(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Jugar' })).toBeVisible();
  expect(avisos).toEqual(['beforeunload']);
});

test('un modelo que no bajó se pide otra vez al volver a entrar', async ({ page }) => {
  const errores = vigilarConsola(page), llegaron: string[] = [];
  await page.route('**/*.glb', (r) => r.abort());
  await page.goto('./?calidad=baja&persona=h1');
  await entrar(page);
  await expect(page.locator('.cargando-escena')).toHaveCount(0);
  await expect(page.locator('.escena3d canvas')).toBeVisible(); // con el respaldo
  await page.unroute('**/*.glb');
  page.on('response', (r) => { if (r.ok() && r.url().endsWith('.glb')) llegaron.push(r.url()); });
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Jugar' }).click();
  await page.getByRole('button', { name: /^Fentanilo/ }).click();
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect.poll(() => [/persona_h1/, /escenario_fentanilo/].map((n) => llegaron.some((u) => n.test(u)))).toEqual([true, true]);
  await expect(page.locator('.cargando-escena')).toHaveCount(0);
  expect(errores.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e))).toEqual([]);
});
