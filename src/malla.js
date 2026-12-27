// Mallas de los personajes: se suavizan al cargar y se les agrega lo que la tarjeta gráfica necesita para dibujarlos.
// Se hace una vez por modelo; el archivo que se descarga no crece.
import * as THREE from 'three';

const _p = new THREE.Vector3();

/** Vértices que venían en el archivo. Los que agrega suavizar() van después: medir el cuerpo no los necesita. */
export const verticesBase = (o) => o.geometry.userData.base ?? o.geometry.attributes.position.count;
/** Triángulos que venían en el archivo, antes de suavizar(): los mismos en todas las calidades (manos.js). */
export const indiceBase = (o) => o.geometry.userData.indiceBase ?? o.geometry.index;

/**
 * Parte cada triángulo en cuatro y lleva los puntos nuevos sobre la curva que describen las normales (teselado de Phong;
 * Boubekeur y Alexa, 2008). Las mangas y el cabello dejan de verse a planos en la orilla. Los pesos de los huesos, las
 * UV y las claves de forma de cada punto nuevo son el promedio de los dos extremos de la arista.
 * donde (opcional): solo esa parte de la malla, función del número de vértice. Se parten las aristas que tienen los dos
 * extremos adentro, así no quedan rendijas en la orilla.
 */
export function suavizar(o, { alfa = 0.7, tope = 12500, donde = null } = {}) {
  const g = o.geometry, ix = g.index;
  if (!ix || (!donde && (g.userData.base || ix.count / 3 > tope))) return false;
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
  if (!nor) return false;
  // Donde la malla está cortada (costuras de la textura) hay dos vértices en el mismo lugar: comparten la normal
  // promedio, para que los dos lados de la costura se muevan igual y no se abra.
  const lugar = new Map(), dueno = new Int32Array(n), N = new Float32Array(n * 3), P = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(pos, i).toArray(P, i * 3);
    const k = `${Math.round(_p.x * 2e4)},${Math.round(_p.y * 2e4)},${Math.round(_p.z * 2e4)}`;
    if (!lugar.has(k)) lugar.set(k, i);
    const d = dueno[i] = lugar.get(k);
    N[d * 3] += nor.getX(i); N[d * 3 + 1] += nor.getY(i); N[d * 3 + 2] += nor.getZ(i);
  }
  for (const i of lugar.values()) { _p.fromArray(N, i * 3).normalize().toArray(N, i * 3); }
  const dentro = donde ? new Uint8Array(n) : null;
  if (donde) for (let i = 0; i < n; i++) if (donde(i)) dentro[dueno[i]] = 1;
  const medio = new Map(), A = [], B = [];
  const punto = (a, b) => {
    const k = a < b ? a * n + b : b * n + a;
    let m = medio.get(k);
    if (m === undefined) { m = n + A.length; medio.set(k, m); A.push(a); B.push(b); }
    return m;
  };
  const I = [];
  for (let t = 0; t < ix.count; t += 3) {
    let a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2);
    if (dentro) {
      const e = [a, b, c].map((i) => dentro[dueno[i]]), k = e[0] + e[1] + e[2];
      if (k < 2) { I.push(a, b, c); continue; }
      if (k === 2) {
        if (!e[0]) [a, b, c] = [b, c, a]; else if (!e[1]) [a, b, c] = [c, a, b]; // c es el que queda fuera
        const ab = punto(a, b); I.push(a, ab, c, ab, b, c); continue;
      }
    }
    const ab = punto(a, b), bc = punto(b, c), ca = punto(c, a);
    I.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const total = n + A.length;
  // Atributos sueltos en punto flotante: vienen comprimidos (enteros normalizados y a veces entrelazados).
  const pasar = (at, f) => {
    const s = at.itemSize, out = new Float32Array(total * s);
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) out[i * s + j] = at.getComponent(i, j);
    for (let e = 0; e < A.length; e++) for (let j = 0; j < s; j++) out[(n + e) * s + j] = (out[A[e] * s + j] + out[B[e] * s + j]) / 2;
    f?.(out);
    return new THREE.BufferAttribute(out, s);
  };
  const curva = (out) => {
    for (let e = 0; e < A.length; e++) {
      const a = A[e] * 3, b = B[e] * 3, na = dueno[A[e]] * 3, nb = dueno[B[e]] * 3, w = (n + e) * 3;
      const mx = out[w], my = out[w + 1], mz = out[w + 2];
      const da = (mx - P[a]) * N[na] + (my - P[a + 1]) * N[na + 1] + (mz - P[a + 2]) * N[na + 2];
      const db = (mx - P[b]) * N[nb] + (my - P[b + 1]) * N[nb + 1] + (mz - P[b + 2]) * N[nb + 2];
      out[w] -= alfa * (da * N[na] + db * N[nb]) / 2;
      out[w + 1] -= alfa * (da * N[na + 1] + db * N[nb + 1]) / 2;
      out[w + 2] -= alfa * (da * N[na + 2] + db * N[nb + 2]) / 2;
    }
  };
  const unir = (out) => { for (let i = n; i < total; i++) _p.fromArray(out, i * 3).normalize().toArray(out, i * 3); };
  const nuevos = {};
  for (const [k, at] of Object.entries(g.attributes)) {
    if (k === 'skinIndex' || k === 'skinWeight') continue;
    nuevos[k] = pasar(at, k === 'position' ? curva : k === 'normal' ? unir : null);
  }
  const { skinIndex: si, skinWeight: sw } = g.attributes;
  if (si && sw) {
    const hi = new Uint16Array(total * 4), hw = new Float32Array(total * 4);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { hi[i * 4 + j] = si.getComponent(i, j); hw[i * 4 + j] = sw.getComponent(i, j); }
    const junta = new Map();
    for (let e = 0; e < A.length; e++) {
      junta.clear();
      for (const v of [A[e], B[e]]) for (let j = 0; j < 4; j++) { const w = hw[v * 4 + j]; if (w > 0) junta.set(hi[v * 4 + j], (junta.get(hi[v * 4 + j]) ?? 0) + w); }
      const cuatro = [...junta].sort((x, y) => y[1] - x[1]).slice(0, 4), s = cuatro.reduce((x, y) => x + y[1], 0) || 1;
      cuatro.forEach(([h, w], j) => { hi[(n + e) * 4 + j] = h; hw[(n + e) * 4 + j] = w / s; });
    }
    nuevos.skinIndex = new THREE.BufferAttribute(hi, 4); nuevos.skinWeight = new THREE.BufferAttribute(hw, 4);
  }
  for (const [k, at] of Object.entries(nuevos)) g.setAttribute(k, at);
  for (const [k, claves] of Object.entries(g.morphAttributes)) g.morphAttributes[k] = claves.map((at) => pasar(at));
  g.userData.indiceBase ??= ix;
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
  g.userData.base ??= n;
  return true;
}

