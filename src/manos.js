// ================= Manos de quien ayuda =================
// Las manos que verifican el pulso, abren las vías aéreas, ponen a la persona de lado y sostienen la mascarilla de las
// respiraciones de rescate (mascarilla.js). Solo cambia lo que se ve.
//
// Es un solo sistema para las nueve personas. La mano (modelos/mano_ayuda.glb, blender/generar_mano_ayuda.py) conserva sus
// huesos; aquí se mide la superficie de cada cuerpo (piel, ropa y pelo, ya en su posición), se acerca la mano hasta que
// toca y se dobla cada dedo hasta que se apoya, dentro de lo que dobla una articulación. Los contactos se calculan una vez
// por persona. Después la mano sigue a los mismos huesos que mueven la piel donde se apoya.
//
// Ejes de la mano: la muñeca en el origen, x hacia el pulgar, y hacia los nudillos y z hacia afuera de la palma. La
// izquierda es la misma mano en espejo.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { solido, translucida } from './detalle.js';
import { indiceBase, verticesBase } from './malla.js';
import { ajustarMascarilla, enPestana } from './mascarilla.js';
import { minimoTiron } from './movimiento.js';

const G = Math.PI / 180;
export const LARGOS = ['index', 'middle', 'ring', 'pinky'], DEDOS = ['thumb', ...LARGOS];

// ---------- Superficie del cuerpo ----------
/**
 * Parte de una malla con huesos: los vértices que mueven los huesos `cuales`, sus triángulos y sus pesos. Se calcula una vez
 * por geometría, con los vértices y triángulos que venían en el archivo: los contactos son los mismos en todas las calidades.
 */
export function zonaDe(o, clave, cuales, minimo = 0.15) {
  const g = o.geometry, zonas = g.userData.zonas ??= {};
  if (zonas[clave]) return zonas[clave];
  const { position: pos, skinIndex: si, skinWeight: sw } = g.attributes, ix = indiceBase(o), n = verticesBase(o);
  const sirve = o.skeleton.bones.map((b) => cuales.test(b.name)), nuevo = new Int32Array(pos.count).fill(-1), verts = [], v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    let w = 0; for (let j = 0; j < 4; j++) if (sirve[si.getComponent(i, j)]) w += sw.getComponent(i, j);
    if (w > minimo) { nuevo[i] = verts.length; verts.push(i); }
  }
  const m = verts.length, P = new Float32Array(m * 3), I = new Uint16Array(m * 4), W = new Float32Array(m * 4), junta = new Int32Array(m), lugar = new Map(), tri = [];
  const redondo = (x) => Math.round(x * 2e4) + 65536;
  verts.forEach((i, k) => {
    v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix).toArray(P, k * 3);
    const c = (redondo(v.x) * 131072 + redondo(v.y)) * 131072 + redondo(v.z); // las costuras de la textura repiten el vértice: comparten la normal
    if (!lugar.has(c)) lugar.set(c, k);
    junta[k] = lugar.get(c);
    for (let j = 0; j < 4; j++) { I[k * 4 + j] = si.getComponent(i, j); W[k * 4 + j] = sw.getComponent(i, j); }
  });
  for (let t = 0; t < ix.count; t += 3) {
    const a = nuevo[ix.getX(t)], b = nuevo[ix.getX(t + 1)], c = nuevo[ix.getX(t + 2)];
    if (a >= 0 && b >= 0 && c >= 0) tri.push(a, b, c);
  }
  // Orillas (el cuello de la camisa, el ruedo): ahí la superficie termina y no hay adentro ni afuera.
  const lados = new Map(), lado = (a, b) => { a = junta[a]; b = junta[b]; return a < b ? a * m + b : b * m + a; };
  for (let t = 0; t < tri.length; t++) { const c = lado(tri[t], tri[t % 3 === 2 ? t - 2 : t + 1]); lados.set(c, (lados.get(c) ?? 0) + 1); }
  const orilla = new Uint8Array(tri.length);
  for (let t = 0; t < tri.length; t++) orilla[t] = lados.get(lado(tri[t], tri[t % 3 === 2 ? t - 2 : t + 1])) === 1 ? 1 : 0;
  return (zonas[clave] = { n: m, verts, P, I, W, junta, tri: new Int32Array(tri), orilla });
}
/** Dónde están ahora (en el mundo) los vértices de una zona, o solo los de `lista`. El esqueleto tiene que estar al día. */
export function enElMundo(o, z, lista = null, out = new Float32Array((lista ? lista.length : z.n) * 3)) {
  const B = o.skeleton.boneMatrices, { P, I, W } = z;
  for (let i = 0, n = lista ? lista.length : z.n; i < n; i++) {
    const k = lista ? lista[i] : i, x = P[k * 3], y = P[k * 3 + 1], w = P[k * 3 + 2]; let X = 0, Y = 0, Z = 0;
    for (let j = k * 4; j < k * 4 + 4; j++) {
      const p = W[j]; if (!p) continue;
      const b = I[j] * 16;
      X += p * (B[b] * x + B[b + 4] * y + B[b + 8] * w + B[b + 12]);
      Y += p * (B[b + 1] * x + B[b + 5] * y + B[b + 9] * w + B[b + 13]);
      Z += p * (B[b + 2] * x + B[b + 6] * y + B[b + 10] * w + B[b + 14]);
    }
    out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z;
  }
  return out;
}

const CELDA = 0.012;
/**
 * Superficie para medir distancias. partes: [{ o, z, blanda, eje, v }], una por malla, con su zona. v: sus puntos ya en el
 * mundo, si no es una malla con huesos (la mascarilla). eje: [A, B], los extremos de
 * un hueso largo: las normales se ponen hacia afuera de él (el doblez de los mahones cortados trae las suyas al revés).
 * cerca: { c, r }, solo lo que queda a menos de r metros de c. cede: cuántos metros se hunde lo blando (la ropa y el pelo)
 * cuando la mano lo empuja al apoyarse. piso: el piso (y = 0) también cuenta. Los triángulos van en una rejilla de 12 mm:
 * cada consulta mira solo los que tiene al lado.
 */
