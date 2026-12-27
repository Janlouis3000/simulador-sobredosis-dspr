// Simulador (build web; arbol.html es la misma página que index.html): accesibilidad con axe, teclado, foco, reinicio, idioma,
// movimiento reducido, política de seguridad (sin errores en la consola), iframe, menús, temporizador y explicaciones
// solo en el informe.
import { expect } from '@playwright/test';
import { entrar, focoEnTitulo, jugarHastaInforme, revisarAccesibilidad, teclado, test, vigilarConsola } from './util';

test('axe sin violaciones en menús, paso, práctica, demostración, conversación e informe', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await revisarAccesibilidad(page, 'menú');
  await page.getByRole('button', { name: 'Instrucciones' }).click();
  await revisarAccesibilidad(page, 'instrucciones');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Cómo hacer resucitación cardiopulmonar (CPR)' }).click();
  await revisarAccesibilidad(page, 'CPR');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Cómo usar la naloxona' }).click();
  await revisarAccesibilidad(page, 'cómo usar la naloxona: tríada');
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Siguiente' }).click();
  await revisarAccesibilidad(page, 'cómo usar la naloxona: último paso');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Jugar' }).click();
  await revisarAccesibilidad(page, 'pregunta del tutorial');
  await page.getByRole('button', { name: 'Ver el tutorial' }).click();
  await revisarAccesibilidad(page, 'tutorial');
  await page.getByRole('button', { name: 'Escoger escenario' }).click();
  await revisarAccesibilidad(page, 'escenarios');
  await page.getByRole('button', { name: /^Fentanilo/ }).click();
  await revisarAccesibilidad(page, 'perfil');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.locator('.escena3d canvas')).toBeVisible();
  await revisarAccesibilidad(page, 'aviso');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await page.getByRole('button', { name: /Echarle agua/ }).click();
  await revisarAccesibilidad(page, 'paso después de una decisión incorrecta');
  for (const n of [/frotarle el centro/, /^Verificar la respiración/, /^Continuar con los próximos pasos/]) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /^Llamar al 9-1-1 y poner/ }).click();
  // El personal del 9-1-1: título y pasos en orden.
  await expect(page.locator('.instrucciones-911 li')).toHaveCount(5);
  await revisarAccesibilidad(page, 'instrucciones del personal del 9-1-1');
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de darle la naloxona, ¿cómo pone usted a la persona?');
  await revisarAccesibilidad(page, 'vía aérea antes de la naloxona');
  await page.getByRole('button', { name: /inclinarle la cabeza/ }).click();
  // Caso 1 (árbol v2): respira muy lento; las respiraciones de rescate van antes de la naloxona.
  await expect(page.locator('#paso-titulo')).toHaveText('No despierta y respira muy lento o jadea. Antes de darle la naloxona, ¿qué hace usted?');
  await revisarAccesibilidad(page, 'respiraciones de rescate antes de la naloxona');
  await page.getByRole('button', { name: /^Dar respiraciones de rescate/ }).click();
  // Dentro del caso no hay instrucciones: los pasos de la naloxona solo están en la página principal.
  await expect(page.locator('.practica')).toBeVisible();
  await expect(page.getByRole('button', { name: /demostración/i })).toHaveCount(0);
  await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
  await revisarAccesibilidad(page, 'práctica de naloxona');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  // Hasta la conversación
  for (let i = 0; i < 60 && !(await page.locator('.dialogo').count()); i++) {
    const t = await page.locator('main button').allInnerTexts();
    const re = [/^Nada: viene/, /^Siguiente$/, /^Introducir/, /^Dar la naloxona$/, /otra dosis/, /inclinarle la cabeza/, /respiraciones de rescate/, /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarse a su lado/, /Seguir ayudándole/, /^Continuar$/, /^Continuar con los próximos pasos/, /^Ponerla de lado ahora/, /^Ponerla de lado de inmediato/, /^Explicarle con calma/]
      .find((r) => t.some((x) => r.test(x.trim())));
    if (!re) throw new Error(t.join(' / '));
    await page.locator('main button').filter({ hasText: re }).first().click();
  }
  await revisarAccesibilidad(page, 'conversación al despertar');
  await jugarHastaInforme(page);
  await revisarAccesibilidad(page, 'informe final');
  expect(errores).toEqual([]);
});

