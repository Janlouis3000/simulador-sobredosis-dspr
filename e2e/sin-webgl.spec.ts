// Navegador sin WebGL: el simulador no lo necesita; queda la lista de opciones.
import { expect, test } from '@playwright/test';
import { entrar, jugarHastaInforme } from './util';

test('árbol: funciona completo sin WebGL', async ({ page }) => {
  await page.goto('arbol.html');
  expect(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl'))).toBe(false);
  await entrar(page);
  // Sin WebGL no hay escena 3D ni iconos: queda la lista de opciones, que es la equivalente accesible.
  await expect(page.locator('.escena3d')).toHaveCount(0);
  await expect(page.locator('#paso-titulo')).toHaveText('Antes de empezar');
  await jugarHastaInforme(page);
  await expect(page.locator('.informe h2')).toHaveText('Resultado de la intervención');
});
