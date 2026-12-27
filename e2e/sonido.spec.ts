// Sonido de la escena (src/sonido.js): apagado al entrar, nada se crea ni se baja antes del toque, y se calla en la pausa, con la
// pestaña escondida y al salir del caso. Qué suena y cuándo lo prueban las de src/sonido.test.js.
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { entrar, jugarHastaInforme, revisarAccesibilidad, test, vigilarConsola } from './util';

interface Espia { contextos: AudioContext[]; medidor?: AnalyserNode }
/** Cuenta los AudioContext y pone un medidor delante de la bocina. */
async function espiar(page: Page): Promise<string[]> {
  const bajados: string[] = [];
  page.on('request', (q) => { if (/\.mp3/.test(q.url())) bajados.push(q.url()); });
  await page.addInitScript(() => {
    const e: Espia = { contextos: [] }, Original = window.AudioContext, conectar = AudioNode.prototype.connect;
    (window as unknown as { espia: Espia }).espia = e;
    window.AudioContext = class extends Original { constructor(o?: AudioContextOptions) { super(o); e.contextos.push(this); } };
    AudioNode.prototype.connect = function (this: AudioNode, ...a: unknown[]) {
      if (a[0] instanceof AudioDestinationNode && this.context instanceof Original) {
        e.medidor = this.context.createAnalyser(); e.medidor.fftSize = 32768;
        conectar.call(this, e.medidor);
      }
      return (conectar as (...x: unknown[]) => AudioNode).apply(this, a);
    } as typeof AudioNode.prototype.connect;
  });
  return bajados;
}
const estados = (page: Page) => page.evaluate(() => (window as unknown as { espia: Espia }).espia.contextos.map((c) => c.state));
/** Volumen medio de los últimos dos tercios de segundo que salieron. */
const volumen = (page: Page) => page.evaluate(() => {
  const m = (window as unknown as { espia: Espia }).espia.medidor;
  if (!m) return 0;
  const x = new Float32Array(m.fftSize); m.getFloatTimeDomainData(x);
  return Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
});
const activar = (page: Page) => page.getByRole('button', { name: 'Activar el sonido' });
const silenciar = (page: Page) => page.getByRole('button', { name: 'Silenciar el sonido' });

test('apagado al entrar: no se crea ni se baja nada hasta tocar el botón', async ({ page }) => {
  const errores = vigilarConsola(page), bajados = await espiar(page);
  await page.goto('arbol.html?persona=h1&calidad=baja');
  await entrar(page);
  await page.locator('.cargando-escena').waitFor({ state: 'detached', timeout: 30_000 });
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(activar(page)).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Volumen del sonido' })).toHaveCount(0);
  expect(await estados(page)).toEqual([]);
  expect(bajados).toEqual([]);

  // Con el teclado: se activa, el foco se queda en el botón y el volumen es lo próximo.
  await activar(page).focus();
  await page.keyboard.press('Enter');
  await expect(silenciar(page)).toBeFocused();
  await expect.poll(() => estados(page)).toEqual(['running']);
  await expect.poll(() => volumen(page)).toBeGreaterThan(0.0005);
  expect(bajados.length).toBeGreaterThan(0);
  await page.keyboard.press('Tab');
  const control = page.getByRole('slider', { name: 'Volumen del sonido' });
  await expect(control).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(control).toHaveAttribute('aria-valuetext', '75 %');
  await page.keyboard.press('Home');
  await expect.poll(() => volumen(page)).toBeLessThan(0.0001);
  await page.keyboard.press('End');
  await expect.poll(() => volumen(page)).toBeGreaterThan(0.0005);
  await revisarAccesibilidad(page, 'control de sonido');

  await silenciar(page).click();
  await expect.poll(() => estados(page)).toEqual(['closed']);
  await expect(activar(page)).toBeVisible();
  expect(errores).toEqual([]);
});

test('se calla en la pausa, con la pestaña escondida y al salir del caso', async ({ page }) => {
  const errores = vigilarConsola(page);
  await espiar(page);
  await page.goto('arbol.html?persona=a1&calidad=baja');
  await entrar(page, /^Pastilla/);
  await activar(page).click();
  await expect.poll(() => estados(page)).toEqual(['running']);
  await page.getByRole('button', { name: 'Pausar' }).click();
  await expect.poll(() => estados(page)).toEqual(['suspended']);
  await page.getByRole('button', { name: 'Reanudar' }).click();
  await expect.poll(() => estados(page)).toEqual(['running']);

  const esconder = (si: boolean) => page.evaluate((x) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => x });
    document.dispatchEvent(new Event('visibilitychange'));
  }, si);
  await esconder(true);
  await expect.poll(() => estados(page)).toEqual(['suspended']);
  await esconder(false);
  await expect.poll(() => estados(page)).toEqual(['running']);

  // Reiniciar el caso también lo apaga: cada caso empieza sin sonido.
  await page.getByRole('button', { name: 'Reiniciar' }).click();
  await expect.poll(() => estados(page)).toEqual(['closed']);
  await activar(page).click();
  await expect.poll(() => estados(page)).toEqual(['closed', 'running']);
  await page.getByRole('button', { name: /menú/i }).last().click();
  await expect.poll(() => estados(page)).toEqual(['closed', 'closed']);
  expect(errores).toEqual([]);
});

