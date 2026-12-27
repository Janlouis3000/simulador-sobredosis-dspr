import { describe, expect, it } from 'vitest';
import { aDonde } from './lugar';

// Una sola columna: tiempo (0 a 56), escena (66 a 366), botones de la cámara y, debajo, las opciones.
const UNA = { alto: 1024, fijo: 0, barra: 0, rejilla: 66, columna: 430, fin: 1200, titulo: 600, opcion: 660 };

describe('a dónde sube la página con cada paso', () => {
  it('si ya se ve todo, no se mueve', () => {
    expect(aDonde('otra', { ...UNA, fin: 1000 })).toBeNull();
    expect(aDonde('otra', { ...UNA, fin: 1000, barra: -10 })).toBe('barra');
  });
  it('en una tableta, hasta el tiempo: debajo de la escena se alcanzan a ver el título y la primera opción', () => {
    expect(aDonde('otra', UNA)).toBe('barra');
  });
  it('en una ventana baja, o con la letra muy grande, hasta las opciones: la escena las empujaba fuera de la pantalla', () => {
    expect(aDonde('otra', { ...UNA, alto: 553 })).toBe('columna');
    expect(aDonde('otra', { ...UNA, alto: 650 })).toBe('columna');
  });
  it('si ni así se ve el título, hasta el título', () => {
    expect(aDonde('otra', { ...UNA, alto: 160 })).toBe('titulo');
    expect(aDonde('acostado', { ...UNA, alto: 320, rejilla: 0, columna: 0, titulo: 400 })).toBe('titulo');
  });
  it('en el teléfono en vertical cuenta lo que tapan el tiempo y la escena fijos', () => {
    expect(aDonde('vertical', { ...UNA, alto: 844, fijo: 326 })).toBe('columna');
    expect(aDonde('vertical', { ...UNA, alto: 553, fijo: 400 })).toBe('titulo');
  });
  it('acostado, la escena y las opciones ocupan la pantalla', () => {
    expect(aDonde('acostado', { ...UNA, alto: 390, fijo: 8, rejilla: 0, columna: 0, titulo: 200 })).toBe('rejilla');
  });
});