export function crearSuperficie(partes, cerca, cede = 0, piso = false) {
  const blanda = partes.map((x) => cede > 0 && !!x.blanda), R2 = cerca.r * cerca.r, { x: cx, y: cy, z: cz } = cerca.c;
  const quedan = partes.map(({ o, z, eje, v }) => {
    const V = v ?? enElMundo(o, z), M = new Float32Array(z.n * 3), T = z.tri, dentro = new Uint8Array(z.n), cuales = [];
    for (let k = 0; k < z.n; k++) { const x = V[k * 3] - cx, y = V[k * 3 + 1] - cy, w = V[k * 3 + 2] - cz; dentro[k] = x * x + y * y + w * w < R2 ? 1 : 0; }
    for (let k = 0; k < T.length; k += 3) {
      if (!dentro[T[k]] && !dentro[T[k + 1]] && !dentro[T[k + 2]]) continue;
      cuales.push(k);
      const a = T[k] * 3, b = T[k + 1] * 3, c = T[k + 2] * 3;
      const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      for (let j = 0; j < 3; j++) { const d = z.junta[T[k + j]] * 3; M[d] += nx; M[d + 1] += ny; M[d + 2] += nz; }
    }
    if (eje) for (let k = 0; k < z.n; k++) {
      if (z.junta[k] !== k) continue;
      const [A, B] = eje, a = k * 3, ex = B.x - A.x, ey = B.y - A.y, ez = B.z - A.z, x = V[a] - A.x, y = V[a + 1] - A.y, w = V[a + 2] - A.z;
      const t = Math.min(1, Math.max(0, (x * ex + y * ey + w * ez) / (ex * ex + ey * ey + ez * ez)));
      if ((x - t * ex) * M[a] + (y - t * ey) * M[a + 1] + (w - t * ez) * M[a + 2] < 0) { M[a] *= -1; M[a + 1] *= -1; M[a + 2] *= -1; }
    }
    return { V, M, z, cuales };
  });
  // Lo que queda, junto: puntos (P) y normales (N) de cada triángulo, de qué parte es, sus vértices y sus orillas.
  const nt = quedan.reduce((n, x) => n + x.cuales.length, 0), P = new Float32Array(nt * 9), N = new Float32Array(nt * 9), de = new Uint8Array(nt), vs = new Int32Array(nt * 3), or = new Uint8Array(nt * 3);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let t0 = 0;
  quedan.forEach(({ V, M, z, cuales }, cual) => {
    for (const k of cuales) {
      de[t0] = cual;
      for (let j = 0; j < 3; j++) {
        const i = z.tri[k + j], v = i * 3, d = z.junta[i] * 3, l = Math.sqrt(M[d] * M[d] + M[d + 1] * M[d + 1] + M[d + 2] * M[d + 2]) || 1, p = t0 * 9 + j * 3; vs[t0 * 3 + j] = i; or[t0 * 3 + j] = z.orilla[k + j];
        for (let e = 0; e < 3; e++) { const x = V[v + e]; P[p + e] = x; N[p + e] = M[d + e] / l; if (x < min[e]) min[e] = x; if (x > max[e]) max[e] = x; }
      }
      t0++;
    }
  });
  const [ox, oy, oz] = min, nx = Math.floor((max[0] - ox) / CELDA) + 1, ny = Math.floor((max[1] - oy) / CELDA) + 1, nz = Math.floor((max[2] - oz) / CELDA) + 1;
  // Qué triángulos toca cada celda: primero se cuentan y después se anotan, uno detrás de otro. tipo: 1, hay algo duro; 2, blando.
  const caja = new Int16Array(nt * 6), inicio = new Int32Array(nt ? nx * ny * nz + 1 : 1), tipo = new Uint8Array(inicio.length);
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = P[t * 9 + e], b = P[t * 9 + 3 + e], c = P[t * 9 + 6 + e];
    caja[t * 6 + e] = (Math.min(a, b, c) - min[e]) / CELDA; caja[t * 6 + 3 + e] = (Math.max(a, b, c) - min[e]) / CELDA;
  }
  const recorre = (f) => {
    for (let t = 0; t < nt; t++) {
      const b = t * 6;
      for (let x = caja[b]; x <= caja[b + 3]; x++) for (let y = caja[b + 1]; y <= caja[b + 4]; y++) for (let z = caja[b + 2]; z <= caja[b + 5]; z++) f((x * ny + y) * nz + z, t);
    }
  };
  recorre((c, t) => { inicio[c + 1]++; tipo[c] |= blanda[de[t]] ? 2 : 1; });
  for (let c = 1; c < inicio.length; c++) inicio[c] += inicio[c - 1];
  const va = inicio.slice(), lista = new Int32Array(inicio[inicio.length - 1]), hayDuro = blanda.some((b, i) => !b && quedan[i].cuales.length), hayBlando = blanda.some((b, i) => b && quedan[i].cuales.length);
  recorre((c, t) => { lista[va[c]++] = t; });
  const vista = new Int32Array(nt).fill(-1); let vuelta = 0;
  const S = {
    partes, triangulos: nt,
    /** Lo último que encontró distancia(): triángulo y pesos de sus vértices. */
    cual: -1, u: 0, v: 0, w: 0,
    /**
     * Distancia (m) de un punto a la superficie, negativa si está por dentro. Si no hay nada a menos de r, devuelve r. A lo
     * blando se le suma lo que cede. solo: una parte nada más.
     */
    distancia(x, y, z, r = CELDA, solo = -1) {
      let mejor = hayDuro ? r * r : 0, signo = 1, mejorB = hayBlando ? r * r : 0, signoB = 1, blando = false; S.cual = -1; vuelta++;
      const X = x - ox, Y = y - oy, Z = z - oz, i0 = Math.floor(X / CELDA), j0 = Math.floor(Y / CELDA), k0 = Math.floor(Z / CELDA), vueltas = 2 * Math.ceil(r / CELDA) + 1;
      // De la celda del punto hacia afuera (0, -1, 1, -2, 2…): lo más cercano sale primero y casi todas las demás se saltan.
      for (let a = 0; a < vueltas; a++) {
        const i = i0 + (a & 1 ? -(a + 1) / 2 : a / 2), dx = Math.max(0, i * CELDA - X, X - (i + 1) * CELDA), D1 = dx * dx;
        if (i < 0 || i >= nx || (D1 >= mejor && D1 >= mejorB)) continue;
        for (let b = 0; b < vueltas; b++) {
          const j = j0 + (b & 1 ? -(b + 1) / 2 : b / 2), dy = Math.max(0, j * CELDA - Y, Y - (j + 1) * CELDA), D2 = D1 + dy * dy;
          if (j < 0 || j >= ny || (D2 >= mejor && D2 >= mejorB)) continue;
          for (let g = 0; g < vueltas; g++) {
            const k = k0 + (g & 1 ? -(g + 1) / 2 : g / 2);
            if (k < 0 || k >= nz) continue;
            const c = (i * ny + j) * nz + k, q = tipo[c];
            if (!q) continue;
            const dz = Math.max(0, k * CELDA - Z, Z - (k + 1) * CELDA), D3 = D2 + dz * dz;
            if (!((q & 1 && D3 < mejor) || (q & 2 && D3 < mejorB))) continue;
            for (let l = inicio[c]; l < inicio[c + 1]; l++) {
              const t = lista[l];
              if (vista[t] === vuelta || (solo >= 0 && de[t] !== solo)) continue;
              vista[t] = vuelta;
              const d = alTriangulo(P, t * 9, x, y, z), bl = blanda[de[t]];
              if (d >= (bl ? mejorB : mejor)) continue;
              const n = t * 9, e = t * 3, libre = (_bar[2] === 0 && or[e]) || (_bar[0] === 0 && or[e + 1]) || (_bar[1] === 0 && or[e + 2]);
              const s = !libre && _dif[0] * (_bar[0] * N[n] + _bar[1] * N[n + 3] + _bar[2] * N[n + 6]) + _dif[1] * (_bar[0] * N[n + 1] + _bar[1] * N[n + 4] + _bar[2] * N[n + 7])
                + _dif[2] * (_bar[0] * N[n + 2] + _bar[1] * N[n + 5] + _bar[2] * N[n + 8]) < 0 ? -1 : 1;
              if (bl) { mejorB = d; signoB = s; blando = true; } else { mejor = d; signo = s; S.cual = t; S.u = _bar[0]; S.v = _bar[1]; S.w = _bar[2]; }
            }
          }
        }
      }
      let d = S.cual < 0 ? r : Math.sqrt(mejor) * signo;
      if (blando) d = Math.min(d, Math.sqrt(mejorB) * signoB + cede);
      return piso ? Math.min(d, y) : d;
    },
    /** De qué parte es, qué vértices tiene (en su zona) y hacia dónde mira el último triángulo encontrado (sin lo blando). */
    parte: () => (S.cual < 0 ? -1 : de[S.cual]),
    vertices: () => [vs[S.cual * 3], vs[S.cual * 3 + 1], vs[S.cual * 3 + 2]],
    normal(out) { const n = S.cual * 9; return out.set(S.u * N[n] + S.v * N[n + 3] + S.w * N[n + 6], S.u * N[n + 1] + S.v * N[n + 4] + S.w * N[n + 7], S.u * N[n + 2] + S.v * N[n + 5] + S.w * N[n + 8]).normalize(); },
    /** El punto de ese triángulo. */
    punto(out) { const n = S.cual * 9; return out.set(S.u * P[n] + S.v * P[n + 3] + S.w * P[n + 6], S.u * P[n + 1] + S.v * P[n + 4] + S.w * P[n + 7], S.u * P[n + 2] + S.v * P[n + 5] + S.w * P[n + 8]); },
    /** Primer cruce de un rayo con la superficie: distancia, o Infinity. */
    rayo(o, d, largo = 0.3, solo = -1) {
      let mejor = largo; S.cual = -1;
      for (let t = 0; t < nt; t++) {
        if (solo >= 0 && de[t] !== solo) continue;
        const a = t * 9, ex = P[a + 3] - P[a], ey = P[a + 4] - P[a + 1], ez = P[a + 5] - P[a + 2], fx = P[a + 6] - P[a], fy = P[a + 7] - P[a + 1], fz = P[a + 8] - P[a + 2];
        const px = d.y * fz - d.z * fy, py = d.z * fx - d.x * fz, pz = d.x * fy - d.y * fx, det = ex * px + ey * py + ez * pz;
        if (Math.abs(det) < 1e-12) continue;
        const sx = o.x - P[a], sy = o.y - P[a + 1], sz = o.z - P[a + 2], u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (d.x * qx + d.y * qy + d.z * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const l = (fx * qx + fy * qy + fz * qz) / det;
        if (l > 1e-5 && l < mejor) { mejor = l; S.cual = t; S.u = 1 - u - v; S.v = u; S.w = v; }
      }
      return S.cual < 0 ? Infinity : mejor;
    },
  };
  return S;
}
// Punto de un triángulo más cercano a (x, y, z) (Ericson, «Real-Time Collision Detection», 5.1.5). Devuelve la distancia al
// cuadrado; deja en _bar los pesos de sus vértices y en _dif el vector del triángulo al punto.
const _bar = [0, 0, 0], _dif = [0, 0, 0];
function alTriangulo(P, i, x, y, z) {
  const ax = P[i], ay = P[i + 1], az = P[i + 2], bx = P[i + 3], by = P[i + 4], bz = P[i + 5], cx = P[i + 6], cy = P[i + 7], cz = P[i + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const d1 = abx * (x - ax) + aby * (y - ay) + abz * (z - az), d2 = acx * (x - ax) + acy * (y - ay) + acz * (z - az);
  const d3 = abx * (x - bx) + aby * (y - by) + abz * (z - bz), d4 = acx * (x - bx) + acy * (y - by) + acz * (z - bz);
  const d5 = abx * (x - cx) + aby * (y - cy) + abz * (z - cz), d6 = acx * (x - cx) + acy * (y - cy) + acz * (z - cz);
  const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
  let u, v, w;
  if (d1 <= 0 && d2 <= 0) { u = 1; v = 0; w = 0; }
  else if (d3 >= 0 && d4 <= d3) { u = 0; v = 1; w = 0; }
  else if (d6 >= 0 && d5 <= d6) { u = 0; v = 0; w = 1; }
  else if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); u = 1 - v; w = 0; }
  else if (vb <= 0 && d2 >= 0 && d6 <= 0) { w = d2 / (d2 - d6); u = 1 - w; v = 0; }
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; u = 0; }
  else { const s = 1 / (va + vb + vc); v = vb * s; w = vc * s; u = 1 - v - w; }
  _bar[0] = u; _bar[1] = v; _bar[2] = w;
  const dx = _dif[0] = x - u * ax - v * bx - w * cx, dy = _dif[1] = y - u * ay - v * by - w * cy, dz = _dif[2] = z - u * az - v * bz - w * cz;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Un lugar del cuerpo por su punto en la textura (u, v). Las nueve personas salen de la misma malla de MakeHuman y
 * comparten el mapa de la piel, así que un mismo punto es el mismo lugar de la anatomía en todas. Devuelve los tres
 * vértices del triángulo (en la zona) y sus pesos, o null.
 */
