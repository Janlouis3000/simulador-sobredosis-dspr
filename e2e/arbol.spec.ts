// Simulador (build web; arbol.html es la misma página que index.html): accesibilidad con axe, teclado, foco, reinicio, idioma,
// movimiento reducido, política de seguridad (sin errores en la consola), iframe, menús, iconos sobre la escena 3D
// y modo sin guía.
import { expect, test } from '@playwright/test';
import { entrar, focoEnTitulo, jugarHastaInforme, revisarAccesibilidad, teclado, vigilarConsola } from './util';

test('axe sin violaciones en menús, paso, resumen, demostración, práctica, conversación e informe', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await revisarAccesibilidad(page, 'menú');
  await page.getByRole('button', { name: 'Controles' }).click();
  await revisarAccesibilidad(page, 'controles');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Instrucciones' }).click();
  await revisarAccesibilidad(page, 'instrucciones');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Cómo hacer RCP' }).click();
  await revisarAccesibilidad(page, 'RCP');
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Jugar' }).click();
  await revisarAccesibilidad(page, 'pregunta del tutorial');
  await page.getByRole('button', { name: 'Ver el tutorial' }).click();
  await revisarAccesibilidad(page, 'tutorial');
  await page.getByRole('button', { name: 'Escoger escenario' }).click();
  await revisarAccesibilidad(page, 'escenarios');
  await page.getByRole('button', { name: /^Fentanilo/ }).click();
  await revisarAccesibilidad(page, 'modo y perfil');
  await page.getByRole('button', { name: 'Comenzar' }).click();
  await expect(page.locator('.escena3d canvas')).toBeVisible();
  await revisarAccesibilidad(page, 'aviso');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await page.getByRole('button', { name: /Echarle agua/ }).click();
  await revisarAccesibilidad(page, 'decisión incorrecta con su explicación y los iconos de la escena');
  for (const n of [/frotarle el centro/, /mirar el pecho/, /^Ya se sabe si responde/]) await page.getByRole('button', { name: n }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Resumen: Evaluación');
  await revisarAccesibilidad(page, 'resumen de la fase');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: /^Llamar al 9-1-1 y poner/ }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de darle la naloxona, ¿cómo pone usted a la persona?');
  await revisarAccesibilidad(page, 'vía aérea antes de la naloxona');
  await page.getByRole('button', { name: /inclinarle la cabeza/ }).click();
  // Caso 1 (árbol v2): respira muy lento; las respiraciones de rescate van antes de la naloxona.
  await expect(page.locator('#paso-titulo')).toHaveText('No despierta y respira muy lento. Antes de darle la naloxona, ¿qué hace usted?');
  await revisarAccesibilidad(page, 'respiraciones de rescate antes de la naloxona');
  await page.getByRole('button', { name: /^Dar respiraciones de rescate/ }).click();
  await revisarAccesibilidad(page, 'demostración de naloxona');
  await page.getByRole('button', { name: 'Omitir demostración' }).click();
  await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
  await revisarAccesibilidad(page, 'práctica de naloxona');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  // Hasta la conversación
  for (let i = 0; i < 60 && !(await page.locator('.dialogo').count()); i++) {
    const t = await page.locator('main button').allInnerTexts();
    const re = [/^Nada: viene/, /^Siguiente$/, /^Introducir/, /^Dar la naloxona$/, /otra dosis/, /inclinarle la cabeza/, /respiraciones de rescate/, /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarse a su lado/, /Seguir ayudándole/, /^Continuar$/, /^Ya se sabe si responde/, /^Ponerla de lado ahora/, /^Ponerla de lado de inmediato/, /^Explicarle con calma/]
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
  expect(await focoEnTitulo(page)).toBe('Escoja el modo');
  await teclado(page, /^Comenzar$/);
  expect(await focoEnTitulo(page)).toBe('Antes de empezar');
  const PREF = [/^Omitir demostración$/, /^(Siguiente|Dar la naloxona|Usar un dispositivo nuevo|Seguir|Continuar)$/,
    /^Pulgar en el émbolo|^Nada: viene|^Introducir|Hablarle bajo|Eso que sientes|Te entiendo|Estás a salvo/,
    /otra dosis/, /inclinarle la cabeza/, /respiraciones de rescate/, /^Ponerla de lado, con/, /limpiarle la boca/, /^Quedarse a su lado/,
    /hasta que llegue la ambulancia/, /^Llamar al 9-1-1 y poner/, /frotarle el centro/, /mirar el pecho/, /Mirar rápido/, /Seguir ayudándole/,
    /^Ya se sabe si responde/, /^Ponerla de lado ahora/, /^Ponerla de lado de inmediato/, /^Explicarle con calma/];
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

test('menú: tutorial, controles y repaso de la naloxona vuelven al menú', async ({ page }) => {
  await page.goto('arbol.html');
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await expect(page.locator('#pantalla-titulo')).toHaveText('Tutorial');
  await expect(page.locator('.tutorial li')).toHaveCount(5);
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Cómo usar la naloxona' }).click();
  await expect(page.getByText('Paso 1 de 10')).toBeVisible();
  await page.getByRole('button', { name: 'Omitir demostración' }).click();
  await expect(page.getByRole('button', { name: 'Jugar' })).toBeVisible();
  // Los cuatro escenarios con su miniatura; después de ver el tutorial ya no se pregunta por él.
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await page.getByRole('button', { name: 'Escoger escenario' }).click();
  await expect(page.locator('.escenario img')).toHaveCount(4);
  await page.getByRole('button', { name: 'Menú principal' }).click();
  await page.getByRole('button', { name: 'Jugar' }).click();
  await expect(page.locator('#pantalla-titulo')).toHaveText('Escenarios');
});

test('escena 3D: los iconos sobre la persona escogen la opción y la naloxona se ve', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  // Caso 1 (árbol v2): seis opciones con icono (respuesta, respiración, color, pupilas y los dos mitos); el de la mano
  // en el pecho es "llamarla fuerte y frotarle el pecho".
  // Los iconos salen cuando la escena 3D termina de cargar (three.js y los modelos del caso): con todas las pruebas
  // corriendo a la vez puede tardar más que los 5 s de espera normales.
  await expect(page.locator('.marca')).toHaveCount(6, { timeout: 20_000 });
  const mano = page.locator('.marca[data-etiqueta^="Llamar a la persona fuerte"]');
  await expect(mano).toBeVisible();
  // Los iconos no se enciman: quedan dentro de la escena y separados entre sí.
  const cajas = await page.locator('.marca').evaluateAll((ms) => ms.map((m) => { const r = m.getBoundingClientRect(); return { x: r.x, y: r.y }; }));
  for (let a = 0; a < cajas.length; a++) for (let b = a + 1; b < cajas.length; b++) {
    const p = cajas[a] as { x: number; y: number }, q = cajas[b] as { x: number; y: number };
    expect(Math.abs(p.x - q.x) >= 44 || Math.abs(p.y - q.y) >= 44, 'iconos separados').toBe(true);
  }
  await mano.click();
  // La evaluación sigue en el mismo paso (sin orden fijo) y lo ya revisado deja de ofrecerse.
  await expect(page.locator('#paso-titulo')).toHaveText('La persona está en el piso y no se mueve. ¿Qué revisa usted? Puede hacerlo en el orden que quiera.');
  await expect(page.locator('.marca')).toHaveCount(5);
  // Los iconos repiten la lista: no entran en el orden de Tab ni los anuncia el lector de pantalla.
  expect(await page.locator('.marca').evaluateAll((ms) => ms.every((m) => m.getAttribute('aria-hidden') === 'true' && (m as HTMLElement).tabIndex === -1))).toBe(true);
  await page.getByRole('button', { name: /mirar el pecho/ }).click();
  for (const n of [/^Ya se sabe si responde/, 'Continuar', /^Llamar al 9-1-1 y poner/, 'Continuar', /inclinarle la cabeza/, /^Dar respiraciones de rescate/, 'Omitir demostración', /^Pulgar en el émbolo/, 'Siguiente', /^Nada: viene/, 'Siguiente', /^Introducir/, 'Dar la naloxona'])
    await page.getByRole('button', { name: n }).click();
  await expect(page.locator('.estado')).toContainText('Quedan 1 de 2 dispositivos');
  await page.waitForTimeout(5500); // la animación de la dosis termina y la cámara vuelve
  expect(errores).toEqual([]);
});

test('modo sin guía: sin pistas ni explicación inmediata; llegan en el resumen de la fase', async ({ page }) => {
  await page.goto('arbol.html');
  await entrar(page, /^Fentanilo/, /Modo sin guía/);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await expect(page.locator('.pista')).toHaveCount(0);
  await page.getByRole('button', { name: /Echarle agua/ }).click();
  await expect(page.locator('.ultimo .feedback')).toHaveCount(0);
  for (const n of [/frotarle el centro/, /mirar el pecho/, /^Ya se sabe si responde/]) await page.getByRole('button', { name: n }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Resumen: Evaluación');
  await expect(page.locator('.paso .checklist li')).toHaveCount(5);
  await expect(page.locator('.paso .checklist .mark.no')).toHaveCount(1);
});

test('modo guiado: da una pista y explica cada decisión', async ({ page }) => {
  await page.goto('arbol.html');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await expect(page.locator('.pista')).toContainText('Lo esencial es saber si responde y si respira normalmente');
  await expect(page.locator('.ultimo .feedback')).toContainText('Decisión tomada');
});

test('reiniciar el caso vuelve al principio con el tiempo en cero', async ({ page }) => {
  await page.goto('arbol.html');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await page.getByRole('button', { name: /Dejar que "duerma la nota"/ }).click();
  await expect(page.locator('.estado')).not.toContainText('Tiempo: 00:00');
  await page.getByRole('button', { name: 'Reiniciar el caso' }).click();
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de empezar');
  await expect(page.locator('.estado')).toContainText('Tiempo: 00:00');
});

test('idioma: siempre español de Puerto Rico, sin selector de idioma', async ({ page }) => {
  await page.goto('arbol.html');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-PR');
  await expect(page.getByLabel('Idioma')).toHaveCount(0);
  await expect(page.locator('select')).toHaveCount(0);
  // Tampoco aparece más adelante en el flujo.
  await entrar(page);
  await expect(page.locator('select')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-PR');
});

test('movimiento reducido: sin transiciones ni iconos que laten', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('arbol.html');
  await entrar(page);
  const dur = await page.evaluate(() => getComputedStyle(document.querySelector('.btn') as Element).transitionDuration);
  expect(dur).toBe('0s');
  for (const n of ['Continuar', 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /Mirar rápido/ }).click();
  await expect(page.locator('.marca').first()).toBeVisible();
  expect(await page.locator('.marca').first().evaluate((m) => getComputedStyle(m).animationName)).toBe('none');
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

// Práctica de la naloxona: la misma pregunta en los dos modos. Guiado: la explicación sale enseguida. Sin guía: solo se
// confirma lo escogido, el foco pasa al botón para seguir y la explicación llega en el resumen de la fase.
const EXPLICACION = 'Así se sostiene: los dedos a cada lado de la boquilla y el pulgar listo para presionar.';
async function hastaPractica(page: import('@playwright/test').Page, modo: RegExp) {
  await page.goto('arbol.html');
  await entrar(page, /^Fentanilo/, modo);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, /frotarle el centro/, /mirar el pecho/, /^Ya se sabe si responde/, 'Continuar', /^Llamar al 9-1-1 y poner/, 'Continuar', /inclinarle la cabeza/, /^Dar respiraciones de rescate/, 'Omitir demostración'])
    await page.getByRole('button', { name: n }).click();
}
for (const [modo, etiqueta] of [['guiado', /Modo guiado/], ['sin guía', /Modo sin guía/]] as const) {
  test(`práctica de naloxona, modo ${modo}: cuándo aparece la explicación`, async ({ page }) => {
    const errores = vigilarConsola(page);
    await hastaPractica(page, etiqueta);
    await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
    if (modo === 'guiado') {
      await expect(page.locator('.practica .feedback')).toHaveText(EXPLICACION);
      await expect(page.locator('.practica .feedback')).toBeFocused();
    } else {
      await expect(page.getByText(EXPLICACION)).toHaveCount(0);
      await expect(page.locator('.practica .feedback')).toHaveCount(0);
      await expect(page.locator('.elegiste')).toContainText('Opción escogida: Pulgar en el émbolo');
      await expect(page.getByRole('button', { name: 'Siguiente' })).toBeFocused();
    }
    for (const n of ['Siguiente', /^Nada: viene/, 'Siguiente', /^Introducir/, 'Dar la naloxona']) await page.getByRole('button', { name: n }).click();
    // Al pasar a la fase de apoyo sale el resumen de "Pedir ayuda y naloxona", con la explicación guardada.
    await expect(page.locator('#paso-titulo')).toHaveText('Resumen: Pedir ayuda y naloxona');
    await expect(page.locator('.paso .checklist')).toContainText(EXPLICACION);
    await expect(page.locator('.paso .checklist')).toContainText('Poner a la persona boca arriba');
    expect(errores).toEqual([]);
  });
}

test('práctica de naloxona, modo sin guía: un dispositivo perdido se ve y el conteo baja', async ({ page }) => {
  await hastaPractica(page, /Modo sin guía/);
  await page.getByRole('button', { name: /^Pulgar en el émbolo/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: /^Probarlo apretándolo/ }).click();
  await expect(page.getByText('Cada dispositivo tiene una sola dosis. Al probarlo, se perdió.')).toHaveCount(0);
  await expect(page.locator('.elegiste .consecuencia')).toContainText('El spray se perdió en el aire');
  const nuevo = page.getByRole('button', { name: 'Usar un dispositivo nuevo' });
  await expect(nuevo).toBeFocused();
  await nuevo.click();
  await expect(page.locator('.estado')).toContainText('Quedan 1 de 2');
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
  await page.goto('arbol.html');
  expect(await anillosDeFoco(page, 12), 'menú').toEqual([]);
  await entrar(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  expect(await anillosDeFoco(page, 14), 'paso del caso y botones de cámara').toEqual([]);
});

test('caso 1 (árbol v2): cada opción dice su tiempo ("−10 s") y la ambulancia, los minutos que faltan', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html');
  await entrar(page);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/]) await page.getByRole('button', { name: n }).click();
  const frotar = page.getByRole('button', { name: /frotarle el centro/ });
  await expect(frotar.locator('.costo')).toHaveText('−10 s');
  // El lector de pantalla oye el nombre de la opción y, como descripción, el tiempo (sin repetirlo en el nombre).
  await expect(frotar).toHaveAccessibleName(/^Llamar a la persona fuerte/);
  await expect(frotar).toHaveAccessibleDescription('Esta acción consume −10 s. Todavía nadie ha llamado al 9-1-1.');
  await expect(page.locator('.estado')).toContainText('Ambulancia: Sin llamar');
  for (const n of [/frotarle el centro/, /mirar el pecho/, /^Ya se sabe si responde/, 'Continuar']) await page.getByRole('button', { name: n }).click();
  await page.getByRole('button', { name: /^Llamar al 9-1-1 y poner/ }).click();
  await expect(page.locator('.estado')).toContainText(/Ambulancia: Aproximadamente \d+ min restantes/);
  // Los textos del v1 con "(1 min)" no lo repiten: el tiempo va en su etiqueta.
  await expect(page.locator('main button', { hasText: /\(\d+ min\)/ })).toHaveCount(0);
  expect(errores).toEqual([]);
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
  await expect(p).toContainText('La ambulancia llega 8 minutos simulados después de llamar al 9-1-1');
  await expect(p).toContainText('hasta 20 minutos simulados');
  await expect(p).toContainText('hay que esperar 3 minutos');
  await expect(p.getByRole('row', { name: /^Administrar la naloxona/ })).toContainText('15 s');
  await expect(p).toContainText('La persona puede morir.');
  await expect(p).not.toContainText(/[{}]/);
});