test('todo el caso 1 se puede hacer solo con teclado y el foco va al título de cada paso', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await teclado(page, /^Jugar$/);
  expect(await focoEnTitulo(page)).toBe('¿Desea ver el tutorial primero?');
  await teclado(page, /^Escoger escenario$/);
  expect(await focoEnTitulo(page)).toBe('Escenarios');
  await teclado(page, /^Fentanilo/);
  expect(await focoEnTitulo(page)).toBe('¿Cómo desea practicar?');
  await teclado(page, /^Comenzar$/);
  expect(await focoEnTitulo(page)).toBe('Antes de empezar');
  const PREF = [/^(Siguiente|Dar la naloxona|Usar un dispositivo nuevo|Seguir|Continuar)$/,
    /^Pulgar en el émbolo|^Nada: viene|^Introducir|Hablarle bajo|Eso que sientes|Te entiendo|Estás a salvo/,
    /otra dosis/, /inclinarle la cabeza/, /respiraciones de rescate/, /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarse a su lado/,
    /hasta que llegue la ambulancia/, /^Llamar al 9-1-1 y poner/, /frotarle el centro/, /^Verificar la respiración/, /Mirar rápido/, /Seguir ayudándole/,
    /^Continuar con los próximos pasos/, /^Ponerla de lado ahora/, /^Ponerla de lado de inmediato/, /^Explicarle con calma/];
  let titulos = 0;
  for (let i = 0; i < 90 && !(await page.locator('.informe').count()); i++) {
    const textos = (await page.locator('main button').allInnerTexts()).map((x) => x.trim());
    const re = PREF.find((r) => textos.some((x) => r.test(x)));
    if (!re) throw new Error(`Sin opción: ${textos.join(' / ')}`);
    const objetivo = textos.find((x) => re.test(x)) as string;
    await teclado(page, new RegExp(`^${objetivo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    const foco = await focoEnTitulo(page);
    if (!foco.startsWith('(foco')) titulos++;
    // El foco nunca se pierde en el cuerpo de la página.
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  }
  await expect(page.locator('.informe h2')).toBeFocused();
  expect(titulos).toBeGreaterThan(10);
  expect(errores).toEqual([]);
});

test('menú: tutorial (con los controles) y repaso de la naloxona vuelven al menú', async ({ page }) => {
  await page.goto('arbol.html');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await expect(page.locator('#pantalla-titulo')).toHaveText('Tutorial');
  await expect(page.locator('.tutorial li')).toHaveCount(5);
  await expect(page.locator('.tutorial')).toContainText('Tiene 15 minutos');
  await expect(page.locator('.control')).toHaveCount(3);
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Cómo usar la naloxona' }).click();
  // Los 7 pasos del folleto de la División: cada uno con su imagen, y las demás secciones.
  await expect(page.locator('#pantalla-titulo')).toBeFocused();
  await expect(page.getByText('Paso 1 de 7')).toBeVisible();
  // Paso 1: una foto por signo de la tríada y, aparte, la de la cianosis, con su nombre y su texto alternativo.
  await expect(page.locator('.fotos-triada figcaption')).toHaveText(['Pupilas contraídas o puntiformes', 'Depresión respiratoria', 'Pérdida de conciencia',
    'Otro signo: cianosis (piel y labios azules o violetas)']);
  for (const foto of await page.locator('.fotos-triada img').all()) {
    await expect(foto).toHaveAttribute('alt', /.{30,}/);
    await expect.poll(() => foto.evaluate((x) => (x as HTMLImageElement).naturalWidth)).toBe(960);
  }
  for (let i = 2; i <= 7; i++) {
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByText(`Paso ${i} de 7`)).toBeFocused();
    const img = page.locator('.demo img.ilustracion');
    await expect(img).toHaveAttribute('alt', /.{30,}/);
    await expect.poll(() => img.evaluate((x) => (x as HTMLImageElement).naturalWidth)).toBe(960);
  }
  await expect(page.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  await expect(page.locator('.folleto .panel')).toHaveCount(5);
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await expect(page.getByRole('button', { name: 'Jugar' })).toBeVisible();
  // Los cuatro escenarios con su miniatura; después de ver el tutorial ya no se pregunta por él.
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await page.getByRole('button', { name: 'Escoger escenario' }).click();
  await expect(page.locator('.escenario img')).toHaveCount(4);
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#pantalla-titulo')).toHaveText('Escenarios');
});

test('dentro del caso: solo el tiempo, sin íconos, costos, pistas, explicaciones ni resúmenes; todo sale en el informe', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html?calidad=baja');
  await entrar(page);
  await page.locator('.cargando-escena').waitFor({ state: 'detached', timeout: 30_000 });
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await page.getByRole('button', { name: /Echarle agua/ }).click();
  await expect(page.locator('.marca, .costo, .pista, .sim-arbol .feedback')).toHaveCount(0);
  await expect(page.locator('.estado')).toHaveText(/^Tiempo restante: 14:\d\dPausar$/);
  // La evaluación sigue en el mismo paso (sin orden fijo) y lo ya revisado deja de ofrecerse.
  await page.getByRole('button', { name: /frotarle el centro/ }).click();
  await expect(page.getByRole('button', { name: /frotarle el centro/ })).toHaveCount(0);
  await expect(page.locator('.observa')).toContainText('No responde a estímulos verbales ni táctiles');
  await page.getByRole('button', { name: /^Verificar la respiración/ }).click();
  await expect(page.locator('.observa')).toContainText(/Respira muy lento: \d+ respiraciones por minuto/);
  // Va directo a la próxima acción, sin resumen.
  await page.getByRole('button', { name: /^Continuar con los próximos pasos/ }).click();
  await expect(page.getByRole('button', { name: /^Llamar al 9-1-1 y poner/ })).toBeVisible();
  for (const n of [/^Llamar al 9-1-1 y poner/, 'Continuar', /inclinarle la cabeza/, /^Dar respiraciones de rescate/, /^Pulgar en el émbolo/, 'Siguiente', /^Nada: viene/, 'Siguiente', /^Introducir/, 'Dar la naloxona'])
    await page.getByRole('button', { name: n }).click();
  await page.waitForTimeout(5500); // la animación de la dosis termina y la cámara vuelve
  await jugarHastaInforme(page);
  await expect(page.locator('.decisiones')).toContainText('Echarle agua');
  await expect(page.locator('.decisiones')).toContainText(EXPLICACION);
  expect(errores).toEqual([]);
});

test('temporizador: baja solo, se pausa, una decisión lo sigue y reiniciar lo devuelve a 15 minutos', async ({ page }) => {
  await page.goto('arbol.html?calidad=baja');
  await entrar(page);
  const reloj = page.locator('.estado .reloj');
  await expect(reloj).toHaveText(/^14:5\d$/, { timeout: 4000 });
  await page.getByRole('button', { name: 'Pausar' }).click();
  await expect(page.locator('.estado')).toContainText('En pausa');
  const quieto = await reloj.textContent();
  await page.waitForTimeout(2200);
  await expect(reloj).toHaveText(quieto ?? '');
  await revisarAccesibilidad(page, 'temporizador en pausa');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.estado')).not.toContainText('En pausa');
  await expect(reloj).not.toHaveText(quieto ?? '');
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Reiniciar el caso' }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de empezar');
  await expect(reloj).toHaveText(/^(15:00|14:59)$/);
});

test('temporizador: al acabarse se puede añadir tiempo y el caso sigue donde estaba (WCAG 2.2.1)', async ({ page }) => {
  await page.goto('arbol.html?minutos=0.1&calidad=baja');
  await entrar(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Se terminó el tiempo', { timeout: 15_000 });
  await expect(page.locator('#paso-titulo')).toBeFocused();
  await expect(page.getByRole('button', { name: 'Pausar' })).toHaveCount(0);
  await revisarAccesibilidad(page, 'tiempo agotado');
  await page.getByRole('button', { name: 'Añadir 5 minutos' }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Esto es lo que usted encuentra');
  await expect(page.locator('.estado .reloj')).toHaveText(/^(5:00|05:00|0?4:5\d)$/);
});

test('idioma: siempre español de Puerto Rico, sin selector de idioma', async ({ page }) => {
  await page.goto('arbol.html?calidad=baja');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-PR');
  await expect(page.getByLabel('Idioma')).toHaveCount(0);
  await expect(page.locator('select')).toHaveCount(0);
  // Tampoco aparece más adelante en el flujo.
  await entrar(page);
  await expect(page.locator('select')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-PR');
});

test('movimiento reducido: sin transiciones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('arbol.html?calidad=baja');
  await entrar(page);
  const dur = await page.evaluate(() => getComputedStyle(document.querySelector('.btn') as Element).transitionDuration);
  expect(dur).toBe('0s');
});

test('se puede usar dentro de un iframe y avisa su altura a la página que lo contiene', async ({ page, baseURL }) => {
  const errores = vigilarConsola(page);
  // Página anfitriona de prueba (como la de otro sitio que incrusta el simulador), servida por la prueba.
  await page.route(`${baseURL}anfitrion-prueba.html`, (r) => r.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Anfitrión</title></head><body>
      <h1>Página de prueba</h1>
      <iframe src="arbol.html" title="Simulador de respuesta a sobredosis"
        sandbox="allow-scripts allow-same-origin allow-popups" style="width:900px;height:700px;border:0"></iframe>
      <script>window.alturas = []; addEventListener('message', (e) => { if (e.data && e.data.tipo === 'dspr-simulador-altura') alturas.push(e.data.altura); });</script>
      </body></html>`,
  }));
  await page.goto('anfitrion-prueba.html');
  const f = page.frameLocator('iframe');
  await entrar(f);
  await f.getByRole('button', { name: 'Continuar' }).click();
  await expect(f.locator('#paso-titulo')).toHaveText('Esto es lo que usted encuentra');
  await expect(f.locator('.escena3d canvas')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { alturas: number[] }).alturas.length)).toBeGreaterThan(0);
  expect(errores).toEqual([]);
});

