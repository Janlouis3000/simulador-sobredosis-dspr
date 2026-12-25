import { describe, expect, it } from 'vitest';
import { crearVigia, NIVELES, nivelPedido, ORDEN, siguiente } from './calidad.js';

const correr = (v, ms, n) => { let bajas = 0; for (let i = 0; i < n; i++) if (v.cuadro(ms)) bajas++; return bajas; };

describe('niveles de calidad', () => {
  it('cada nivel pide menos que el anterior', () => {
    expect(ORDEN).toEqual(['alta', 'media', 'baja', 'minima']);
    expect(Object.keys(NIVELES)).toEqual(ORDEN);
    for (let i = 1; i < ORDEN.length; i++) {
      const a = NIVELES[ORDEN[i - 1]], b = NIVELES[ORDEN[i]];
      expect(Object.keys(b)).toEqual(Object.keys(a));
      for (const k of Object.keys(a)) expect(Number(b[k]), k).toBeLessThanOrEqual(Number(a[k]));
    }
  });
  it('a la mínima (borrosa) solo se llega con menos de 10 cuadros por segundo', () => {
    expect(siguiente('alta')).toEqual({ nivel: 'media', lento: 38 });
    expect(siguiente('media')).toEqual({ nivel: 'baja', lento: 38 });
    const { nivel, lento } = siguiente('baja');
    expect(nivel).toBe('minima');
    expect(siguiente('minima')).toBeNull();
    const corre = (ms) => { const v = crearVigia(); let bajas = 0; for (let i = 0; i < 300; i++) if (v.cuadro(ms, lento)) bajas++; return bajas; };
    expect(corre(60)).toBe(0);
    expect(corre(130)).toBeGreaterThan(0);
  });
  it('la dirección fija el nivel; uno desconocido no cuenta', () => {
    expect(nivelPedido('?persona=h1&calidad=media')).toBe('media');
    expect(nivelPedido('?calidad=ultra')).toBeNull();
    expect(nivelPedido('?calidad=toString')).toBeNull();
    expect(nivelPedido('')).toBeNull();
  });
});

describe('vigía del rendimiento', () => {
  it('a 60 y a 30 cuadros por segundo no baja nunca', () => {
    expect(correr(crearVigia(), 16.7, 5000)).toBe(0);
    expect(correr(crearVigia(), 33.4, 5000)).toBe(0);
  });
  it('si va lento, baja una vez y espera antes de volver a medir', () => {
    const v = crearVigia();
    expect(correr(v, 50, 129)).toBe(0); // 2.5 s de espera (50 cuadros) y 79 de los 80 que caben en 4 s
    expect(v.cuadro(50)).toBe(true);
    expect(correr(v, 50, 129)).toBe(0);
    expect(v.cuadro(50)).toBe(true);
  });
  it('un equipo que tarda más de un cuarto de segundo por cuadro también baja, y pronto', () => {
    for (const ms of [100, 260, 500, 1500]) {
      const v = crearVigia();
      let s = 0;
      while (!v.cuadro(ms) && s < 60_000) s += ms;
      expect(s, `${ms} ms por cuadro`).toBeLessThan(12_000);
    }
  });
  it('una pestaña escondida o un tropiezo suelto no cuentan', () => {
    const v = crearVigia();
    correr(v, 16.7, 400);
    for (let i = 0; i < 50; i++) {
      expect(correr(v, 4000, 2)).toBe(0);
      expect(correr(v, 16.7, 30)).toBe(0);
    }
    expect(v.cuadro(200)).toBe(false);
    expect(correr(v, 16.7, 400)).toBe(0);
  });
  it('reiniciar() descarta lo medido', () => {
    const v = crearVigia();
    correr(v, 50, 129);
    v.reiniciar();
    expect(v.cuadro(50)).toBe(false);
  });
});