// Puntos en el mismo lugar (las costuras del mapa UV los separan: `dueno` los junta) y piezas: lo unido por triángulos.
function piezasDe(g) {
  const ix = g.index, pos = g.attributes.position, n = pos.count, lugar = new Map(), dueno = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(pos, i);
    const k = `${Math.round(_p.x * 2e4)},${Math.round(_p.y * 2e4)},${Math.round(_p.z * 2e4)}`;
    if (!lugar.has(k)) lugar.set(k, i);
    dueno[i] = lugar.get(k);
  }
  const pieza = Int32Array.from({ length: n }, (_, i) => i), raiz = (i) => { while (pieza[i] !== i) i = pieza[i] = pieza[pieza[i]]; return i; };
  for (let t = 0; t < ix.count; t += 3) { const a = raiz(dueno[ix.getX(t)]); for (let j = 1; j < 3; j++) pieza[raiz(dueno[ix.getX(t + j)])] = a; }
  return { lugar, dueno, raiz };
}

/**
 * Deja solo algunas piezas de una malla, de izquierda a derecha (x), y corre cada una: quedan[i] es cuánto se mueve la pieza
 * i, en el ancho de toda la malla, o null si se quita. Es para la saliva: cinco hilos a la misma distancia parecían puntadas.
 */
export function escogerPiezas(g, quedan) {
  const { raiz, dueno } = piezasDe(g), pos = posicionesSueltas(g), ix = g.index, piezas = new Map();
  for (let i = 0; i < pos.count; i++) { const k = raiz(dueno[i]), p = piezas.get(k) ?? { x: 0, n: 0 }; p.x += pos.getX(i); p.n++; piezas.set(k, p); }
  const orden = [...piezas].sort((a, b) => a[1].x / a[1].n - b[1].x / b[1].n).map(([k]) => k);
  if (orden.length !== quedan.length) return;
  g.computeBoundingBox(); const ancho = g.boundingBox.max.x - g.boundingBox.min.x, va = new Map(orden.map((k, i) => [k, quedan[i]]));
  const de = (i) => va.get(raiz(dueno[i]));
  const caras = []; for (let t = 0; t < ix.count; t += 3) if (de(ix.getX(t)) !== null) caras.push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2));
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + (de(i) ?? 0) * ancho);
  g.setIndex(caras);
}

/**
 * Dónde queda cada punto a lo largo de su pieza (0 a 1): cada manga del rescatista, de la mano al codo. El eje es la
 * dirección más larga de la pieza; `hacia` solo dice cuál de las dos puntas es el codo.
 */
export function aLoLargo(g, hacia) {
  const pos = g.attributes.position, n = pos.count, { dueno, raiz } = piezasDe(g), grupos = new Map(), t = new Float32Array(n);
  for (let i = 0; i < n; i++) { const k = raiz(dueno[i]); (grupos.get(k) ?? grupos.set(k, []).get(k)).push(i); }
  for (const puntos of grupos.values()) {
    const c = new THREE.Vector3(), eje = hacia.clone(), s = new THREE.Vector3();
    for (const i of puntos) c.add(_p.fromBufferAttribute(pos, i));
    c.divideScalar(puntos.length);
    for (let v = 0; v < 24; v++) { // iteración de potencias sobre la covarianza
      s.set(0, 0, 0);
      for (const i of puntos) { _p.fromBufferAttribute(pos, i).sub(c); s.addScaledVector(_p, _p.dot(eje)); }
      eje.copy(s).normalize();
    }
    if (eje.dot(hacia) < 0) eje.negate();
    let a = Infinity, b = -Infinity;
    for (const i of puntos) { t[i] = _p.fromBufferAttribute(pos, i).dot(eje); a = Math.min(a, t[i]); b = Math.max(b, t[i]); }
    for (const i of puntos) t[i] = (t[i] - a) / (b - a);
  }
  return t;
}

/**
 * Ropa en capas (la camisa bajo la chaqueta, el pantalón bajo la camisa): al suavizar cada pieza por su lado, la de abajo
 * atravesaba la de arriba y se veía un hueco. Aquí, antes de suavizar, lo que otra pieza cubre se hunde: 5 mm junto a la
 * orilla que se ve y hasta 15 mm más adentro. metros: cuánto mide una unidad de la malla. Devuelve los puntos cubiertos.
 * sobre: otra malla del mismo esqueleto que cubre a esta (la ropa sobre la piel). Al estirar el brazo, la piel asomaba por la
 * manga corta. Cada malla viene en sus propias unidades: se pasan por los huesos.
 */
export function separarCapas(o, metros, { hunde = 0.005, sobre = null } = {}) {
  const g = o.geometry, ix = g.index, pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
  if (!ix || !nor || g.userData.base) return 0;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), { lugar, dueno, raiz } = piezasDe(g);
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(pos, i).toArray(P, i * 3);
    const d = dueno[i] * 3;
    N[d] += nor.getX(i); N[d + 1] += nor.getY(i); N[d + 2] += nor.getZ(i);
  }
  for (const i of lugar.values()) _p.fromArray(N, i * 3).normalize().toArray(N, i * 3);
  if (!sobre && new Set([...lugar.values()].map(raiz)).size < 2) return 0;
  // Muestras de cada pieza: sus puntos y el centro de cada triángulo, en una rejilla de 2 cm.
  const lado = 0.022 / metros, reja = new Map(), celda = (x) => Math.floor(x / lado), clave = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  const poner = (x, y, z, a, b, c, q) => { const k = clave(celda(x), celda(y), celda(z)); (reja.get(k) ?? reja.set(k, []).get(k)).push([x, y, z, a, b, c, q]); };
  const muestras = (ix, P, N, puntos, dueno, raiz) => {
    for (const i of puntos) poner(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], raiz(i));
    for (let t = 0; t < ix.count; t += 3) {
      const s = [0, 0, 0, 0, 0, 0], v = [0, 1, 2].map((j) => dueno[ix.getX(t + j)]);
      for (const i of v) for (let j = 0; j < 3; j++) { s[j] += P[i * 3 + j] / 3; s[j + 3] += N[i * 3 + j] / 3; }
      poner(...s, raiz(v[0]));
    }
  };
  if (sobre) {
    const s = sobre.geometry, k = o.skeleton.bones.findIndex((b) => b.name === 'chest'), h = sobre.skeleton.bones.findIndex((b) => b.name === 'chest');
    const aqui = o.skeleton.boneInverses[k].clone().invert().multiply(sobre.skeleton.boneInverses[h]), gira = new THREE.Matrix3().getNormalMatrix(aqui);
    const c = s.attributes.position.count, Q = new Float32Array(c * 3), M = new Float32Array(c * 3);
    for (let i = 0; i < c; i++) { _p.fromBufferAttribute(s.attributes.position, i).applyMatrix4(aqui).toArray(Q, i * 3); _p.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(gira).normalize().toArray(M, i * 3); }
    muestras(s.index, Q, M, Array(c).keys(), Array.from({ length: c }, (_, i) => i), () => -1);
  } else muestras(ix, P, N, lugar.values(), dueno, raiz);
  const D = new Float32Array(n); let cuantos = 0;
  for (const i of lugar.values()) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], q = raiz(i);
    let cubre = 0;
    for (let e = -1; e < 2; e++) for (let f = -1; f < 2; f++) for (let h = -1; h < 2; h++) for (const m of reja.get(clave(celda(x) + e, celda(y) + f, celda(z) + h)) ?? []) {
      if (m[6] === q || m[3] * a + m[4] * b + m[5] * c < 0.3) continue;
      // La altura se mide con el promedio de las dos normales: en una superficie curva, con una sola quedaba corta.
      const dx = m[0] - x, dy = m[1] - y, dz = m[2] - z, alto = (dx * (a + m[3]) + dy * (b + m[4]) + dz * (c + m[5])) / 2;
      if (alto * metros < -0.001 || alto > lado) continue;
      cubre = Math.max(cubre, 1 - THREE.MathUtils.smoothstep(Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - alto * alto)) * metros, 0.011, 0.022));
    }
    if (cubre > 0) { D[i] = cubre; cuantos++; }
  }
  if (!cuantos) return 0;
  // A cuántos pasos queda cada punto cubierto de uno que se ve (hasta tres).
  const pasos = new Uint8Array(n).fill(3);
  for (const i of lugar.values()) if (D[i] < 0.5) pasos[i] = 0;
  for (let q = 1; q < 3; q++) for (let t = 0; t < ix.count; t += 3) {
    const v = [0, 1, 2].map((j) => dueno[ix.getX(t + j)]);
    if (v.some((i) => pasos[i] === q - 1)) for (const i of v) if (pasos[i] > q) pasos[i] = q;
  }
  for (const i of lugar.values()) D[i] *= Math.max(1, pasos[i]) * hunde / metros;
  for (let i = 0; i < n; i++) { const d = dueno[i]; for (let j = 0; j < 3; j++) P[i * 3 + j] -= N[d * 3 + j] * D[d]; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  return cuantos;
}