export function marcaUV(o, z, u, v) {
  const uv = o.geometry.attributes.uv, T = z.tri, vistas = z.marcas ??= new Map(), clave = `${u} ${v}`;
  if (vistas.has(clave)) return vistas.get(clave);
  for (let t = 0; t < T.length; t += 3) {
    const a = z.verts[T[t]], b = z.verts[T[t + 1]], c = z.verts[T[t + 2]], ax = uv.getX(a), ay = uv.getY(a);
    const bx = uv.getX(b) - ax, by = uv.getY(b) - ay, cx = uv.getX(c) - ax, cy = uv.getY(c) - ay, d = bx * cy - cx * by;
    if (Math.abs(d) < 1e-12) continue;
    const s = ((u - ax) * cy - cx * (v - ay)) / d, r = (bx * (v - ay) - (u - ax) * by) / d;
    if (s >= -1e-3 && r >= -1e-3 && s + r <= 1.001) { const m = { v: [T[t], T[t + 1], T[t + 2]], w: [1 - s - r, s, r] }; vistas.set(clave, m); return m; }
  }
  return null;
}
/** Dónde está ahora un lugar de marcaUV(), en el mundo. */
export function dondeQueda(o, z, marca, out = new THREE.Vector3()) {
  const X = enElMundo(o, z, marca.v); out.set(0, 0, 0);
  for (let i = 0; i < 3; i++) { out.x += marca.w[i] * X[i * 3]; out.y += marca.w[i] * X[i * 3 + 1]; out.z += marca.w[i] * X[i * 3 + 2]; }
  return out;
}

// ---------- La mano ----------
const EJE_X = new THREE.Vector3(1, 0, 0), EJE_Z = new THREE.Vector3(0, 0, 1);
// Cada mano aparece y desaparece aparte: necesita sus propios materiales, con los mismos cambios de shader.
const propio = (m) => Object.assign(m.clone(), { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey });
/**
 * Parte la manga en dos mallas que comparten los vértices: hasta donde no se desvanece, sólida; el resto, como la deja
 * desvanecer() (detalle.js), que ordena las caras de la mano al codo. Devuelve { malla, hasta(largo): cuántos índices tiene
 * la parte sólida }, o null si la manga no se desvanece.
 */
function parteSolida(manga) {
  const g = manga.geometry, L = g.attributes.aLargo, ix = g.index;
  if (!L) return null;
  const copia = () => { const c = new THREE.BufferGeometry(); c.setIndex(ix); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); return c; };
  const lejos = new Float32Array(ix.count / 3); // lo más lejos de la mano que llega cada cara, o alguna de las anteriores
  for (let f = 0, m = 0; f < lejos.length; f++) { for (let j = 0; j < 3; j++) m = Math.max(m, L.getX(ix.getX(f * 3 + j))); lejos[f] = m; }
  const malla = manga.clone(); malla.name = 'manga_solida'; malla.material = propio(manga.material); solido(malla.material, true);
  malla.geometry = copia(); manga.geometry = copia(); malla.renderOrder = -1; manga.parent.add(malla);
  return { malla, hasta(largo) { let a = 0, b = lejos.length; while (a < b) { const m = (a + b) >> 1; if (lejos[m] <= largo) a = m + 1; else b = m; } return a * 3; } };
}
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _k = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();
/** Giro de la mano para que los nudillos miren a D y la palma a N (vectores del mundo). Es igual para las dos manos. */
export function orientar(D, N, out = new THREE.Quaternion()) {
  _d.copy(D).normalize(); _n.copy(N).addScaledVector(_d, -N.dot(_d)).normalize();
  _k.crossVectors(_d, _n); // en la izquierda el espejo cambia x de signo: el pulgar queda al otro lado
  return out.setFromRotationMatrix(_m.makeBasis(_k, _d, _n));
}

/**
 * Una mano lista para la escena. `raiz` va en el mundo: posición de la muñeca y giro (orientar). lado: 1 derecha, -1
 * izquierda. dedos(a): grados que dobla cada dedo, { index: [base, media, punta, separa], …, thumb: […] }; el pulgar,
 * desde su reposo.
 */
