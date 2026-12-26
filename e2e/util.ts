// Utilidades de las pruebas de interfaz.
import AxeBuilder from '@axe-core/playwright';
import { expect, test as base } from '@playwright/test';
import type { FrameLocator, Page, Request } from '@playwright/test';

// Las pruebas que no miran la imagen abren la página con ?calidad=baja: con tres navegadores a la vez en calidad alta, la
// batería tardaba el doble. Las de la cámara, la carga, el teclado y el teléfono usan la calidad normal.

// Las letras vienen de Google Fonts. Se bajan una vez por proceso, con 8 segundos como mucho, y todas las pruebas usan esa
// copia; si no llegan, se prueba con las letras del equipo. Con la red inestable, la página tardaba en terminar de cargar y las
// pruebas fallaban por eso y no por el simulador.
const letras = new Map<string, Promise<{ body: Buffer; contentType: string }>>();
function letra(q: Request) {
  const url = q.url(), ya = letras.get(url);
  if (ya) return ya;
  const nueva = fetch(url, { headers: { 'user-agent': q.headers()['user-agent'] ?? '' }, signal: AbortSignal.timeout(8000) })
    .then(async (r) => ({ body: r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.from(''), contentType: r.headers.get('content-type') ?? 'text/css' }))
    .catch(() => ({ body: Buffer.from(''), contentType: 'text/css' }));
  letras.set(url, nueva);
  return nueva;
}

/** El `test` de Playwright, con las letras ya resueltas. */
export const test = base.extend<{ letras: void }>({
  letras: [async ({ context }, usar) => {
    await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, async (r) => {
      const l = await letra(r.request());
      await r.fulfill({ ...l, headers: { 'access-control-allow-origin': '*' } }).catch(() => undefined); // la prueba ya terminó
    });
    await usar();
  }, { auto: true }],
});

/** Del menú a la simulación: Jugar → Escoger escenario → tarjeta del caso → (perfil) → Comenzar. */
export async function entrar(raiz: Page | FrameLocator, caso: RegExp = /^Fentanilo/, perfil?: RegExp): Promise<void> {
  await raiz.getByRole('button', { name: 'Jugar' }).click();
  await raiz.getByRole('button', { name: 'Escoger escenario' }).click();
  await raiz.getByRole('button', { name: caso }).click();
  if (perfil) await raiz.getByLabel(perfil).check();
  await raiz.getByRole('button', { name: 'Comenzar' }).click();
}

/** Errores de la consola (incluidas violaciones de la política de seguridad). */
export function vigilarConsola(page: Page): string[] {
  const errores: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errores.push(`${m.text()} ${m.location().url}`); });
  page.on('pageerror', (e) => errores.push(e.message));
  return errores;
}

/** axe-core con las reglas de WCAG 2.0, 2.1 y 2.2, niveles A y AA. */
export async function revisarAccesibilidad(page: Page, donde: string): Promise<void> {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const resumen = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
  expect(resumen, `axe en ${donde}`).toEqual([]);
}

/** Solo con teclado: Tab hasta el botón (o control) cuyo texto coincida y Enter (o Espacio en radios). */
export async function teclado(page: Page, texto: RegExp, max = 60): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const enfocado = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e) return { texto: '', tipo: '' };
      const label = e.closest('label');
      return { texto: (label?.innerText ?? e.innerText ?? '').trim(), tipo: (e as HTMLInputElement).type ?? e.tagName };
    });
    if (texto.test(enfocado.texto)) {
      await page.keyboard.press(enfocado.tipo === 'radio' || enfocado.tipo === 'checkbox' ? 'Space' : 'Enter');
      return;
    }
  }
  throw new Error(`No se llegó con Tab a: ${texto}`);
}

/** El foco quedó en el título del paso (lo anuncia el lector de pantalla). */
export async function focoEnTitulo(page: Page): Promise<string> {
  return page.evaluate(() => {
    const e = document.activeElement;
    return e && /^H[1-4]$/.test(e.tagName) ? (e.textContent ?? '') : `(foco en ${e?.tagName})`;
  });
}

/** Juega con clics hasta el informe, escogiendo las respuestas correctas. `tras`: qué revisar después de cada clic. */
export async function jugarHastaInforme(page: Page, tras?: (texto: string) => Promise<void>): Promise<void> {
  const PREF = [/otra dosis/, /^Empezar la resucitación/, /\(CPR\) de inmediato/, /inclinarle la cabeza/, /respiraciones de rescate/, /Mantenerle la barbilla/,
    /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarse a su lado/, /hasta que llegue la ambulancia/, /^Llamar al 9-1-1 y poner/, /^Llamar al 9-1-1 en altavoz$/,
    /frotarle el centro/, /^Verificar la respiración/, /^Verificar el pulso/, /Mirar rápido/, /Seguir ayudándole/, /naloxona rápido/,
    // Caso 1 (árbol v2): evaluación libre, señales de vómito y transporte.
    /^Continuar con los próximos pasos/, /^Ponerla de lado ahora/, /^Ponerla de lado de inmediato/, /^Explicarle con calma/];
  const BUENAS = /^Pulgar en el émbolo|^Nada: viene|^Introducir|Hablarle bajo|Eso que sientes|Te entiendo|Don Ramón, mire|Eso es por el medicamento|No es molestia|Estás a salvo|Es normal sentirse/;
  for (let i = 0; i < 80; i++) {
    if (await page.locator('.informe').count()) return;
    const botones = page.locator('main button');
    const textos = await botones.allInnerTexts();
    const pick = (re: RegExp) => textos.findIndex((t) => re.test(t.trim()));
    let k = pick(/^(Siguiente|Dar la naloxona|Usar un dispositivo nuevo|Seguir|Continuar)$/);
    if (k < 0) k = pick(BUENAS);
    if (k < 0) for (const re of PREF) { k = pick(re); if (k >= 0) break; }
    if (k < 0) throw new Error(`Sin opción conocida: ${textos.join(' / ')}`);
    await botones.nth(k).click();
    await tras?.((textos[k] ?? '').trim());
  }
  throw new Error('No llegó al informe');
}