/**
 * Redondea una malla sin encogerla (suavizado de Taubin, 1995) y empareja sus normales. Es para los guantes: salen de la
 * piel de una mano y conservaban el filo de las uñas y las puntas de los dedos a planos, que el nitrilo no marca. Cada
 * vértice solo se mueve hacia adentro o hacia afuera, y como mucho `tope` (en unidades de la malla): si no, donde los
 * triángulos son muy desiguales la malla se enrollaba. A menos de `margen` del borde no se toca: ahí queda la muñeca, donde
 * la malla está plegada y se abría un corte. Las claves de forma se suavizan igual que la malla.
 */
export function redondear(o, tope, margen, vueltas = 5) {
  const g = o.geometry, ix = g.index, pos = g.attributes.position, n = pos.count;
  if (!ix || g.userData.base) return false;
  // Los vértices repetidos (costuras) cuentan como uno.
  const lugar = new Map(), dueno = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(pos, i);
    const k = `${Math.round(_p.x * 2e4)},${Math.round(_p.y * 2e4)},${Math.round(_p.z * 2e4)}`;
    if (!lugar.has(k)) lugar.set(k, i);
    dueno[i] = lugar.get(k);
  }
  const vecinos = Array.from({ length: n }, () => new Set()), arista = new Map();
  for (let t = 0; t < ix.count; t += 3) {
    const v = [0, 1, 2].map((j) => dueno[ix.getX(t + j)]);
    for (let j = 0; j < 3; j++) {
      const a = v[j], b = v[(j + 1) % 3], k = a < b ? a * n + b : b * n + a;
      if (a === b) continue;
      vecinos[a].add(b); vecinos[b].add(a); arista.set(k, (arista.get(k) ?? 0) + 1);
    }
  }
  const quieto = new Uint8Array(n); // borde de la malla: aristas de un solo triángulo
  for (const [k, c] of arista) if (c === 1) { quieto[Math.floor(k / n)] = 1; quieto[k % n] = 1; }
  const unicos = [...lugar.values()].filter((i) => !quieto[i] && vecinos[i].size > 2);
  const nor = g.attributes.normal, P = new Float32Array(n * 3), N0 = new Float32Array(n * 3), a = new THREE.Vector3();
  if (!nor) return false;
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(pos, i).toArray(P, i * 3);
    _p.fromBufferAttribute(nor, i); const d = dueno[i] * 3; N0[d] += _p.x; N0[d + 1] += _p.y; N0[d + 2] += _p.z;
  }
  for (const i of lugar.values()) _p.fromArray(N0, i * 3).normalize().toArray(N0, i * 3);
  // Cuánto se aplica en cada vértice: nada cerca del borde y todo de `margen` × 1.4 en adelante.
  const borde = [...lugar.values()].filter((i) => quieto[i]), aplica = new Float32Array(n);
  for (const i of unicos) {
    let d = Infinity; for (const b of borde) d = Math.min(d, Math.hypot(P[i * 3] - P[b * 3], P[i * 3 + 1] - P[b * 3 + 1], P[i * 3 + 2] - P[b * 3 + 2]));
    aplica[i] = THREE.MathUtils.smoothstep(d, margen, margen * 1.4);
  }
  // Los vecinos cercanos pesan más que los lejanos.
  const pesos = new Map(unicos.map((i) => {
    const v = [...vecinos[i]], w = v.map((j) => 1 / Math.max(1e-6, Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]))), s = w.reduce((x, y) => x + y, 0);
    return [i, v.map((j, k) => [j * 3, w[k] / s])];
  }));
  const suave = (Q) => {
    const h = new Float32Array(n), h2 = new Float32Array(n); // cuánto se mueve cada vértice sobre su normal
    const lado = (i, j) => Q[i + j] + N0[i + j] * h[i / 3];
    for (let v = 0; v < vueltas; v++) for (const paso of [0.5, -0.53]) {
      for (const [i, ws] of pesos) {
        let d = 0; for (const [w, k] of ws) for (let j = 0; j < 3; j++) d += k * (lado(w, j) - lado(i * 3, j)) * N0[i * 3 + j];
        h2[i] = Math.min(tope, Math.max(-tope, h[i] + paso * d));
      }
      h.set(h2);
    }
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) out[i * 3 + j] = Q[i * 3 + j] + N0[dueno[i] * 3 + j] * h[dueno[i]] * aplica[dueno[i]];
    return out;
  };
  const Q = suave(P);
  g.setAttribute('position', new THREE.BufferAttribute(Q, 3));
  if (g.morphAttributes.position) g.morphAttributes.position = g.morphAttributes.position.map((at) => {
    const M = P.slice(); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) M[i * 3 + j] += at.getComponent(i, j);
    return new THREE.BufferAttribute(suave(M).map((x, i) => x - Q[i]), 3);
  });
  // Las normales se promedian con las vecinas; no se calculan de los triángulos, porque en el pliegue de la muñeca hay
  // varios volteados y se veía un corte.
  const N = N0.slice();
  for (let v = 0; v < 3; v++) {
    const M = N.slice();
    for (const [i, ws] of pesos) {
      const q = aplica[i]; _p.fromArray(M, i * 3); for (const [w, k] of ws) { _p.x += M[w] * k * q; _p.y += M[w + 1] * k * q; _p.z += M[w + 2] * k * q; }
      _p.normalize().toArray(N, i * 3);
    }
  }
  // Donde no se aplica, cada vértice conserva la suya: en la muñeca hay vértices en el mismo lugar con normales opuestas.
  for (let i = 0; i < n; i++) if (dueno[i] !== i) for (let j = 0; j < 3; j++) N[i * 3 + j] = N[dueno[i] * 3 + j];
  for (let i = 0; i < n; i++) a.fromBufferAttribute(nor, i).lerp(_p.fromArray(N, i * 3), aplica[dueno[i]]).normalize().toArray(N, i * 3);
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return true;
}