// Jadea y tiene pulso después de la naloxona: respiraciones de rescate y, cuando respira por su cuenta, de lado (persona a cargo, 27
// de diciembre de 2026). Con las mejores respuestas solo pasa en el caso 3.
test('caso 3: después de la naloxona jadea y tiene pulso; respiraciones de rescate y después de lado', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('index.html?calidad=baja');
  await entrar(page, /^Xilazina/);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, /frotarle el centro/, /^Verificar la respiración/, /^Continuar con los próximos pasos/, /^Llamar al 9-1-1 y poner/, 'Continuar', /inclinarle la cabeza/, /^Dar respiraciones de rescate/,
    /^Pulgar en el émbolo/, 'Siguiente', /^Nada: viene/, 'Siguiente', /^Introducir/, 'Dar la naloxona'])
    await page.getByRole('button', { name: n }).click();
  const titulo = page.locator('#paso-titulo'), respirar = page.getByRole('button', { name: /^Dar respiraciones de rescate/ });
  await expect(titulo).toHaveText('Sigue sin despertar y jadea, pero tiene pulso. ¿Qué hace usted?');
  await expect(page.locator('.observa').first()).toContainText('Jadea de vez en cuando');
  await expect(page.locator('.observa').first()).toContainText('Tiene pulso');
  await revisarAccesibilidad(page, 'jadea y tiene pulso después de la naloxona');
  // De lado mientras jadea: no resuelve nada, se vuelve a preguntar.
  await page.getByRole('button', { name: /^Ponerla de lado, con/ }).click();
  await expect(page.getByRole('button', { name: /^Ponerla de lado, con/ })).toHaveCount(0);
  await expect(titulo).toContainText('jadea, pero tiene pulso');
  await respirar.click();
  await expect(titulo).toHaveText('Todavía no despierta. ¿Qué hace usted?');
  await page.getByRole('button', { name: /^Ponerla de lado, con/ }).click();
  await expect(titulo).toContainText('hay que esperar 3 minutos');
  await jugarHastaInforme(page);
  await expect(page.locator('.informe')).toContainText('Jadear no es respirar lo suficiente');
  expect(errores).toEqual([]);
});