export function crearMano(plantilla, lado) {
  const raiz = new THREE.Group(), espejo = new THREE.Group(), modelo = cloneSkinned(plantilla), h = {}, reposo = {}, mallas = [];
  raiz.name = lado > 0 ? 'mano_derecha' : 'mano_izquierda';
  espejo.scale.x = lado; espejo.add(modelo); raiz.add(espejo);
  modelo.traverse((o) => {
    if (o.isBone) { h[o.name] = o; reposo[o.name] = o.quaternion.clone(); }
    if (o.isSkinnedMesh) { o.frustumCulled = false; o.material = propio(o.material); mallas.push(o); } // la caja de reposo no sigue los dedos
  });
  const guante = mallas.find((o) => o.material.name === 'Guante'), manga = mallas.find((o) => o.material.name === 'Manga');
  translucida(guante.material); guante.renderOrder = -1;
  const entera = parteSolida(manga), rango = plantilla.userData.rango; if (entera) mallas.push(entera.malla);
  const codo0 = new THREE.Vector3(0, 1, 0).applyQuaternion(reposo.antebrazo);
  // Vértices que mueve cada hueso, y la yema de cada dedo en los ejes de su última falange (y a lo largo, z hacia la palma).
  const zona = zonaDe(guante, 'mano', /./, -1), huesos = guante.skeleton.bones.map((b) => b.name), grupos = Object.fromEntries(huesos.map((n) => [n, []])), yemas = {};
  for (let k = 0; k < zona.n; k++) {
    let j = k * 4; for (let i = j + 1; i < k * 4 + 4; i++) if (zona.W[i] > zona.W[j]) j = i;
    grupos[huesos[zona.I[j]]].push(k);
  }
  const palma = {}, _p = new THREE.Vector3();
  for (const n of huesos) { const inv = guante.skeleton.boneInverses[huesos.indexOf(n)]; palma[n] = grupos[n].filter((k) => _p.fromArray(zona.P, k * 3).applyMatrix4(inv).z > -0.001); }
  for (const d of DEDOS) {
    const inv = guante.skeleton.boneInverses[huesos.indexOf(`${d}_03`)], pts = grupos[`${d}_03`].map((k) => new THREE.Vector3().fromArray(zona.P, k * 3).applyMatrix4(inv));
    const largo = Math.max(...pts.map((p) => p.y)), cerca = pts.filter((p) => p.y > 0.4 * largo && p.y < 0.85 * largo);
    yemas[d] = new THREE.Vector3(0, 0.62 * largo, Math.max(...cerca.map((p) => p.z)));
  }
  const M = {
    lado, raiz, h, guante, manga, mallas, zona, grupos, palma, yemas,
    dedos(a) {
      for (const d of LARGOS) {
        const [b, m, p, s = 0] = a[d];
        h[`${d}_01`].quaternion.setFromAxisAngle(EJE_Z, s * G).multiply(_q.setFromAxisAngle(EJE_X, b * G));
        h[`${d}_02`].quaternion.setFromAxisAngle(EJE_X, m * G); h[`${d}_03`].quaternion.setFromAxisAngle(EJE_X, p * G);
      }
      const [b, m, p, s = 0] = a.thumb;
      h.thumb_01.quaternion.copy(reposo.thumb_01).multiply(_q.setFromAxisAngle(EJE_Z, s * G)).multiply(_q.setFromAxisAngle(EJE_X, b * G));
      h.thumb_02.quaternion.copy(reposo.thumb_02).multiply(_q.setFromAxisAngle(EJE_X, m * G));
      h.thumb_03.quaternion.copy(reposo.thumb_03).multiply(_q.setFromAxisAngle(EJE_X, p * G));
      return M;
    },
    /** Hacia dónde queda el codo (vector del mundo). */
    antebrazo(v) {
      _d.copy(v).applyQuaternion(_q.copy(raiz.quaternion).invert()).normalize(); _d.x *= lado;
      h.antebrazo.quaternion.setFromUnitVectors(codo0, _d).multiply(reposo.antebrazo);
      return M;
    },
    alDia() { raiz.updateMatrixWorld(true); guante.skeleton.update(); return M; },
    /** Cuánto se ve, de 0 a 1. */
    ver(x) {
      raiz.visible = x > 0.01; for (const o of mallas) { o.material.opacity = x; o.castShadow = x > 0.5; }
      solido(guante.material, x >= 1);
      if (entera) { const n = x >= 1 ? entera.hasta(rango.x) : 0; entera.malla.visible = n > 0; entera.malla.geometry.setDrawRange(0, n); manga.geometry.setDrawRange(n, Infinity); }
      return M;
    },
    /** Yema de un dedo en el mundo, y hacia dónde mira (vector). */
    yema: (d, out = new THREE.Vector3()) => h[`${d}_03`].localToWorld(out.copy(yemas[d])),
    miraYema: (d, out = new THREE.Vector3()) => out.set(0, 0, 1).transformDirection(h[`${d}_03`].matrixWorld),
    /** Vértices de las falanges de un dedo, desde la i. */
    falanges: (d, i = 1) => [1, 2, 3].filter((k) => k >= i).flatMap((k) => grupos[`${d}_0${k}`]),
    /** Los mismos, solo del lado de la palma: los que pueden tocar. */
    palmares: (d, i = 1) => [1, 2, 3].filter((k) => k >= i).flatMap((k) => palma[`${d}_0${k}`]),
    /** Lo que puede tocar un dedo cerrado: la palma y el costado que da al pulgar, de sus dos últimas falanges. */
    costado: (d) => [2, 3].flatMap((i) => { const n = `${d}_0${i}`, inv = guante.skeleton.boneInverses[huesos.indexOf(n)]; return grupos[n].filter((k) => { _p.fromArray(zona.P, k * 3).applyMatrix4(inv); return _p.z > -0.001 || _p.x > 0.004; }); }),
  };
  return M;
}

// ---------- Contacto ----------
/** Separación (m) entre unos vértices de la mano y el cuerpo: negativa si alguno lo atraviesa. La mano tiene que estar al día. */
export function separacion(M, S, lista, r = CELDA) {
  const X = enElMundo(M.guante, M.zona, lista); let d = r;
  for (let i = 0; i < X.length; i += 3) d = Math.min(d, S.distancia(X[i], X[i + 1], X[i + 2], r));
  return d;
}
/** ¿Quedan todos esos vértices a más de `hueco` del cuerpo? */
export function libre(M, S, lista, hueco, r = CELDA) {
  const X = enElMundo(M.guante, M.zona, lista);
  for (let i = 0; i < X.length; i += 3) if (S.distancia(X[i], X[i + 1], X[i + 2], r) <= hueco) return false;
  return true;
}
/** Mueve la mano hacia `va` hasta que `lista` queda a `hueco` metros del cuerpo. No se pasa: avanza solo lo que está libre. */
export function acercar(M, S, lista, va, hueco, tope = 0.12) {
  let anda = 0;
  for (let i = 0; i < 24; i++) {
    const libre = separacion(M, S, lista) - hueco;
    if (Math.abs(libre) < 0.0002 || anda > tope) break;
    M.raiz.position.addScaledVector(va, libre); anda += libre; M.alDia();
  }
  return anda;
}
/**
 * Dobla una articulación (`a[d][i]`, en grados, desde - hasta) hasta que esa falange o las siguientes quedan a `hueco` del
 * cuerpo. Si de entrada no cabe, la base se abre hasta `abre` grados.
 */
export function cerrar(M, S, a, d, i, desde, hasta, hueco, { paso = 8, abre = -24 } = {}) {
  const lista = M.falanges(d, i + 1).filter((_, k) => d === 'thumb' || k % 3 === 0), cabe = (g, r) => { a[d][i] = g; M.dedos(a).alDia(); return libre(M, S, lista, hueco, r); };
  let bien = desde, mal;
  if (!cabe(desde, 0.03)) { if (!i) for (let g = desde - 6; g >= abre; g -= 6) if (cabe(g, 0.03)) return; cabe(desde); return; }
  for (let g = Math.min(hasta, desde + paso); ; g = Math.min(hasta, g + paso)) {
    if (!cabe(g)) { mal = g; break; }
    bien = g; if (g >= hasta) return;
  }
  for (let v = 0; v < 4; v++) { const g = (bien + mal) / 2; if (cabe(g)) bien = g; else mal = g; }
  cabe(bien);
}