/**
 * Empareja los pesos de los huesos donde cambian de golpe entre puntos vecinos (axila, ingle). Con los de MakeHuman, al llevar
 * un brazo hacia delante la tela de la axila se doblaba en picos. En reposo la ropa no se mueve.
 */
export function emparejarPesos(o, { vueltas = 6, umbral = 0.25 } = {}) {
  const g = o.geometry, ix = g.index, { position: pos, skinIndex: si, skinWeight: sw } = g.attributes;
  if (!ix || !si || g.userData.pesos) return;
  g.userData.pesos = true;
  const n = pos.count, H = o.skeleton.bones.length, lugar = new Map(), dueno = new Int32Array(n), vecinos = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(pos, i);
    const k = `${Math.round(_p.x * 2e4)},${Math.round(_p.y * 2e4)},${Math.round(_p.z * 2e4)}`;
    if (!lugar.has(k)) lugar.set(k, i);
    dueno[i] = lugar.get(k);
  }
  for (let t = 0; t < ix.count; t += 3) {
    const [a, b, c] = [dueno[ix.getX(t)], dueno[ix.getX(t + 1)], dueno[ix.getX(t + 2)]];
    vecinos[a].add(b).add(c); vecinos[b].add(a).add(c); vecinos[c].add(a).add(b);
  }
  let W = new Float32Array(n * H);
  for (const i of lugar.values()) for (let j = 0; j < 4; j++) W[i * H + si.getComponent(i, j)] += sw.getComponent(i, j);
  const media = (i, m) => { m.fill(0); for (const q of vecinos[i]) if (q !== i) for (let h = 0; h < H; h++) m[h] += W[q * H + h]; const s = m.reduce((x, y) => x + y, 0) || 1; for (let h = 0; h < H; h++) m[h] /= s; };
  // Puntos que no se parecen a sus vecinos, y dos vueltas alrededor.
  const m = new Float32Array(H); let zona = new Set();
  for (const i of lugar.values()) { media(i, m); let d = 0; for (let h = 0; h < H; h++) d += Math.abs(m[h] - W[i * H + h]); if (d / 2 > umbral) zona.add(i); }
  for (let v = 0; v < 2; v++) zona = new Set([...zona].flatMap((i) => [i, ...vecinos[i]]));
  if (!zona.size) return;
  for (let v = 0; v < vueltas; v++) {
    const otro = W.slice();
    for (const i of zona) { media(i, m); for (let h = 0; h < H; h++) otro[i * H + h] = 0.4 * W[i * H + h] + 0.6 * m[h]; }
    W = otro;
  }
  const hi = new Uint16Array(n * 4), hw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const d = dueno[i], w = [];
    if (zona.has(d)) for (let h = 0; h < H; h++) { if (W[d * H + h] > 0) w.push([h, W[d * H + h]]); }
    else for (let j = 0; j < 4; j++) w.push([si.getComponent(i, j), sw.getComponent(i, j)]);
    const cuatro = w.sort((x, y) => y[1] - x[1]).slice(0, 4), s = cuatro.reduce((x, y) => x + y[1], 0) || 1;
    cuatro.forEach(([h, x], j) => { hi[i * 4 + j] = h; hw[i * 4 + j] = x / s; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(hi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(hw, 4));
}

/**
 * El pelo son láminas sueltas y cada una recibía la luz por su cuenta: se veían parches claros y oscuros con orillas rectas.
 * Aquí sus normales salen del centro de la cabeza (del cuello hacia abajo, del eje del cuerpo), como en un volumen parejo.
 * También guarda hacia dónde va el pelo en cada punto (atributo hebra: dirección promedio en unos 3 cm y, en w, cuánto
 * coinciden los mechones de ahí). El brillo corre por esa dirección; en el pelo rizado, donde no coinciden, casi no hay.
 * ojos: centro de los ojos, en reposo.
 */
export function normalesDePelo(pelos, ojos, cuanto = 0.8) {
  const c = new THREE.Vector3(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const o of pelos) {
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
    if (g.userData.volumen || !nor) continue;
    g.userData.volumen = true;
    // Las posiciones del archivo están en otra escala pero con los mismos ejes: una dirección es la misma en los dos lados.
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      c.set(ojos.x, Math.min(v.y, ojos.y + 0.03), ojos.z - 0.09);
      a.copy(v).sub(c).normalize(); b.fromBufferAttribute(nor, i).normalize();
      if (a.dot(b) < 0) b.negate();
      b.lerp(a, cuanto).normalize().toArray(out, i * 3);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    g.setAttribute('hebra', new THREE.BufferAttribute(hebras(o), 4));
  }
}

// Normales de la malla con las claves de forma aplicadas del todo, solo donde hay peso; en lo demás quedan las que trae. Los
// vértices repetidos en una costura de la textura se juntan por su posición, para que no se note la unión.
function normalesCon(g, claves, peso) {
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, idx = g.index, P = new Float32Array(n * 3), out = new Float32Array(n * 3);
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), suma = new Map(), clave = new Array(n);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i); clave[i] = peso[i] ? `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}` : null;
    for (const m of claves) { v.x += m.getX(i); v.y += m.getY(i); v.z += m.getZ(i); }
    v.toArray(P, i * 3);
  }
  for (let f = 0; f < idx.count; f += 3) {
    const t = [idx.getX(f), idx.getX(f + 1), idx.getX(f + 2)]; if (!t.some((i) => clave[i])) continue;
    a.fromArray(P, t[0] * 3); b.fromArray(P, t[1] * 3).sub(a); c.fromArray(P, t[2] * 3).sub(a); b.cross(c); // su largo es el área: pesa más la cara más grande
    for (const i of t) if (clave[i]) { if (!suma.has(clave[i])) suma.set(clave[i], new THREE.Vector3()); suma.get(clave[i]).add(b); }
  }
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(nor, i).normalize();
    const s = clave[i] && suma.get(clave[i]);
    if (s?.lengthSq() > 0) v.lerp(a.copy(s).normalize(), Math.abs(peso[i])).normalize();
    v.toArray(out, i * 3);
  }
  return out;
}