test('RCP: procedimiento completo en el menú, con sus fuentes', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Cómo hacer RCP' }).click();
  await expect(page.locator('.rcp-pasos > li')).toHaveCount(11);
  await expect(page.locator('.rcp-pasos')).toContainText('de 100 a 120 compresiones por minuto');
  await expect(page.getByRole('link', { name: /Cruz Roja/ })).toHaveAttribute('href', /^https:\/\/www\.redcross\.org\//);
});

test('caso 4, modo guiado: los pasos de la RCP están a la mano durante la RCP y en el informe', async ({ page }) => {
  await page.goto('./');
  await entrar(page, /^Adulto mayor/);
  for (const n of ['Continuar', 'Continuar', /Mirar rápido/, /frotarle el centro/, /mirar el pecho/, /^Ya se sabe si responde/, 'Continuar', /RCP de inmediato/])
    await page.getByRole('button', { name: n }).click();
  if (await page.getByRole('button', { name: 'Continuar' }).count()) await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByText('Ver los pasos completos de la RCP').click();
  await expect(page.locator('.ver-rcp .rcp-pasos > li')).toHaveCount(11);
  await jugarHastaInforme(page);
  await page.getByRole('button', { name: 'Cómo hacer RCP' }).click();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page.locator('.informe h2').first()).toHaveText('Resultado de la intervención');
});