const _va = new THREE.Vector3(), _c = new THREE.Vector3(), _y = new THREE.Vector3(), _e = new THREE.Vector3(), _t = new THREE.Vector3();
/** Punto medio de las yemas de unos dedos, en el mundo. */
export function entreYemas(M, dedos, out = new THREE.Vector3()) {
  out.set(0, 0, 0); for (const d of dedos) out.add(M.yema(d, _y));
  return out.divideScalar(dedos.length);
}
/** Punto de la superficie más cercano a p, y su normal. solo: una parte nada más. Devuelve si encontró algo a menos de r. */
export function alCuerpo(S, p, normal, r = 0.03, solo = -1) {
  if (Math.abs(S.distancia(p.x, p.y, p.z, r, solo)) >= r) return false;
  S.punto(p); S.normal(normal); return true;
}
/**
 * Apoya las yemas de dos dedos (el primero, el del lado del pulgar) a los dos lados de T, a lo largo de `eje` (del segundo
 * al primero). La mano se orienta con la superficie que tiene debajo cada yema, así que las dos tocan en cualquier cuerpo.
 * baja: grados que apuntan los dedos hacia la piel. vira: giro alrededor de la normal. gira: giro alrededor de los dedos,
 * + levanta el lado del meñique. desde: hacia dónde queda la mano (vector del mundo). recto: el eje a lo largo del que van
 * las yemas (vector del mundo), en vez de la pendiente de la piel entre las dos. `a` queda con los ángulos que resultan;
 * devuelve la normal del lugar.
 */
export function apoyarDosDedos(M, S, a, T, { eje, desde, baja, dedos = ['index', 'middle'], solo = -1, hueco = 0.0006, vira = 0, gira = 0, recto = null }) {
  M.dedos(a).alDia();
  const ancho = M.yema(dedos[0], _c).distanceTo(M.yema(dedos[1], _y)) / 2, n = new THREE.Vector3(), K = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3();
  alCuerpo(S, p1.copy(T), n, 0.03, solo);
  K.copy(eje).addScaledVector(n, -eje.dot(n)).normalize().applyAxisAngle(n, vira * G);
  if (alCuerpo(S, p1.copy(T).addScaledVector(K, ancho), n1, 0.03, solo) && alCuerpo(S, p2.copy(T).addScaledVector(K, -ancho), n2, 0.03, solo)) { n.add(n1).add(n2); K.subVectors(p1, p2).normalize(); }
  if (recto) K.copy(recto).applyAxisAngle(n.normalize(), vira * G);
  n.addScaledVector(K, -n.dot(K)).normalize();
  _t.crossVectors(K, n); if (_t.dot(desde) > 0) _t.negate(); // a lo largo de los dedos, sobre la piel
  D.copy(_t).multiplyScalar(Math.cos(baja * G)).addScaledVector(n, -Math.sin(baja * G));
  N.copy(n).multiplyScalar(-Math.cos(baja * G)).addScaledVector(_t, -Math.sin(baja * G)).applyAxisAngle(D, gira * M.lado * G);
  M.raiz.quaternion.copy(orientar(D, N)); M.alDia();
  M.raiz.position.add(_c.copy(T).addScaledVector(n, 0.03).sub(entreYemas(M, dedos, _e))); M.alDia();
  const cada = dedos.map((d) => M.palmares(d, 2)), todos = cada.flat();
  _va.copy(n).negate();
  for (let v = 0; v < 3; v++) {
    acercar(M, S, todos, _va, hueco);
    dedos.forEach((d, i) => { // el que todavía no toca se dobla o se estira un poco por la base
      const b0 = a[d][0], cabe = (g) => { a[d][0] = g; M.dedos(a).alDia(); return libre(M, S, cada[i], hueco + 0.0003); };
      if (!cabe(b0)) return;
      let bien = b0, mal = null, mas = b0, menos = Infinity;
      for (let g = b0 + 4; g <= b0 + 20; g += 4) { if (!cabe(g)) { mal = g; break; } bien = g; const s = separacion(M, S, cada[i]); if (s < menos) { menos = s; mas = g; } }
      if (mal !== null) for (let k = 0; k < 4; k++) { const g = (bien + mal) / 2; if (cabe(g)) bien = g; else mal = g; }
      cabe(mal === null ? mas : bien); // si no llega, lo más cerca que queda
    });
    // Al bajar, los dedos se corren: se vuelve a centrar sobre el lugar, sin moverse en la dirección de la normal.
    _c.copy(T).sub(entreYemas(M, dedos, _e)); _c.addScaledVector(n, -_c.dot(n));
    if (_c.length() < 0.0015 || v === 2) break;
    M.raiz.position.add(_c).addScaledVector(n, 0.01); M.alDia();
  }
  return n;
}
/**
 * Gira la mano alrededor de un eje (el punto C y la dirección E) hasta que `lista` queda a `hueco` metros del cuerpo, sin
 * pasar de `tope` grados. Lo que está sobre el eje no se mueve. lado: 1 o -1 para girar solo hacia ese lado; si no, hacia el
 * que acerca (o el que separa, si de entrada atraviesa). Devuelve cuántos grados giró.
 */
export function bisagra(M, S, C, E, lista, hueco, tope = 14, lado = 0) {
  const p0 = M.raiz.position.clone(), q0 = M.raiz.quaternion.clone(), q = new THREE.Quaternion();
  const a = (g) => { q.setFromAxisAngle(E, g * G); M.raiz.quaternion.copy(q0).premultiply(q); M.raiz.position.copy(p0).sub(C).applyQuaternion(q).add(C); M.alDia(); return separacion(M, S, lista, 0.05) - hueco; };
  const s0 = a(0); if (Math.abs(s0) < 0.0003) return 0;
  // De 2 en 2 grados hasta que cruza; después, por mitades.
  const va = 2 * (lado || ((a(2) < a(-2)) === (s0 > 0) ? 1 : -1)); let antes = 0, mejor = 0, menos = Math.abs(s0);
  for (let g = va; Math.abs(g) <= tope; g += va) {
    const s = a(g); if (Math.abs(s) < menos) { menos = Math.abs(s); mejor = g; }
    if (s > 0 !== s0 > 0) { let x = antes, y = g; for (let i = 0; i < 5; i++) { const m = (x + y) / 2; if (a(m) > 0 === s0 > 0) x = m; else y = m; } mejor = s0 > 0 ? x : y; break; }
    antes = g;
  }
  a(mejor); return mejor;
}
/** Normal media de una zona de la superficie alrededor de T (radio r, m): la palma no se apoya en un punto. */
export function normalMedia(S, T, r = 0.02, solo = -1, out = new THREE.Vector3()) {
  const n = new THREE.Vector3(), p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
  if (!alCuerpo(S, q.copy(T), n, 0.03, solo)) return out.set(0, 1, 0);
  a.crossVectors(n, Math.abs(n.y) < 0.9 ? _e.set(0, 1, 0) : _e.set(1, 0, 0)).normalize(); b.crossVectors(n, a); out.copy(n);
  for (let i = 0; i < 8; i++) { const g = i * Math.PI / 4; p.copy(T).addScaledVector(a, r * Math.cos(g)).addScaledVector(b, r * Math.sin(g)); if (alCuerpo(S, p, q, 0.03, solo)) out.add(q); }
  return out.normalize();
}
/**
 * Apoya la palma en T (normal n, hacia afuera), con los dedos hacia D, y dobla cada dedo hasta que toca. palma: qué punto de
 * la mano va sobre T. dobla: hasta cuántos grados puede doblar cada articulación, { index: [base, media, punta], … }.
 */