function hebras(o, celda = 0.02) {
  const g = o.geometry, n = g.attributes.position.count, uv = g.attributes.uv, idx = g.index, P = new Float32Array(n * 3);
  const v = new THREE.Vector3(), caja = new THREE.Box3();
  for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(P, i * 3); caja.expandByPoint(v); }
  const lado = caja.getSize(new THREE.Vector3()).toArray().map((x) => Math.floor(x / celda) + 3), min = caja.min.toArray();
  const suma = new Float32Array(lado[0] * lado[1] * lado[2] * 4), en = (x, e) => Math.floor((x - min[e]) / celda) + 1;
  // En cada triángulo, hacia dónde crece v en la textura: el largo del mechón.
  const t = [0, 0, 0], c = [0, 0, 0], total = idx ? idx.count : n;
  for (let f = 0; f < total; f += 3) {
    const [i, j, k] = [0, 1, 2].map((q) => (idx ? idx.getX(f + q) : f + q));
    const u1 = uv.getX(j) - uv.getX(i), v1 = uv.getY(j) - uv.getY(i), u2 = uv.getX(k) - uv.getX(i), v2 = uv.getY(k) - uv.getY(i), det = u1 * v2 - u2 * v1;
    if (Math.abs(det) < 1e-12) continue;
    for (let e = 0; e < 3; e++) { const p = P[i * 3 + e]; t[e] = ((P[k * 3 + e] - p) * u1 - (P[j * 3 + e] - p) * u2) / det; c[e] = (p + P[j * 3 + e] + P[k * 3 + e]) / 3; }
    const l = Math.hypot(...t); if (!(l > 0)) continue;
    const q = ((en(c[2], 2) * lado[1] + en(c[1], 1)) * lado[0] + en(c[0], 0)) * 4;
    for (let e = 0; e < 3; e++) suma[q + e] += t[e] / l;
    suma[q + 3]++;
  }
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = en(P[i * 3], 0), y = en(P[i * 3 + 1], 1), z = en(P[i * 3 + 2], 2), s = [0, 0, 0, 0];
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) {
      const q = (((z + a) * lado[1] + y + b) * lado[0] + x + d) * 4;
      for (let e = 0; e < 4; e++) s[e] += suma[q + e];
    }
    const l = Math.hypot(s[0], s[1], s[2]);
    out.set(l > 0 ? [s[0] / l, s[1] / l, s[2] / l, l / s[3]] : [0, -1, 0, 0], i * 4);
  }
  return out;
}

// De 0 a 1: si en ese punto de la cabeza nace pelo. De frente, por encima de los ojos; en la nuca, unos 10 cm más abajo.
const cueroCabelludo = (p, ojos) => paso(0, 0.02, p.y - ojos.y + 0.1 - 0.085 * paso(-0.1, -0.03, p.z - ojos.z));
const paso = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// Dónde caen las orejas en la textura de piel de MakeHuman (la misma para todas las personas): u, las dos v y el radio.
const OREJA = { u: 0.845, v: [0.375, 0.659], radio: 0.025 };
export const enOreja = (u, v) => Math.min(...OREJA.v.map((w) => Math.hypot(u - OREJA.u, v - w))) / OREJA.radio; // menos de 1: es la oreja
// El fondo de cada fosa nasal en la misma textura (1: izquierda de la persona, -1: derecha).
const FOSA = { u: 0.8776, v: { 1: 0.5097, [-1]: 0.5239 }, radio: 0.004 };
/** Centro del fondo de cada fosa nasal en el mundo, { 1, [-1] }, o null. */
export function fosasNasales(piel) {
  const uv = piel.geometry.attributes.uv, v = new THREE.Vector3(), out = {};
  for (const lado of [1, -1]) {
    const c = new THREE.Vector3(); let peso = 0;
    for (let i = 0, n = verticesBase(piel); i < n; i++) {
      const d = Math.hypot(uv.getX(i) - FOSA.u, uv.getY(i) - FOSA.v[lado]) / FOSA.radio;
      if (d < 1) { c.addScaledVector(piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld), 1 - d); peso += 1 - d; }
    }
    if (!peso) return null;
    out[lado] = c.divideScalar(peso);
  }
  return out;
}

// Las posiciones pueden venir comprimidas y entrelazadas: para mover vértices se pasan a números sueltos.
function posicionesSueltas(g) {
  if (g.userData.sueltas) return g.attributes.position;
  const p = g.attributes.position, out = new Float32Array(p.count * 3);
  for (let k = 0; k < p.count; k++) { out[k * 3] = p.getX(k); out[k * 3 + 1] = p.getY(k); out[k * 3 + 2] = p.getZ(k); }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.userData.sueltas = true;
  return g.attributes.position;
}

/**
 * El pelo corto de MakeHuman es una cáscara que queda de 1 a 3 cm por encima de la frente y las sienes: por la orilla se veía
 * el hueco, negro, como en una peluca. Las puntas se acercan a la piel y hacia arriba el peinado conserva su volumen. Se mide
 * desde el centro de la cabeza, en un mapa esférico: hasta dónde llega la piel y qué parte tapa el pelo. En reposo y una vez
 * por modelo. ojos: centro de los ojos. metros: cuánto mide una unidad de la malla.
 */
export function pegarPelo(piel, pelos, ojos, metros, { queda = 0.002, ancho = 0.05 } = {}) {
  const A = 128, B = 64, c = ojos.clone().add(new THREE.Vector3(0, 0.04, -0.08)), v = new THREE.Vector3(), d = new THREE.Vector3();
  const coord = (p) => { // [a, b, radio] en el mapa
    d.subVectors(p, c); const r = d.length() || 1e-6;
    return [(Math.atan2(d.x, d.z) / (2 * Math.PI) + 0.5) * A, (Math.asin(d.y / r) / Math.PI + 0.5) * B, r];
  };
  const celda = (a, b) => Math.min(B - 1, Math.max(0, Math.floor(b))) * A + ((Math.floor(a) % A) + A) % A;
  const vecinas = (k) => { const b = Math.floor(k / A), a = k % A, out = [b * A + (a + 1) % A, b * A + (a + A - 1) % A]; if (b) out.push(k - A); if (b < B - 1) out.push(k + A); return out; };
  const mundo = (o) => { const W = []; for (let i = 0, n = o.geometry.attributes.position.count; i < n; i++) W.push(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).clone()); return W; };
  // Recorre cada cara con puntos a unos 3 mm.
  const p = new THREE.Vector3();
  const recorrer = (o, W, sirve, f) => {
    const ix = o.geometry.index;
    for (let t = 0; t < ix.count; t += 3) {
      const [i, j, l] = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)]; if (!sirve(i) || !sirve(j) || !sirve(l)) continue;
      const m = Math.ceil(Math.max(W[i].distanceTo(W[j]), W[i].distanceTo(W[l]), W[j].distanceTo(W[l])) / 0.003) || 1;
      for (let x = 0; x <= m; x++) for (let y = 0; y <= m - x; y++) { const w = (m - x - y) / m; f(p.set(0, 0, 0).addScaledVector(W[i], x / m).addScaledVector(W[j], y / m).addScaledVector(W[l], w), i, j, l, x / m, y / m, w); }
    }
  };
  // Hasta dónde llega la piel de la cabeza en cada dirección (sin las orejas: el pelo pasa por detrás).
  const uv = piel.geometry.attributes.uv, S = mundo(piel); let radio = new Float32Array(A * B);
  recorrer(piel, S, (i) => S[i].y > c.y - 0.17 && enOreja(uv.getX(i), uv.getY(i)) > 1.25, (q) => { const [a, b, r] = coord(q), k = celda(a, b); radio[k] = Math.max(radio[k], r); });
  for (let vuelta = 0; vuelta < 24 && radio.includes(0); vuelta++) {
    const otra = radio.slice();
    radio.forEach((r, k) => { if (r) return; const con = vecinas(k).filter((x) => radio[x]); if (con.length) otra[k] = con.reduce((s, x) => s + radio[x], 0) / con.length; });
    radio = otra;
  }
  // Qué direcciones tapa el pelo. La orilla son las celdas sin pelo, unidas a la cara, que tocan una con pelo.
  const T = pelos.map(mundo), hay = new Uint8Array(A * B);
  pelos.forEach((o, n) => {
    const t = o.geometry.attributes.uv, opaco = leerUV(o.material.map);
    recorrer(o, T[n], () => true, (q, i, j, l, x, y, w) => {
      if (opaco(t.getX(i) * x + t.getX(j) * y + t.getX(l) * w, t.getY(i) * x + t.getY(j) * y + t.getY(l) * w, 3) > 0.5) { const [a, b] = coord(q); hay[celda(a, b)] = 1; }
    });
  });
  const cara = celda(A / 2, B * 0.38), vista = new Uint8Array(A * B), cola = [cara], orilla = [];
  if (hay[cara]) return;
  vista[cara] = 1;
  while (cola.length) { const k = cola.pop(); for (const x of vecinas(k)) { if (hay[x]) { orilla.push(k); continue; } if (!vista[x]) { vista[x] = 1; cola.push(x); } } }
  const rumbo = (k) => { const a = ((k % A + 0.5) / A - 0.5) * 2 * Math.PI, b = ((Math.floor(k / A) + 0.5) / B - 0.5) * Math.PI; return new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)); };
  const orillas = [...new Set(orilla)].map(rumbo);
  pelos.forEach((o, n) => {
    const pos = posicionesSueltas(o.geometry);
    T[n].forEach((q, i) => {
      const nace = cueroCabelludo(q, ojos); if (!nace) return;
      const [a, b, r] = coord(q), a0 = Math.floor(a - 0.5), b0 = Math.floor(b - 0.5), fa = a - 0.5 - a0, fb = b - 0.5 - b0;
      const rs = (radio[celda(a0, b0)] * (1 - fa) + radio[celda(a0 + 1, b0)] * fa) * (1 - fb) + (radio[celda(a0, b0 + 1)] * (1 - fa) + radio[celda(a0 + 1, b0 + 1)] * fa) * fb;
      const sobra = r - rs - queda; if (sobra <= 0) return;
      d.subVectors(q, c).divideScalar(r); let cos = -1; for (const w of orillas) cos = Math.max(cos, w.dot(d));
      const cuanto = nace * (1 - paso(ancho * 0.25, ancho, Math.acos(Math.min(1, cos)) * rs));
      if (cuanto > 0) pos.setXYZ(i, ...[pos.getX(i), pos.getY(i), pos.getZ(i)].map((x, e) => x - d.getComponent(e) * sobra * cuanto / metros));
    });
  });
}