test('inicio: la tríada lleva las fotos de "Cómo usar la naloxona", con su texto alternativo', async ({ page }) => {
  await page.goto('index.html');
  const fotos = page.locator('.triad img');
  await expect(fotos).toHaveCount(3);
  for (const f of await fotos.all()) {
    await expect(f).toHaveAttribute('alt', /\w{3,}/);
    await expect.poll(() => f.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(960);
  }
  await expect(page.locator('.triad svg')).toHaveCount(0);
});

// Práctica de la naloxona: solo se confirma lo escogido, el foco pasa al botón para seguir y la explicación sale en el informe.
const EXPLICACION = 'Así se sostiene: los dedos a cada lado de la boquilla y el pulgar listo para presionar.';
async function hastaPractica(page: import('@playwright/test').Page) {
  await page.goto('arbol.html?calidad=baja');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, /frotarle el centro/, /^Verificar la respiración/, /^Continuar con los próximos pasos/, /^Llamar al 9-1-1 y poner/, 'Continuar', /inclinarle la cabeza/, /^Dar respiraciones de rescate/])
    await page.getByRole('button', { name: n }).click();
}
test('práctica de naloxona: confirma lo escogido y deja la explicación para el informe', async ({ page }) => {
  const errores = vigilarConsola(page);
  await hastaPractica(page);
  await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
  await expect(page.getByText(EXPLICACION)).toHaveCount(0);
  await expect(page.locator('.elegiste')).toContainText('Opción escogida: Pulgar en el émbolo');
  await expect(page.getByRole('button', { name: 'Siguiente' })).toBeFocused();
  expect(errores).toEqual([]);
});