export function apoyarPalma(M, S, a, T, n, D, { palma = [0, 0.085, 0.012], dobla = {}, hueco = 0.0008, va = null } = {}) {
  M.dedos(a); M.raiz.quaternion.copy(orientar(D, _c.copy(n).negate())); M.raiz.position.set(0, 0, 0); M.alDia();
  _e.fromArray(palma); _e.x *= M.lado; M.raiz.localToWorld(_e);
  M.raiz.position.copy(T).addScaledVector(n, 0.06).sub(_e); M.alDia();
  _va.copy(va ?? _c.copy(n).negate());
  acercar(M, S, [...M.palma.mano, ...DEDOS.flatMap((d) => M.palma[`${d}_01`])], _va, hueco);
  for (const [d, tope] of Object.entries(dobla)) tope.forEach((g, i) => { if (g > a[d][i]) cerrar(M, S, a, d, i, a[d][i], g, hueco); });
}

// ---------- Qué toca cada mano ----------
// Quien ayuda está de rodillas junto al hombro izquierdo de la persona, el lado de la cámara: su mano derecha queda hacia la
// cabeza y la izquierda hacia los pies. Fuentes: el pulso, con índice y corazón al lado de la nuez, en el hueco blando
// (MedlinePlus, «Pulse»); las vías aéreas, con dos dedos bajo la barbilla mientras la otra mano empuja la frente
// (MedlinePlus, «CPR - adult and child after onset of puberty»); el giro, halando la rodilla de allá hacia quien ayuda
// (MedlinePlus, «Unconsciousness - first aid»; St John Ambulance, «The recovery position»). La mano en el hombro la pidió el
// equipo. La mascarilla, desde un lado: índice y pulgar de una mano la aprietan arriba; el pulgar de la otra, abajo, y sus
// demás dedos suben la mandíbula por el hueso (Building Block Resolutions, «Mouth-to-Mask CPR»; dónde se apoya: Appropedia,
// «Pocket Mask Ventilation»). Pendiente de revisión clínica.
//
// Los ángulos se buscaron con números en las nueve personas. Los lugares son puntos de la textura de la piel (marcaUV): el
// cuello, a los lados de u = 0.38 (v baja hacia la mandíbula); la barbilla y la frente, en la línea media (v = 0.517).
const PALMA = { index: [6, 10, 6, 3], middle: [6, 10, 6, 0], ring: [6, 10, 6, -3], pinky: [6, 10, 6, -7], thumb: [-30, -8, 0, 16] };
const DOBLA = Object.fromEntries(LARGOS.map((d) => [d, [40, 50, 30]]));
export const AGARRES = {
  pulso: { dedos: { index: [4, 12, 5, 4.2], middle: [8, 15, 7, -4.2], ring: [58, 80, 45, -2], pinky: [60, 80, 45, -6], thumb: [-20, 0, 5, 20] },
    // Lugares y giros ([baja, vira, gira] de apoyarDosDedos), primero los que sirven en más personas. Los lugares quedan de 3
    // a 5 cm de la línea media y por debajo de la mandíbula: más cerca de ella, el índice caía sobre el hueso. vista: del cuello
    // a la cámara de la cara; desde ahí tienen que verse los dos dedos, y no uno detrás del otro.
    lugares: { supine: [[0.022, 0.106], [0.022, 0.1]], open: [[0.022, 0.1], [0.026, 0.1]], side: [[0.03, 0.082], [0.034, 0.082]] },
    giros: { supine: [[28, 28, 0], [28, 28, 5], [28, 36, 5], [28, 20, 10]], open: [[28, 16, -20], [24, 24, -10]], side: [[24, -20, 0], [28, -10, 0], [28, -30, 0], [20, -10, 0]] },
    vista: { supine: [0.21, 0.96, 0.16], open: [0.2, 0.88, -0.44], side: [0.88, 0.47, -0.05] } },
  barbilla: { dedos: { index: [2, 9, 4, 4.2], middle: [6, 12, 6, -4.2], ring: [70, 88, 50, -2], pinky: [72, 88, 50, -6], thumb: [0, 10, 10, 18] },
    lugares: [0.962, 0.968], giros: [[32, 5, -20], [38, -35, -20]] },
  frente: { dedos: { index: [-4, 4, 3, 3], middle: [-4, 4, 3, 0], ring: [-4, 4, 3, -3], pinky: [-4, 4, 3, -7], thumb: [-25, -10, -5, 26] }, lugar: 0.772,
    hacia: [-1, 0, 0.12], palma: [0.016, 0.083, 0.012], dobla: { ...Object.fromEntries(LARGOS.map((d) => [d, [40, 45, 30]])), thumb: [25, 25, 20] } },
  // La mascarilla de las respiraciones de rescate. Giros en los ejes de ella (mascarilla.js): hacia dónde van los dedos y la
  // palma. La derecha la aprieta arriba, con el índice y el pulgar a los lados de la nariz (en: ángulo alrededor del borde;
  // corre: a cuánto del medio de esos dos puntos queda la pinza, para que el pulgar no choque con la cúpula). El canto de esa
  // mano descansa en la frente.
  mascara: { dedos: { index: [16, 20, 12, 10.7], middle: [6, 10, 7, 0], ring: [4, 8, 6, -3], pinky: [4, 8, 6, -7], thumb: [-5, 11, 7, 29] }, en: [-38, 48], corre: [0.002, 0.002, 0],
    hacia: [-0.92, -0.23, 0.3], palma: [-0.14, -0.52, -0.84], dobla: Object.fromEntries(['middle', 'ring', 'pinky'].map((d) => [d, [35, 40, 25]])) },
  // La izquierda rodea la barbilla: el pulgar aprieta el borde de abajo, casi en el medio (más a un lado tapaba los labios), y los
  // demás dedos, cerrados, la suben por el hueso. El anular y el meñique no llegan a tocar el cuello.
  menton: { dedos: { index: [46, 67, 37, 3], middle: [38, 44, 24, 0], ring: [40, 46, 24, -2], pinky: [42, 46, 24, -5], thumb: [5, -9, -5, -4] }, en: 176, fuera: 0.005, lugar: 0.965,
    hacia: [-0.99, 0.03, 0.13], palma: [-0.04, 0.82, -0.57], dobla: { middle: [62, 62, 34], ring: [66, 66, 34], pinky: [70, 68, 34] } },
  // El giro: en cada momento u (0 a 1), desde dónde llega la palma y hacia dónde van los dedos. La mano casi no gira y el
  // cuerpo gira debajo de ella.
  hombro: { dedos: PALMA, dobla: { ...DOBLA, thumb: [20, 20, 15] }, centro: [0, 0.02, 0.01],
    pasos: [[0.42, [-0.58, 0.81, 0.1], [-0.81, -0.58, 0.05]], [0.52, [-0.58, 0.81, 0.08], [-0.81, -0.58, 0.04]], [0.62, [-0.5, 0.86, 0.03], [-0.86, -0.5, 0]], [0.74, [-0.42, 0.9, 0], [-0.9, -0.42, 0]], [0.86, [-0.25, 0.97, 0], [-0.97, -0.25, 0]], [1, [-0.1, 0.99, 0], [-0.99, -0.1, 0]]] },
  rodilla: { dedos: PALMA, dobla: { ...DOBLA, thumb: [20, 20, 15] }, sube: 0.1,
    pasos: [[0.04, [-0.45, 0.89, 0], [-0.89, -0.45, 0]], [0.24, [-0.47, 0.88, 0], [-0.88, -0.47, 0]], [0.46, [-0.5, 0.87, 0], [-0.87, -0.5, 0]], [0.6, [-0.2, 0.98, 0], [-0.94, -0.2, -0.1]], [0.66, [-0.05, 1, 0], [-0.97, -0.05, -0.15]], [0.73, [0.12, 0.99, 0], [-0.98, 0.12, -0.2]]] },
};