/**
 * El pelo corto pasa por detrás de la oreja: en varios peinados la atravesaba y se veía como un hueco oscuro. Se mide, de
 * lado, el relieve de la oreja, y el pelo que queda delante se mete justo detrás. Si el pelo la tapa entera (pelo largo), no
 * se toca. En reposo y una vez por modelo. centro: x del centro de la cara. metros: cuánto mide una unidad de la malla.
 */
export function peinarOrejas(piel, pelos, centro, metros) {
  const uv = piel.geometry.attributes.uv, ix = piel.geometry.index, v = new THREE.Vector3(), lugar = new Map();
  const de = (i) => { // [hacia afuera, y, z] de un vértice de la oreja, o null
    if (!lugar.has(i)) lugar.set(i, enOreja(uv.getX(i), uv.getY(i)) < 1 ? piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld).toArray() : null);
    return lugar.get(i);
  };
  const caras = [[], []];
  for (let f = 0; f < ix.count; f += 3) {
    const t = [de(ix.getX(f)), de(ix.getX(f + 1)), de(ix.getX(f + 2))];
    if (t.every(Boolean)) caras[t[0][0] > centro ? 1 : 0].push(t);
  }
  const CELDA = 0.001, N = 96, CERCA = 4, tapado = [0, 0];
  // Recorre una cara con puntos a menos de un milímetro: f recibe los tres pesos.
  const llenar = (a, b, d, f) => {
    const m = Math.ceil(Math.max(...[[a, b], [a, d], [b, d]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))) / (CELDA * 0.7)) || 1;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) f(i / m, j / m, (m - i - j) / m);
  };
  const lados = caras.map((c, q) => {
    if (!c.length) return null;
    const s = q ? 1 : -1, todos = c.flat(), y0 = Math.min(...todos.map((p) => p[1])) - 0.006, z0 = Math.min(...todos.map((p) => p[2])) - 0.006;
    const en = (y, z) => { const a = Math.floor((y - y0) / CELDA), b = Math.floor((z - z0) / CELDA); return a < 0 || b < 0 || a >= N || b >= N ? -1 : a * N + b; };
    const alto = new Float32Array(N * N).fill(-1), fondo = new Float32Array(N * N).fill(-1); // relieve; y lo más hondo que hay cerca
    for (const [a, b, d] of c) llenar(a, b, d, (i, j, l) => {
      const k = en(a[1] * i + b[1] * j + d[1] * l, a[2] * i + b[2] * j + d[2] * l);
      if (k >= 0) alto[k] = Math.max(alto[k], s * (a[0] * i + b[0] * j + d[0] * l - centro));
    });
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) if (alto[a * N + b] > 0) {
      let m = 9;
      for (let i = Math.max(0, a - CERCA); i <= Math.min(N - 1, a + CERCA); i++) for (let j = Math.max(0, b - CERCA); j <= Math.min(N - 1, b + CERCA); j++) if (alto[i * N + j] > 0) m = Math.min(m, alto[i * N + j]);
      fondo[a * N + b] = m;
    }
    return { s, en, alto, fondo, y0, z0, cubre: new Set() };
  });
  const mover = [];
  for (const o of pelos) {
    const { position: pos, uv: t } = o.geometry.attributes, id = o.geometry.index, opaco = leerUV(o.material.map), W = [];
    for (let i = 0; i < pos.count; i++) {
      const p = o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(), q = p[0] > centro ? 1 : 0, L = lados[q]; W.push(p);
      const k = L ? L.en(p[1], p[2]) : -1, x = L ? L.s * (p[0] - centro) : 0;
      if (k >= 0 && L.fondo[k] > 0 && x > L.fondo[k] - 0.0025) mover.push([o, i, q, (L.fondo[k] - 0.0025 - x) * L.s / metros]);
    }
    // Cuánto de la oreja tapa el pelo que tiene delante.
    for (let f = 0; f < id.count; f += 3) {
      const [i, j, l] = [id.getX(f), id.getX(f + 1), id.getX(f + 2)], [a, b, d] = [W[i], W[j], W[l]], L = lados[a[0] > centro ? 1 : 0];
      const fuera = (e, m) => Math.max(a[e], b[e], d[e]) < m || Math.min(a[e], b[e], d[e]) > m + N * CELDA;
      if (!L || fuera(1, L.y0) || fuera(2, L.z0)) continue;
      llenar(a, b, d, (r, s, w) => {
        const k = L.en(a[1] * r + b[1] * s + d[1] * w, a[2] * r + b[2] * s + d[2] * w);
        if (k < 0 || !(L.alto[k] > 0) || L.cubre.has(k) || L.s * (a[0] * r + b[0] * s + d[0] * w - centro) < L.alto[k]) return;
        if (opaco(t.getX(i) * r + t.getX(j) * s + t.getX(l) * w, t.getY(i) * r + t.getY(j) * s + t.getY(l) * w, 3) > 0.5) L.cubre.add(k);
      });
    }
  }
  lados.forEach((L, q) => { if (L) tapado[q] = L.cubre.size / L.alto.reduce((s, h) => s + (h > 0), 0); });
  for (const [o, i, q, dx] of mover) {
    if (tapado[q] > 0.5) continue;
    const p = posicionesSueltas(o.geometry);
    p.setX(i, p.getX(i) + dx);
  }
}

