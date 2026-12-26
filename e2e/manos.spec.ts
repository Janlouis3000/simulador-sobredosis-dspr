// Las manos de quien ayuda (src/manos.js) al verificar el pulso, abrir las vías aéreas, dar respiraciones con mascarilla y poner a
// la persona de lado. Son un apoyo visual: con movimiento reducido, o si el modelo no carga, el caso sigue igual sin ellas.
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { entrar, jugarHastaInforme, test, vigilarConsola } from './util';

interface Manos { medida: boolean; acciones: string[]; visibles: string[] }
/** Lo que dice la escena (Scene3D.ayuda(), de solo lectura): si ya se midió a la persona, qué acción se ve y qué manos. */
const manos = (page: Page) => page.evaluate(async () => {
  const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /\/scene-[^/]*\.js$/.test(n));
  if (!url) return null;
  const modulo = (await import(url)) as Record<string, { ayuda?: () => Manos } | undefined>;
  return Object.values(modulo).find((x) => typeof x?.ayuda === 'function')?.ayuda?.() ?? null;
}) as Promise<Manos | null>;
const medida = (page: Page) => expect.poll(async () => (await manos(page))?.medida, { timeout: 30_000 }).toBe(true);
/** Hasta tener que verificar el pulso: el adulto mayor no respira. */
async function hastaElPulso(page: Page): Promise<void> {
  await entrar(page, /^Adulto mayor/);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, /frotarle el centro/, /^Verificar la respiración/]) await page.getByRole('button', { name: n }).click();
}
const accionDe = (texto: string) => (/inclinarle la cabeza/.test(texto) ? 'via' : /respiraciones de rescate/.test(texto) ? 'aire' : /^Ponerla de lado/.test(texto) ? 'lado' : null);

test('verificar el pulso: la mano llega al cuello y se retira antes del CPR', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('./?calidad=baja');
  await hastaElPulso(page);
  await medida(page);
  await page.getByRole('button', { name: /^Verificar el pulso en el cuello/ }).click();
  await expect.poll(async () => (await manos(page))?.visibles).toEqual(['izq']);
  expect((await manos(page))?.acciones).toEqual(['pulso']);
  for (const n of [/^Continuar con los próximos pasos/, /\(CPR\) de inmediato/]) await page.getByRole('button', { name: n }).click();
  await expect.poll(async () => (await manos(page))?.visibles).toEqual([]);
  await jugarHastaInforme(page);
  expect(errores).toEqual([]);
});

test('las dos manos acompañan al abrir las vías aéreas, en las respiraciones de rescate y al poner a la persona de lado', async ({ page }) => {
  const errores = vigilarConsola(page), vistas: string[] = [];
  await page.goto('./?calidad=baja');
  await entrar(page);
  await medida(page);
  await jugarHastaInforme(page, async (texto) => {
    const accion = accionDe(texto);
    if (!accion || vistas.includes(accion)) return;
    vistas.push(accion);
    // En las respiraciones se ve también la mascarilla, que trae la mano derecha.
    await expect.poll(async () => (await manos(page))?.visibles).toEqual(accion === 'aire' ? ['der', 'izq', 'mascarilla'] : ['der', 'izq']);
    expect((await manos(page))?.acciones).toEqual([accion]);
    await expect.poll(async () => (await manos(page))?.visibles).toEqual([]); // se van solas
  });
  expect(vistas).toEqual(['via', 'aire', 'lado']);
  expect(errores).toEqual([]);
});

test('con movimiento reducido no hay manos y el caso sigue igual', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errores = vigilarConsola(page);
  await page.goto('./?calidad=baja');
  await hastaElPulso(page);
  await medida(page);
  await page.getByRole('button', { name: /^Verificar el pulso en el cuello/ }).click();
  await expect(page.locator('.observa')).toContainText('No tiene pulso');
  await jugarHastaInforme(page, async () => { expect(await manos(page)).toMatchObject({ acciones: [], visibles: [] }); });
  await expect(page.locator('.informe')).toBeVisible();
  expect(errores).toEqual([]);
});

test('si el modelo de la mano no carga, el caso llega al informe sin ella', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.route('**/mano_ayuda*.glb', (r) => r.abort());
  await page.goto('./?calidad=baja');
  await entrar(page);
  await expect(page.locator('.cargando-escena')).toHaveCount(0, { timeout: 20_000 });
  await jugarHastaInforme(page, async () => { expect(await manos(page)).toEqual({ medida: false, acciones: [], visibles: [] }); });
  await expect(page.locator('.informe')).toBeVisible();
  // Solo se permiten los avisos de la descarga cancelada a propósito.
  expect(errores.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e))).toEqual([]);
});