const CUERPO = /^(Piel|Ropa|Pelo)/, CUELLO = /^(neck|head|chest|clavicle_[lr]|sh[LR])$/, MUSLO = /^(hipR|kneeR)$/;
const BRAZOS = /^(elR|elL|hand_r|(thumb|index|middle|ring|pinky)_0[123]_r)$/; // de lado, la mano de la persona queda junto al cuello
const CEDE = 0.004; // m que se hunden la ropa y el pelo bajo la mano
const vec = (a) => new THREE.Vector3().fromArray(a);
// Un contacto: el punto del cuerpo (t, en los ejes del hueso que sigue), de la muñeca a ese punto (e, en los de la mano), el
// giro (q) y desde dónde llega (n), los dos en los ejes del hueso.
function anotar(M, a, T, n, J, hueso) {
  const q = M.raiz.quaternion.clone(), Q = J[hueso].getWorldQuaternion(new THREE.Quaternion()).invert();
  return { dedos: a, hueso, t: J[hueso].worldToLocal(T.clone()), e: T.clone().sub(M.raiz.position).applyQuaternion(q.clone().invert()), q: Q.clone().multiply(q), n: n.clone().applyQuaternion(Q) };
}
// Prueba lugares y giros en orden hasta que las dos yemas tocan y nada más atraviesa el cuerpo. Si ninguno queda perfecto, el mejor.
function dosDedosEn(M, S, dedos, lugares, giros, { vista, ...opciones }) {
  const resto = [...M.grupos.mano, ...M.grupos.antebrazo, ...['thumb', 'ring', 'pinky'].flatMap((d) => M.falanges(d)), ...M.grupos.index_01, ...M.grupos.middle_01].filter((_, i) => i % 3 === 0);
  let mejor = null;
  const prueba = ({ T, eje }, [baja, vira, gira]) => {
    const a = structuredClone(dedos); M.raiz.position.set(0, 0, 0);
    const n = apoyarDosDedos(M, S, a, T, { ...opciones, eje, baja, vira, gira });
    const s = ['index', 'middle'].map((d) => separacion(M, S, M.palmares(d, 2)) * 1000), mira = Math.min(...['index', 'middle'].map((d) => -M.miraYema(d, _t).dot(n)));
    let costo = 1.5 * Math.max(0, 1 - separacion(M, S, resto) * 1000) + 1.5 * Math.max(0, Math.max(...s) - 1.2) + 3 * Math.max(0, -Math.min(...s)) + 8 * Math.max(0, 0.45 - mira);
    if (vista) { // cuánto se separan las yemas a lo ancho de los dedos, vistas desde ahí (m)
      M.yema('middle', _e); _y.crossVectors(vista, _c.subVectors(_e, M.h.middle_02.getWorldPosition(_t))).normalize();
      costo += 250 * Math.max(0, 0.009 - M.yema('index', _t).sub(_e).dot(_y) * M.lado);
    }
    if (!mejor || costo < mejor.costo) mejor = { costo, a, T, n, p: M.raiz.position.clone(), q: M.raiz.quaternion.clone() };
    return costo < 1;
  };
  giros.some((g) => lugares.some((l) => prueba(l, g)));
  M.raiz.position.copy(mejor.p); M.raiz.quaternion.copy(mejor.q); M.dedos(mejor.a).alDia();
  return mejor;
}
/**
 * Mide dónde toca cada mano en una persona. Es un generador: cada paso toma de 10 a 50 ms y se puede repartir entre cuadros.
 * poner(x) deja a la persona en una posición ('supine', 'open', 'side'), con el pecho lleno ('aire') o en un momento del giro
 * (0 a 1), con el esqueleto al día. Devuelve { pulso: { supine, open, side }, frente, barbilla, mascarilla, mascara, menton, hombro: [], rodilla: [] }.
 */