/**
 * Marca la piel que queda junto a la raíz del pelo o debajo de él (atributo raizPelo, de 0 a 1), en reposo. El shader de la
 * piel la oscurece con el color del pelo: sin eso el cabello terminaba en una orilla recortada, como un gorro. Donde el pelo
 * se levanta de la frente, la piel de debajo queda a más de 2 cm: se busca hacia afuera de la cabeza (cubierta).
 * ojos (opcional): centro de los ojos. Solo cuenta el cuero cabelludo: el pelo largo también roza la mandíbula y el cuello,
 * y ahí la marca parecía una barba de dos días.
 */
export function marcarRaizPelo(piel, pelos, ojos = null, cerca = 0.003, lejos = 0.017) {
  const cuero = (p) => (ojos ? cueroCabelludo(p, ojos) : 1);
  const n = piel.geometry.attributes.position.count, out = new Float32Array(n);
  const celda = lejos, rejas = new Map(), v = new THREE.Vector3();
  const clave = (x, y, z) => `${x},${y},${z}`;
  for (const o of pelos) {
    const opaco = leerUV(o.material.map), uv = o.geometry.attributes.uv;
    for (let i = 0; i < o.geometry.attributes.position.count; i++) {
      if (opaco(uv.getX(i), uv.getY(i), 3) < 0.5) continue; // ahí la malla del pelo es transparente (la frente, por ejemplo)
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      const k = clave(Math.floor(v.x / celda), Math.floor(v.y / celda), Math.floor(v.z / celda));
      if (!rejas.has(k)) rejas.set(k, []);
      rejas.get(k).push(v.clone());
    }
  }
  const distancia = (p) => {
    const x = Math.floor(p.x / celda), y = Math.floor(p.y / celda), z = Math.floor(p.z / celda);
    let d = lejos;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
      for (const q of rejas.get(clave(x + a, y + b, z + c)) ?? []) d = Math.min(d, p.distanceTo(q));
    }
    return d;
  };
  const cabeza = ojos?.clone().add(new THREE.Vector3(0, 0.04, -0.08)), fuera = new THREE.Vector3(), w = new THREE.Vector3();
  const cubierta = (p) => {
    if (!cabeza) return false;
    fuera.subVectors(p, cabeza).normalize();
    for (let h = 0.012; h < 0.07; h += 0.012) if (distancia(w.copy(p).addScaledVector(fuera, h)) < 0.012) return true;
    return false;
  };
  if (rejas.size) for (let i = 0; i < n; i++) {
    piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld);
    const uv = piel.geometry.attributes.uv, k = cuero(v) * paso(0.9, 1.25, enOreja(uv.getX(i), uv.getY(i))); // en la oreja no nace pelo
    if (k > 0) out[i] = k * (cubierta(v) ? 1 : 1 - paso(cerca, lejos, distancia(v)));
  }
  // Tres vueltas de promedio con los puntos vecinos: sin eso la orilla seguía el dibujo de los triángulos.
  const g = piel.geometry, ix = g.index, lugar = new Map(), dueno = new Int32Array(n), P = g.attributes.position;
  for (let i = 0; i < n; i++) { const k = clave(P.getX(i), P.getY(i), P.getZ(i)); if (!lugar.has(k)) lugar.set(k, i); dueno[i] = lugar.get(k); }
  for (let vuelta = 0; ix && vuelta < 3; vuelta++) {
    const suma = new Float32Array(n), cuenta = new Float32Array(n);
    for (let t = 0; t < ix.count; t += 3) {
      const a = dueno[ix.getX(t)], b = dueno[ix.getX(t + 1)], c = dueno[ix.getX(t + 2)], s = out[a] + out[b] + out[c];
      if (s > 0) for (const i of [a, b, c]) { suma[i] += s - out[i]; }
      for (const i of [a, b, c]) cuenta[i] += 2;
    }
    for (const i of lugar.values()) if (cuenta[i]) out[i] = (out[i] + suma[i] / cuenta[i]) / 2;
    for (let i = 0; i < n; i++) out[i] = out[dueno[i]];
  }
  g.setAttribute('raizPelo', new THREE.BufferAttribute(out, 1));
}

// Lee una textura achicada: devuelve (u, v, canal) -> de 0 a 1, tal como está guardada (sRGB). La lectura se guarda: el pelo
// se consulta dos veces.
const leidas = new WeakMap();
function leerUV(tex, lado = 256) {
  const ya = leidas.get(tex); if (ya?.lado === lado) return ya.leer;
  const c = document.createElement('canvas'); c.width = c.height = lado;
  const k = c.getContext('2d', { willReadFrequently: true });
  k.drawImage(tex.image, 0, 0, lado, lado);
  const d = k.getImageData(0, 0, lado, lado).data, e = (x) => Math.min(lado - 1, Math.floor((x - Math.floor(x)) * lado));
  const leer = (u, v, canal) => d[(e(v) * lado + e(u)) * 4 + canal] / 255;
  leidas.set(tex, { lado, leer });
  return leer;
}

/**
 * Marca los párpados en la piel (atributo parpado: positivo el izquierdo, negativo el derecho), según cuánto los mueve su
 * clave de forma, y devuelve el color de la piel que rodea los ojos. Con el ojo cerrado, el pliegue oscuro que trae pintado
 * la textura se estira sobre todo el párpado y parecía un moretón: el shader lo lleva a este color (pielViva, detalle.js).
 * También guarda las normales de la piel con los ojos cerrados (atributo normalCerrado): las claves de forma no las traen, y
 * el párpado cerrado recibía la luz como si siguiera doblado en su pliegue.
 */
export function marcarParpados(piel) {
  const g = piel.geometry, dic = piel.morphTargetDictionary ?? {}, claves = ['eyeBlinkLeft', 'eyeBlinkRight'].map((k) => g.morphAttributes.position?.[dic[k]]);
  if (claves.some((m) => !m)) return null;
  const n = g.attributes.position.count, out = new Float32Array(n), uv = g.attributes.uv, v = new THREE.Vector3();
  const color = leerUV(piel.material.map, 512), suma = new THREE.Color(0, 0, 0), t = new THREE.Color(); let cuantos = 0;
  claves.forEach((m, lado) => {
    let max = 0; const d = new Float32Array(n), caja = new THREE.Box3();
    for (let i = 0; i < n; i++) { d[i] = v.fromBufferAttribute(m, i).length(); max = Math.max(max, d[i]); }
    for (let i = 0; i < n; i++) if (d[i] > 0.03 * max) { out[i] = (lado ? -1 : 1) * paso(0.03, 0.22, d[i] / max); caja.expandByPoint(v.fromBufferAttribute(g.attributes.position, i)); }
    const centro = caja.getCenter(new THREE.Vector3()), r = caja.getSize(v).length() / 2;
    for (let i = 0; i < n; i++) {
      const q = v.fromBufferAttribute(g.attributes.position, i).distanceTo(centro) / r;
      if (d[i] > 0.01 * max || q < 1.1 || q > 2) continue;
      suma.add(t.setRGB(...[0, 1, 2].map((c) => color(uv.getX(i), uv.getY(i), c)), THREE.SRGBColorSpace)); cuantos++;
    }
  });
  g.setAttribute('parpado', new THREE.BufferAttribute(out, 1));
  g.setAttribute('normalCerrado', new THREE.BufferAttribute(normalesCon(g, claves, out), 3));
  return cuantos ? suma.multiplyScalar(1 / cuantos) : null;
}

