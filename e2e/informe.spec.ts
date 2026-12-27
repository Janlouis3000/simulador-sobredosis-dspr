// Decisiones del 27 de diciembre de 2026: vías aéreas antes de la naloxona, la explicación del posible daño cerebral y la vista de las
// piernas en el caso de las úlceras.
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { entrar, jugarHastaInforme, revisarAccesibilidad, test, vigilarConsola } from './util';

const oprimir = async (page: Page, ...textos: RegExp[]) => { for (const n of textos) await page.locator('main button').filter({ hasText: n }).first().click(); };

test('las vías aéreas se abren antes de la naloxona: si no, el personal del 9-1-1 lo pide y no se sigue', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html?calidad=baja');
  await entrar(page);
  await oprimir(page, /^Continuar$/, /^Continuar$/, /Mirar rápido/, /frotarle el centro/, /^Verificar la respiración/, /^Continuar con los próximos pasos/, /^Llamar al 9-1-1 y poner/, /^Continuar$/);
  await oprimir(page, /^Dejarla como está/);
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de darle la naloxona, ¿cómo pone usted a la persona?');
  await expect(page.locator('.ultimo')).toContainText('primero hay que abrirle las vías aéreas');
  await expect(page.locator('.practica')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Dejarla como está/ })).toHaveCount(0);
  await oprimir(page, /inclinarle la cabeza/);
  await expect(page.locator('#paso-titulo')).toContainText('No despierta y respira muy lento');
  expect(errores).toEqual([]);
});

test('caso 4 con las mejores decisiones: el informe explica por qué puede haber daño cerebral', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('arbol.html?calidad=baja');
  await entrar(page, /^Adulto mayor/);
  await oprimir(page, /^Continuar$/, /^Continuar$/, /Mirar rápido/, /frotarle el centro/, /^Verificar la respiración/, /^Verificar el pulso/, /^Continuar con los próximos pasos/,
    /\(CPR\) de inmediato/, /^Empezar la resucitación/);
  // La naloxona durante el CPR también empieza por abrir las vías aéreas.
  await expect(page.getByRole('button', { name: /naloxona rápido/ })).toHaveText(/^Inclinarle la cabeza hacia atrás, subirle la barbilla, darle la naloxona/);
  await oprimir(page, /naloxona rápido/);
  await jugarHastaInforme(page);
  await expect(page.locator('.informe')).toContainText('Sobrevivió con posible daño cerebral');
  const panel = page.getByRole('region', { name: '¿Por qué quedó con posible daño cerebral?' });
  await expect(panel).toContainText('Usted tomó las decisiones correctas.');
  await expect(panel).toContainText('Cuando usted llegó, la persona ya no respiraba ni tenía pulso');
  for (const a of await panel.getByRole('link').all()) {
    await expect(a).toHaveAttribute('href', /^https:\/\/(medlineplus\.gov|www\.cdc\.gov)\//);
    await expect(a).toHaveAttribute('rel', /noopener/);
  }
  await revisarAccesibilidad(page, 'informe con la explicación del daño');
  expect(errores).toEqual([]);
});

test('la vista "Piernas" solo está en el caso de las úlceras', async ({ page }) => {
  await page.goto('arbol.html?calidad=baja');
  await entrar(page, /^Xilazina/);
  const piernas = page.getByRole('button', { name: 'Piernas' });
  await piernas.click();
  await expect(piernas).toHaveAttribute('aria-pressed', 'true');
  await page.goto('arbol.html?calidad=baja');
  await entrar(page, /^Fentanilo/);
  await expect(page.getByRole('button', { name: 'Vista general' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Piernas' })).toHaveCount(0);
});