export function* medirContactos({ root, J, headFwd }, { der, izq }, poner) {
  const mallas = []; root.traverse((o) => { if (o.isSkinnedMesh && CUERPO.test(o.material.name)) mallas.push(o); });
  const partes = (clave, huesos, cuales = CUERPO) => mallas.filter((o) => cuales.test(o.material.name)).map((o) => ({ o, z: zonaDe(o, clave, huesos), blanda: o.material.name !== 'Piel' })).filter((x) => x.z.tri.length);
  const cuello = partes('cuello', CUELLO), solo = cuello.findIndex((x) => x.o.material.name === 'Piel'), { o: piel, z } = cuello[solo];
  const brazos = partes('brazos', BRAZOS, /^(Piel|Ropa)/), en = (u, v) => dondeQueda(piel, z, marcaUV(piel, z, u, v)), C = { pulso: {}, hombro: [], rodilla: [] };

  const { pulso, barbilla, frente } = AGARRES;
  for (const pose of ['supine', 'open', 'side']) {
    poner(pose);
    // Boca arriba, la carótida izquierda, la del lado de quien ayuda. De lado, la derecha, que queda arriba.
    const l = pose === 'side' ? -1 : 1, lugares = pulso.lugares[pose].map(([du, v]) => { const u = 0.38 + l * du; return { T: en(u, v), eje: en(u, 0.07).sub(en(u, 0.11)).normalize() }; });
    // Las yemas van a lo largo del cuello. Con la pendiente de la piel, que sube hacia la mandíbula, la mano quedaba de canto y
    // los dedos empujaban hacia la barbilla.
    const recto = J.head.getWorldPosition(new THREE.Vector3()).sub(J.neck.getWorldPosition(_t)).normalize();
    const S = crearSuperficie([...cuello, ...brazos], { c: en(0.38 + l * 0.026, 0.09), r: 0.24 }, CEDE), m = dosDedosEn(izq, S, pulso.dedos, lugares, pulso.giros[pose], { desde: vec([1, 0.3, 0]), solo, recto, vista: pulso.vista[pose] && vec(pulso.vista[pose]) });
    C.pulso[pose] = anotar(izq, m.a, m.T, m.n, J, 'neck');
    yield;
  }
  // Las dos manos de las vías aéreas se miden con la cabeza ya inclinada (antes, bajo la barbilla no caben los dedos) y la siguen.
  poner('open');
  let S = crearSuperficie(cuello, { c: en(frente.lugar, 0.517), r: 0.22 }, CEDE);
  const F = en(frente.lugar, 0.517), nf = normalMedia(S, F, 0.02, solo), af = structuredClone(frente.dedos);
  apoyarPalma(der, S, af, F, nf, vec(frente.hacia), frente);
  C.frente = anotar(der, af, F, nf, J, 'head');
  yield;
  poner('open');
  S = crearSuperficie(cuello, { c: en(barbilla.lugares[0], 0.517), r: 0.22 }, CEDE);
  const b = dosDedosEn(izq, S, barbilla.dedos, barbilla.lugares.map((u) => ({ T: en(u, 0.517), eje: en(u + 0.012, 0.517).sub(en(u - 0.012, 0.517)).normalize() })), barbilla.giros, { desde: vec([1, 0, 0]), solo });
  C.barbilla = anotar(izq, b.a, b.T, b.n, J, 'head');
  yield;
  // Las respiraciones de rescate: la mascarilla, ajustada a esta cara, y las dos manos que la sostienen.
  poner('aire');
  S = crearSuperficie(cuello, { c: en(0.87, 0.517), r: 0.1 }, CEDE);
  const K = ajustarMascarilla(S, solo, { arriba: en(0.845, 0.517), abajo: en(0.93, 0.517), frente: headFwd.clone().transformDirection(J.head.matrixWorld) });
  yield;
  poner('aire');
  S = crearSuperficie([...cuello, { z: K.zona, v: K.v }], { c: en(0.87, 0.517), r: 0.24 }, CEDE);
  const eje = (v) => vec(v).transformDirection(K.lugar), Z = eje([0, 0, 1]), baja = Z.clone().negate(), { mascara, menton } = AGARRES;
  // Pone la mano con las yemas de esos dedos (su punto medio) en T.
  const poner2 = (M, A, a, dedos, T) => { M.dedos(a); M.raiz.quaternion.copy(orientar(eje(A.hacia), eje(A.palma))); M.raiz.position.set(0, 0, 0); M.alDia(); M.raiz.position.subVectors(T, entreYemas(M, dedos, _e)); M.alDia(); };
  const am = structuredClone(mascara.dedos), Tm = mascara.en.reduce((s, g) => s.add(enPestana(K, g)), new THREE.Vector3()).divideScalar(2).add(vec(mascara.corre)).applyMatrix4(K.lugar), pinza = [...der.palmares('index', 2), ...der.palmares('thumb', 2)];
  poner2(der, mascara, am, ['index', 'thumb'], Tm);
  acercar(der, S, pinza, baja, 0.0006);
  bisagra(der, S, der.yema('index', new THREE.Vector3()), der.yema('index', new THREE.Vector3()).sub(der.yema('thumb', _t)).normalize(), der.palma.mano.filter((k) => der.zona.P[k * 3] < -0.012), 0.0015, 12);
  acercar(der, S, pinza, baja, 0.0006);
  for (const [d, tope] of Object.entries(mascara.dobla)) tope.forEach((g, i) => { if (g > am[d][i]) cerrar(der, S, am, d, i, am[d][i], g, 0.0008); });
  C.mascara = { ...anotar(der, am, Tm, Z, J, 'head'), firme: true };
  C.mascarilla = { ...K, enMano: der.raiz.matrixWorld.clone().invert().multiply(K.lugar) };
  yield;
  poner('aire');
  const at = structuredClone(menton.dedos), Tt = en(menton.lugar, 0.517), nt = normalMedia(S, Tt, 0.008, solo), pulgar = izq.palmares('thumb', 3);
  poner2(izq, menton, at, ['thumb'], enPestana(K, menton.en, menton.fuera).applyMatrix4(K.lugar));
  const canto = [...izq.grupos.mano, ...izq.grupos.ring_01, ...izq.grupos.pinky_01].filter((_, i) => i % 3 === 0);
  for (let i = 0; i < 2; i++) { // el pulgar en el borde y, girando sobre él, el índice contra el hueso
    acercar(izq, S, pulgar, baja, 0.0006);
    const Y = izq.yema('thumb', new THREE.Vector3());
    bisagra(izq, S, Y, new THREE.Vector3(0, 1, 0).applyQuaternion(izq.raiz.quaternion), izq.costado('index'), 0.0006);
    // Si el canto tropieza con el cuello o con el pecho lleno, la mano gira sobre esos dos apoyos.
    if (!libre(izq, S, canto, 0.0015)) {
      const E = Tt.clone().sub(Y).normalize();
      bisagra(izq, S, Y, E, canto, 0.002, 14, _t.crossVectors(E, _c.subVectors(izq.raiz.position, Y)).y > 0 ? 1 : -1); // la muñeca sube
    }
  }
  acercar(izq, S, pulgar, baja, 0.0006);
  for (const [d, tope] of Object.entries(menton.dobla)) tope.forEach((g, i) => cerrar(izq, S, at, d, i, at[d][i], g, d === 'middle' ? 0.002 : 0.003));
  C.menton = anotar(izq, at, Tt, nt, J, 'head');
  yield;
  // El giro de lado: la palma en el hombro y en el muslo de allá, momento a momento.
  const muslo = partes('muslo', MUSLO, /^(Piel|Ropa)/);
  for (const [cual, M, zonas, hueso] of [['rodilla', izq, muslo, 'hipR'], ['hombro', der, cuello, 'clavicle_r']]) {
    const A = AGARRES[cual];
    for (const [u, sale, hacia] of A.pasos) {
      poner(u);
      const c = new THREE.Vector3(), cadera = new THREE.Vector3(), nd = vec(sale).normalize();
      if (cual === 'hombro') J.shR.getWorldPosition(c).add(vec(A.centro));
      else { J.kneeR.getWorldPosition(c); J.hipR.getWorldPosition(cadera); c.lerp(cadera, A.sube / c.distanceTo(cadera)); }
      if (cual === 'rodilla') for (const x of zonas) x.eje = [cadera, J.kneeR.getWorldPosition(new THREE.Vector3())];
      S = crearSuperficie(zonas, { c, r: 0.2 }, CEDE, true);
      const O = c.clone().addScaledVector(nd, 0.2), l = S.rayo(O, nd.clone().negate(), 0.2);
      if (Number.isFinite(l)) {
        const T = O.addScaledVector(nd, -l), n = normalMedia(S, T, 0.025), a = structuredClone(A.dedos);
        if (!(n.dot(nd) > 0.2)) n.copy(nd);
        apoyarPalma(M, S, a, T, n, vec(hacia), { palma: [0, 0.075, 0.012], dobla: A.dobla, hueco: 0.0025 }); // entre un paso y otro la tela se corre
        C[cual].push({ u, ...anotar(M, a, T, n, J, hueso) });
      }
      yield;
    }
  }
  return C;
}

// ---------- Movimiento ----------
const mezcla = (a, b, x, out) => { for (const d of DEDOS) { out[d] ??= []; for (let i = 0; i < 4; i++) out[d][i] = a[d][i] + (b[d][i] - a[d][i]) * x; } return out; };
/** El contacto en el momento u, entre los que se midieron. */
export function enMomento(pasos, u, out = { dedos: {}, t: new THREE.Vector3(), e: new THREE.Vector3(), n: new THREE.Vector3(), q: new THREE.Quaternion() }) {
  let i = 0; while (i < pasos.length - 2 && u > pasos[i + 1].u) i++;
  const a = pasos[i], b = pasos[Math.min(i + 1, pasos.length - 1)], x = b.u > a.u ? Math.min(1, Math.max(0, (u - a.u) / (b.u - a.u))) : 0;
  out.hueso = a.hueso;
  out.t.lerpVectors(a.t, b.t, x); out.e.lerpVectors(a.e, b.e, x); out.n.lerpVectors(a.n, b.n, x).normalize(); out.q.slerpQuaternions(a.q, b.q, x);
  mezcla(a.dedos, b.dedos, x, out.dedos);
  return out;
}
const _Q = new THREE.Quaternion(), _N = new THREE.Vector3(), _T = new THREE.Vector3(), _V = new THREE.Vector3(), _D = new THREE.Vector3(), _dedos = {};
/**
 * Lleva una mano a su contacto. s: 0 lejos, 1 apoyada. Llega desde el lado de quien ayuda, casi en línea con el antebrazo, y al
 * final baja sobre la piel y cierra los dedos. J: los huesos de la persona. codo: dónde queda (mundo).
 */
export function colocar(M, c, J, s, codo) {
  const q = M.raiz.quaternion.copy(c.q), n = _N.copy(c.n), P = M.raiz.position, hueso = J[c.hueso];
  hueso.updateWorldMatrix(true, false);
  hueso.getWorldQuaternion(_Q); q.premultiply(_Q); n.applyQuaternion(_Q);
  hueso.localToWorld(_T.copy(c.t));
  P.copy(c.e).applyQuaternion(q).negate().add(_T);
  _V.copy(codo).sub(P).normalize();
  const lejos = 1 - minimoTiron(s / 0.9), alto = 1 - minimoTiron((s - 0.3) / 0.7), abre = c.firme ? 0 : 1 - minimoTiron((s - 0.5) / 0.5);
  if (lejos > 0) q.slerp(orientar(_D.set(0, 1, 0).applyQuaternion(q).addScaledVector(_V, -1), _e.set(0, 0, 1).applyQuaternion(q), _Q), 0.6 * lejos);
  P.addScaledVector(n, 0.04 * alto).addScaledVector(_V, 0.32 * lejos); P.y += 0.09 * alto;
  if (abre > 0) { // en el aire, los dedos van más estirados
    mezcla(c.dedos, c.dedos, 0, _dedos);
    for (const d of LARGOS) for (let i = 0; i < 3; i++) _dedos[d][i] -= (i ? 0.35 : 0.5) * abre * Math.min(24, Math.max(0, c.dedos[d][i]));
  }
  return M.dedos(abre > 0 ? _dedos : c.dedos).antebrazo(_V);
}