/**
 * Marca lo que queda dentro de la boca (atributo dentroBoca, de 0 a 1), en reposo y con la boca cerrada: es la piel que otra
 * parte de la cara tapa por delante, cerca de los labios. MakeHuman la pinta igual que el labio y, con la boca abierta, los
 * labios se veían hinchados y no se distinguía la abertura. El shader de la piel la oscurece.
 */
export function marcarBoca(piel) {
  const g = piel.geometry, mask = g.attributes.cyMask, ix = g.index; if (!mask || !ix) return;
  const n = mask.count, W = [], v = new THREE.Vector3(), labios = new THREE.Box3();
  for (let i = 0; i < n; i++) { W.push(piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld).clone()); if (mask.getX(i) > 0.5) labios.expandByPoint(v); }
  if (labios.isEmpty()) return;
  const CELDA = 0.0007, x0 = labios.min.x - 0.008, y0 = labios.min.y - 0.012, A = Math.ceil((labios.max.x + 0.008 - x0) / CELDA), B = Math.ceil((labios.max.y + 0.006 - y0) / CELDA), z0 = labios.max.z - 0.09;
  const frente = new Float32Array(A * B).fill(-9), en = (x, y) => { const a = Math.floor((x - x0) / CELDA), b = Math.floor((y - y0) / CELDA); return a < 0 || b < 0 || a >= A || b >= B ? -1 : b * A + a; };
  for (let t = 0; t < ix.count; t += 3) {
    const [a, b, c] = [W[ix.getX(t)], W[ix.getX(t + 1)], W[ix.getX(t + 2)]];
    if (Math.max(a.z, b.z, c.z) < z0 || [a, b, c].every((p) => en(p.x, p.y) < 0)) continue;
    const m = Math.ceil(Math.max(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(a.x - c.x, a.y - c.y), Math.hypot(b.x - c.x, b.y - c.y)) / (CELDA * 0.7)) || 1;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
      const w = (m - i - j) / m, k = en((a.x * i + b.x * j) / m + c.x * w, (a.y * i + b.y * j) / m + c.y * w);
      if (k >= 0) frente[k] = Math.max(frente[k], (a.z * i + b.z * j) / m + c.z * w);
    }
  }
  const out = new Float32Array(n);
  // La cara de cada labio que toca al otro queda a medias: con la boca abierta se ve húmeda y en sombra.
  W.forEach((p, i) => {
    const k = p.z > z0 ? en(p.x, p.y) : -1; if (k < 0) return;
    const atras = frente[k] - p.z, nz = v.fromBufferAttribute(g.attributes.normal, i).normalize().z;
    out[i] = Math.max(paso(0.0015, 0.006, atras), 0.65 * paso(0.0002, 0.001, atras) * paso(-0.55, 0.05, -nz));
  });
  g.setAttribute('dentroBoca', new THREE.BufferAttribute(out, 1));
}

/**
 * La textura de la chaqueta (h3 y v2) es negra en lo que tapan la solapa y los bolsillos. De lado la solapa se separa del pecho y
 * se veía una rendija negra. Extiende el color de la tela hacia lo negro, como el margen de un horneado. La ropa que no
 * usa esa parte de su textura se queda igual.
 */
export function rellenarNegro(o) {
  const tex = o.material.map, uv = o.geometry.attributes.uv, ix = o.geometry.index;
  if (!tex?.image || !uv || !ix) return false;
  const lienzo = (w, h, leer) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: leer }); };
  const esNegro = (d, i) => Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) < 10;
  // Cuántos triángulos de la malla caen en negro, en una copia pequeña.
  const { width: w, height: h } = tex.image, N = 256, chico = lienzo(N, N, true);
  chico.drawImage(tex.image, 0, 0, N, N);
  const m = chico.getImageData(0, 0, N, N).data, celda = (x) => Math.max(0, Math.min(N - 1, Math.floor(x * N / 3)));
  let negros = 0;
  for (let t = 0; t < ix.count; t += 3) {
    let u = 0, v = 0;
    for (let j = 0; j < 3; j++) { u += uv.getX(ix.getX(t + j)); v += uv.getY(ix.getX(t + j)); }
    if (esNegro(m, celda(v) * N + celda(u))) negros++;
  }
  if (negros < 20) return false;
  // Lo negro queda transparente, con dos píxeles de la orilla, que ya venían oscuros.
  const k = lienzo(w, h, true); k.drawImage(tex.image, 0, 0);
  const im = k.getImageData(0, 0, w, h), d = im.data, hueco = new Uint8Array(w * h);
  for (let i = 0; i < hueco.length; i++) if (esNegro(d, i)) hueco[i] = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!hueco[i]) continue;
    d[i * 4 + 3] = 0;
    if (hueco[i - 1] && hueco[i + 1] && hueco[i - w] && hueco[i + w]) continue;
    for (let b = Math.max(0, y - 2); b <= Math.min(h - 1, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(w - 1, x + 2); a++) d[(b * w + a) * 4 + 3] = 0;
  }
  k.putImageData(im, 0, 0);
  // Copias cada vez más pequeñas: en cada una el color avanza el doble. Se ponen de la más pequeña a la original.
  const niveles = [k.canvas];
  for (let l = 4; l <= Math.min(w, h); l *= 4) { const c = lienzo(w / l, h / l, true); c.drawImage(niveles[0], 0, 0, w / l, h / l); niveles.unshift(c.canvas); }
  const fin = lienzo(w, h, true), fondo = niveles[0].getContext('2d').getImageData(0, 0, 1, 1).data;
  fin.fillStyle = `rgb(${fondo[0]}, ${fondo[1]}, ${fondo[2]})`; fin.fillRect(0, 0, w, h);
  for (const c of niveles) fin.drawImage(c, 0, 0, w, h);
  tex.image = fin.canvas; tex.needsUpdate = true;
  return true;
}

/** Color promedio (lineal) de la parte opaca de una textura, para teñir la raíz del pelo. */
export function colorPromedio(tex) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const k = c.getContext('2d', { willReadFrequently: true });
  k.drawImage(tex.image, 0, 0, 64, 64);
  const d = k.getImageData(0, 0, 64, 64).data, s = [0, 0, 0]; let w = 0;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a < 0.5) continue; w += a; for (let j = 0; j < 3; j++) s[j] += d[i + j] * a; }
  return new THREE.Color().setRGB(...s.map((x) => (w ? x / w / 255 : 0.2)), THREE.SRGBColorSpace);
}