test('práctica de naloxona: un dispositivo perdido se ve y se usa otro', async ({ page }) => {
  await hastaPractica(page);
  await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: /^Probarlo apretándolo/ }).click();
  await expect(page.getByText('Cada dispositivo tiene una sola dosis. Al probarlo, se perdió.')).toHaveCount(0);
  await expect(page.locator('.elegiste .consecuencia')).toContainText('El spray se perdió en el aire');
  const nuevo = page.getByRole('button', { name: 'Usar un dispositivo nuevo' });
  await expect(nuevo).toBeFocused();
  await nuevo.click();
  await expect(page.locator('.practica')).toBeVisible();
});
// WCAG 1.4.11: el anillo de foco debe tener 3:1 contra el fondo que lo rodea (axe no lo revisa).
// Sobre la escena 3D se acepta el anillo doble (blanco por dentro, marino por fuera), que contrasta con cualquier fondo.
async function anillosDeFoco(page: import('@playwright/test').Page, veces: number): Promise<string[]> {
  const malos: string[] = [];
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  for (let i = 0; i < veces; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return null;
      const s = getComputedStyle(e);
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const L = (c: string) => { const [r, g, b] = rgb(c).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      let p: HTMLElement | null = e.parentElement; let fondo = 'rgb(255, 255, 255)';
      while (p) { const c = getComputedStyle(p).backgroundColor; const a = rgb(c)[3]; if (a === undefined || a > 0.5) { fondo = c; break; } p = p.parentElement; }
      const A = L(s.outlineColor), B = L(fondo);
      return { t: (e.innerText || e.tagName).trim().slice(0, 30), estilo: s.outlineStyle, ancho: parseFloat(s.outlineWidth), ratio: (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05),
        doble: !!e.closest('.escena3d, .stage') && s.boxShadow.includes('255, 255, 255') };
    });
    if (!r) break;
    if (r.estilo === 'none' || r.ancho < 2 || (r.ratio < 3 && !r.doble)) malos.push(`${r.t}: ${r.estilo} ${r.ancho}px, ${r.ratio.toFixed(2)}:1`);
  }
  return malos;
}