test('si los archivos no llegan, la simulación sigue igual', async ({ page }) => {
  await page.route(/\.mp3/, (r) => r.abort());
  await espiar(page);
  const caidas: string[] = [];
  page.on('pageerror', (e) => caidas.push(e.message));
  await page.goto('arbol.html?persona=h1&calidad=baja');
  await entrar(page);
  await activar(page).click();
  await expect.poll(() => estados(page)).toEqual(['running']);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#paso-titulo')).toBeVisible();
  await expect(page.locator('.escena3d canvas')).toBeVisible();
  expect(caidas).toEqual([]);
});

for (const [caso, persona] of [['Fentanilo', 'h1'], ['Pastilla', 'a1'], ['ilazina', 'c1'], ['Adulto mayor', 'v1']] as const) {
  test(`caso completo con sonido, sin errores: ${caso}`, async ({ page }, info) => {
    const errores = vigilarConsola(page);
    await espiar(page);
    // Qué archivo sonó: se reconoce por lo que dura.
    await page.addInitScript(() => {
      const w = window as unknown as { sono: number[] }, empezar = AudioBufferSourceNode.prototype.start;
      w.sono = [];
      AudioBufferSourceNode.prototype.start = function (...a: Parameters<typeof empezar>) {
        if (this.buffer && !this.loop) w.sono.push(Math.round(this.buffer.duration * 100) / 100);
        return empezar.apply(this, a);
      };
    });
    await page.goto(`arbol.html?calidad=baja&persona=${persona}`);
    await entrar(page, new RegExp(caso));
    await page.locator('.cargando-escena').waitFor({ state: 'detached', timeout: 30_000 });
    await activar(page).click();
    await expect.poll(() => estados(page)).toEqual(['running']);
    await jugarHastaInforme(page, async (texto) => {
      // Un momento para ver y oír lo que dura: la naloxona, el CPR y las respiraciones de rescate.
      if (/^Dar la naloxona|resucitación|respiraciones de rescate/.test(texto)) await page.waitForTimeout(3500);
    });
    await expect.poll(() => estados(page)).toEqual(['closed']); // en el informe ya no suena nada
    info.annotations.push({ type: 'sonaron', description: JSON.stringify(await page.evaluate(() => (window as unknown as { sono: number[] }).sono)) });
    expect(errores).toEqual([]);
  });
}

test.describe('teléfono', () => {
  test.use({ viewport: { width: 400, height: 800 }, hasTouch: true });
  test('el control cabe a 400 px y funciona con movimiento reducido', async ({ page }) => {
    const errores = vigilarConsola(page);
    await espiar(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('arbol.html?persona=c1&calidad=baja');
    await entrar(page, /ilazina/);
    await activar(page).click();
    await expect.poll(() => estados(page)).toEqual(['running']);
    await expect.poll(() => volumen(page)).toBeGreaterThan(0.0005);
    for (const x of [silenciar(page), page.getByRole('slider', { name: 'Volumen del sonido' })]) {
      const c = (await x.boundingBox())!;
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(400);
      expect(c.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400);
    expect(errores).toEqual([]);
  });
});

test.describe('teléfono acostado', () => {
  for (const [width, height] of [[844, 390], [667, 375]] as const) {
    test.describe(`${width} × ${height}`, () => {
      test.use({ viewport: { width, height }, hasTouch: true });
      test('el control queda a la vista, sobre la escena', async ({ page }) => {
        await page.goto('arbol.html?persona=c1&calidad=baja');
        await entrar(page, /ilazina/);
        await page.locator('.cargando-escena').waitFor({ state: 'detached', timeout: 30_000 });
        await page.getByRole('button', { name: 'Continuar' }).click();
        await activar(page).click();
        const escena = (await page.locator('.escena3d').boundingBox())!;
        for (const x of [silenciar(page), page.getByRole('slider', { name: 'Volumen del sonido' })]) {
          await expect(x).toBeInViewport({ ratio: 1 });
          const c = (await x.boundingBox())!;
          expect(c.x).toBeGreaterThanOrEqual(escena.x);
          expect(c.y + c.height).toBeLessThanOrEqual(escena.y + escena.height);
          expect(c.x + c.width).toBeLessThanOrEqual(escena.x + escena.width);
        }
        await page.screenshot({ path: `test-results/acostado-${width}.png` });
      });
    });
  }
});