test('el anillo de foco se ve con 3:1 de contraste en el menú, en un paso y sobre la escena', async ({ page }) => {
  await page.goto('arbol.html?calidad=baja');
  expect(await anillosDeFoco(page, 12), 'menú').toEqual([]);
  await entrar(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  expect(await anillosDeFoco(page, 14), 'paso del caso y botones de cámara').toEqual([]);
});

test('inicio: tríada, avisos y sin enlace al simulador clásico (equipo de prevención, diciembre de 2026)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Tríada de sobredosis por opioides' })).toBeVisible();
  const menu = page.locator('.menu');
  for (const x of ['Pérdida de conciencia', 'Otros signos:', 'Centros para el Control y la Prevención de Enfermedades (CDC)',
    'Este simulador no sustituye el taller de administración de naloxona', 'Este simulador no pretende diagnosticar',
    'Ante cualquier emergencia llame al 9-1-1.']) await expect(menu).toContainText(x);
  await expect(menu).not.toContainText(/clásico|En una emergencia real/);
});

test('instrucciones: tiempo, signos y posibilidad de muerte, con los números del motor', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Instrucciones' }).click();
  await expect(page.locator('#pantalla-titulo')).toBeFocused();
  const p = page.locator('.instrucciones');
  await expect(p).toContainText('la ambulancia llega 8 minutos después de llamar al 9-1-1');
  await expect(p).toContainText('hasta 20 minutos simulados');
  await expect(p).toContainText('Tiene 15 minutos para completar el caso');
  await expect(p).toContainText('hay que esperar 3 minutos');
  // No dice cuánto tarda cada acción: daba pistas de la respuesta correcta.
  await expect(p.getByRole('table')).toHaveCount(0);
  await expect(p).toContainText('La persona puede morir.');
  await expect(p).not.toContainText(/[{}]/);
});

test('CPR: procedimiento completo en el menú, con sus fuentes', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Cómo hacer resucitación cardiopulmonar (CPR)' }).click();
  await expect(page.locator('.rcp-pasos > li')).toHaveCount(12);
  // El pulso se verifica antes de las compresiones (equipo de prevención, 23 de diciembre de 2026).
  await expect(page.locator('.rcp-pasos > li').nth(3)).toContainText('Si tiene pulso, no haga CPR');
  await expect(page.locator('.rcp-pasos')).toContainText('de 100 a 120 compresiones por minuto');
  await expect(page.locator('main')).not.toContainText(/PrimerosAuxilios|RCP/);
  await expect(page.getByRole('link', { name: /Cruz Roja/ })).toHaveAttribute('href', /^https:\/\/www\.redcross\.org\//);
});

test('caso 4: los pasos del CPR no salen dentro de la simulación; se abren desde el informe', async ({ page }) => {
  await page.goto('./?calidad=baja');
  await entrar(page, /^Adulto mayor/);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, /frotarle el centro/, /^Verificar la respiración/]) await page.getByRole('button', { name: n }).click();
  // No respira: antes de seguir hay que verificar el pulso. Sin pulso, CPR.
  await expect(page.locator('.observa')).toContainText('No respira: el abdomen y el pecho no suben ni bajan');
  await expect(page.locator('.observa')).not.toContainText('pulso');
  await expect(page.getByRole('button', { name: /^Continuar con los próximos pasos/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Verificar el pulso en el cuello/ }).click();
  await expect(page.locator('.observa')).toContainText('No tiene pulso');
  await revisarAccesibilidad(page, 'después de verificar el pulso');
  for (const n of [/^Continuar con los próximos pasos/, /\(CPR\) de inmediato/]) await page.getByRole('button', { name: n }).click();
  if (await page.getByRole('button', { name: 'Continuar' }).count()) await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#paso-titulo')).toBeVisible();
  await expect(page.locator('.rcp-pasos')).toHaveCount(0);
  await jugarHastaInforme(page);
  await page.getByRole('button', { name: 'Cómo hacer resucitación cardiopulmonar (CPR)' }).click();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page.locator('.informe h2').first()).toHaveText('Resultado de la intervención');
});
