// La cara de la persona que despierta: qué expresión tiene y a dónde mira. Solo cambia lo que se ve; nada de esto entra en
// el motor, el árbol ni los textos.
//
// Diez controles (cejas, párpados, nariz, boca y párpados que siguen la mirada), juntados de las unidades faciales de MPFB
// (ARKit, inspiradas en FACS; CC0) por blender/generar_cara.py. Van en un solo archivo, modelos/cara.glb: las nueve personas
// salen de la misma malla de MakeHuman y tienen el mismo mapa UV, así que cada punto de la piel busca el suyo por su lugar en
// la textura. Las cejas y las pestañas siguen a la piel que tienen debajo.
//
// Los ojos giran en su shader (girarOjos) y miran a quien ayuda, que es la cámara. Los ojos llegan antes que la cabeza, saltan
// de un punto a otro y nunca se quedan del todo quietos, como los de verdad.
import { BufferAttribute, Vector3 } from 'three';

/**
 * Una expresión por emoción de la conversación (DESPERTAR en content.js). Son discretas a propósito: la persona acaba de
 * despertar de una sobredosis, y una cara exagerada se vería como una caricatura.
 */
export const EXPRESIONES = {
  enojo:     { cejasBajan: 0.8, aprieta: 0.35, nariz: 0.18, bocaAprieta: 0.4, bocaBaja: 0.15 },
  miedo:     { cejasSuben: 1.5, susto: 0.9, bocaBaja: 0.3 }, // con menos, las cejas de varias personas, que ya nacen bajas hacia el medio, se leían como enojo
  confusion: { cejaDuda: 0.55, cejasBajan: 0.12, aprieta: 0.18, bocaBaja: 0.12 },
  asco:      { nariz: 0.6, cejasBajan: 0.35, aprieta: 0.35, bocaBaja: 0.3 },
  gratitud:  { sonrie: 0.22, cejasSuben: 0.25, aprieta: 0.12 },
  verguenza: { cejasSuben: 1.1, bocaBaja: 0.36, bocaAprieta: 0.22 },
  _:         { cejasBajan: 0.2, aprieta: 0.25, bocaBaja: 0.18 }, // recién despierta: aturdida y con malestar
};
/** Hasta dónde se puede llevar un control: con 1.6 la piel todavía no se deforma (revisado en las nueve personas). */
export const TOPE = 1.6;
export const CONTROLES = ['cejasBajan', 'cejasSuben', 'cejaDuda', 'aprieta', 'susto', 'nariz', 'sonrie', 'bocaBaja', 'bocaAprieta', 'miraAbajo'];

/** Cuánto pesa cada control en este momento. La agitación (0 a 1) marca más la expresión; con t, la cara no se queda congelada. */
export function pesosDe(emocion, agitacion = 0, t = 0, out = {}) {
  const e = EXPRESIONES[emocion] ?? EXPRESIONES._, fuerza = emocion === 'gratitud' ? 1 : 0.7 + 0.35 * Math.min(1, Math.max(0, agitacion));
  CONTROLES.forEach((c, i) => {
    const vive = 1 + 0.1 * Math.sin(t * (0.55 + 0.09 * i) + i * 1.7) + 0.05 * Math.sin(t * (1.3 + 0.11 * i) + i);
    out[c] = Math.min(TOPE, (e[c] ?? 0) * fuerza * vive);
  });
  return out;
}

// ---------- Mirada ----------
/** Qué parte del tiempo mira a los ojos de quien ayuda, según la emoción. El resto mira hacia abajo o hacia un lado. */
export const CONTACTO = { enojo: 0.8, miedo: 0.55, confusion: 0.5, asco: 0.25, gratitud: 0.8, verguenza: 0.18, _: 0.4 };
const LADO_MAX = 28, ALTO_MAX = 20; // grados que giran los ojos; más allá, una persona mueve la cabeza
const acotar = (x, m) => Math.max(-m, Math.min(m, x));

/**
 * A dónde miran los ojos. paso(dt, t, { emocion, usted, gesto }) devuelve los ángulos en grados sobre la cabeza: lado (positivo
 * hacia la izquierda de la persona) y alto. usted: dónde queda quien ayuda, en los mismos ángulos. gesto: lo que hace la cabeza
 * (conducta en scene.js), que manda sobre la mirada: si se voltea, los ojos van primero.
 */
export function crearMirada(azar = Math.random) {
  let hacia = 'usted', hasta = 0, dirige = { lado: 0, alto: -4 }, micro = { lado: 0, alto: 0, hasta: 0 }, lado = 0, alto = -4;
  function escoger(t, emocion) {
    const c = CONTACTO[emocion] ?? CONTACTO._;
    hacia = azar() < c ? 'usted' : azar() < 0.6 ? 'abajo' : 'aparte';
    hasta = t + (hacia === 'usted' ? 1.6 + 2.6 * azar() : 0.7 + 1.5 * azar());
    dirige = hacia === 'abajo' ? { lado: 14 * (azar() - 0.5), alto: -13 - 6 * azar() } : { lado: (azar() < 0.5 ? -1 : 1) * (12 + 9 * azar()), alto: -7 + 9 * azar() };
  }
  return {
    get hacia() { return hacia; },
    /** Deja de escoger al azar: mira a quien ayuda (movimiento reducido). */
    fija(usted) { hacia = 'usted'; lado = acotar(usted.lado, LADO_MAX); alto = acotar(usted.alto, ALTO_MAX); return { lado, alto }; },
    paso(dt, t, { emocion, usted, gesto }) {
      if (t > hasta) escoger(t, emocion);
      if (t > micro.hasta) micro = { lado: 1.4 * (azar() - 0.5), alto: azar() - 0.5, hasta: t + 0.4 + azar() };
      let quiere = hacia === 'usted' ? usted : dirige;
      if (gesto?.id === 'cabizbaja') quiere = { lado: 0, alto: -15 };
      else if (gesto?.id === 'mirar' || gesto?.id === 'apartar') quiere = { lado: 0.5 * (gesto.quiere - gesto.va) + 6 * Math.sign(gesto.quiere), alto: -2 };
      // Si la cabeza está muy volteada, no tuerce los ojos: mira hacia donde va la cabeza.
      else if (quiere === usted && Math.abs(usted.lado) > LADO_MAX + 6) quiere = { lado: 10 * Math.sign(usted.lado), alto: -3 };
      const k = 1 - Math.exp(-dt * 38); // un salto de los ojos dura menos de una décima de segundo
      lado += (acotar(quiere.lado + micro.lado, LADO_MAX) - lado) * k;
      alto += (acotar(quiere.alto + micro.alto, ALTO_MAX) - alto) * k;
      return { lado, alto };
    },
  };
}

/**
 * Los ojos giran en su shader, cada uno sobre su centro. geometria: la de los dos ojos. uMirada: { value: Vector2 } en radianes
 * (lado, alto). Devuelve los uniformes y el código para la normal y la posición (scene.js, pupilShader).
 */
export function girarOjos(geometria, uMirada) {
  const p = geometria.attributes.position, min = new Vector3(Infinity, Infinity, Infinity), max = min.clone().negate(), v = new Vector3();
  let a = Infinity, b = -Infinity; for (let i = 0; i < p.count; i++) { a = Math.min(a, p.getX(i)); b = Math.max(b, p.getX(i)); }
  const medio = (a + b) / 2; // entre los dos ojos
  for (let i = 0; i < p.count; i++) if (p.getX(i) > medio) { v.fromBufferAttribute(p, i); min.min(v); max.max(v); }
  const r = (max.x - min.x) / 2;
  return {
    uniforms: { uMirada, uOjo: { value: new Vector3((min.x + max.x) / 2 - medio, (min.y + max.y) / 2, max.z - r) }, uEntre: { value: medio } },
    glsl: `uniform vec2 uMirada; uniform vec3 uOjo; uniform float uEntre;
vec3 mirar(vec3 v) {
  float cl = cos(uMirada.x), sl = sin(uMirada.x), ca = cos(uMirada.y), sa = sin(uMirada.y);
  v = vec3(v.x, v.y * ca + v.z * sa, v.z * ca - v.y * sa);
  return vec3(v.x * cl + v.z * sl, v.y, v.z * cl - v.x * sl);
}
`,
    normal: 'objectNormal = mirar(objectNormal);',
    posicion: '{ vec3 ojo = vec3(uEntre + (position.x > uEntre ? uOjo.x : -uOjo.x), uOjo.yz); transformed = ojo + mirar(transformed - ojo); }',
  };
}

// ---------- Controles en la malla ----------
const CELDA = 1 / 4096;
// Los puntos de cara.glb, por su lugar en la textura.
function porLugar(uv) {
  const m = new Map();
  for (let i = 0; i < uv.count; i++) { const k = `${Math.round(uv.getX(i) / CELDA)},${Math.round(uv.getY(i) / CELDA)}`; if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
  return (u, v) => {
    const a = Math.round(u / CELDA), b = Math.round(v / CELDA); let mejor = -1, d = (1.5 * CELDA) ** 2;
    for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (const i of m.get(`${x},${y}`) ?? []) {
      const e = (uv.getX(i) - u) ** 2 + (uv.getY(i) - v) ** 2;
      if (e < d) { d = e; mejor = i; }
    }
    return mejor;
  };
}

// Cuánto cambian las normales con un control a media fuerza (por unidad de peso). Los puntos repetidos en las costuras de la
// textura se juntan por su posición. Sin esto, el ceño y los pliegues de la sonrisa no recibirían luz ni sombra.
function normalesDe(g, delta) {
  const pos = g.attributes.position, n = pos.count, ix = g.index, out = new Float32Array(n * 3), dueno = g.userData.duenoCara ??= (() => {
    const lugar = new Map(), d = new Int32Array(n);
    for (let i = 0; i < n; i++) { const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`; if (!lugar.has(k)) lugar.set(k, i); d[i] = lugar.get(k); }
    return d;
  })();
  const mueve = new Uint8Array(n); for (let i = 0; i < n; i++) if (delta[i * 3] || delta[i * 3 + 1] || delta[i * 3 + 2]) mueve[dueno[i]] = 1;
  const antes = new Float32Array(n * 3), luego = new Float32Array(n * 3), P = [0, 1, 2].map(() => new Vector3()), D = [0, 1, 2].map(() => new Vector3());
  for (let f = 0; f < ix.count; f += 3) {
    const t = [ix.getX(f), ix.getX(f + 1), ix.getX(f + 2)];
    if (!t.some((i) => mueve[dueno[i]])) continue;
    t.forEach((i, j) => { P[j].fromBufferAttribute(pos, i); D[j].fromArray(delta, i * 3).multiplyScalar(0.5).add(P[j]); });
    for (const [q, suma] of [[P, antes], [D, luego]]) {
      const e = q[1].sub(q[0]).cross(q[2].sub(q[0]));
      for (const i of t) { const k = dueno[i] * 3; suma[k] += e.x; suma[k + 1] += e.y; suma[k + 2] += e.z; }
    }
  }
  const x = P[0], y = P[1];
  for (let i = 0; i < n; i++) { const k = dueno[i] * 3; x.fromArray(antes, k); y.fromArray(luego, k); if (x.lengthSq() && y.lengthSq()) y.normalize().sub(x.normalize()).multiplyScalar(2).toArray(out, i * 3); }
  return out;
}

// Los `k` puntos de `lista` ([índice, posición]) más cercanos a p, con su peso (más cerca, más peso; suman 1).
function cercanos(lista, p, k = 4) {
  const quien = new Array(k).fill(-1), dist = new Array(k).fill(Infinity);
  for (const [i, q] of lista) {
    const d = q.distanceToSquared(p);
    if (d >= dist[k - 1]) continue;
    let j = k - 1; while (j && dist[j - 1] > d) { dist[j] = dist[j - 1]; quien[j] = quien[j - 1]; j--; }
    dist[j] = d; quien[j] = i;
  }
  const w = dist.map((d) => 1 / (d + 1e-7)), suma = w.reduce((x, y) => x + y, 0);
  return quien.map((i, j) => [i, w[j] / suma]);
}

const DE_LA_CARA = /^(Piel|Cejas|Pestanas)$/;
/**
 * Le pone los controles a un modelo recién cargado: claves de forma nuevas en la piel, las cejas y las pestañas. Se hace una vez,
 * antes de copiar el modelo y de suavizar su malla: las copias y los puntos nuevos los heredan. metros(o): metros por unidad de
 * esa malla.
 */
export function agregarControles(modelo, cara, metros) {
  const mallas = []; modelo.traverse((o) => { if (o.isSkinnedMesh && DE_LA_CARA.test(o.material.name)) mallas.push(o); });
  const piel = mallas.find((o) => o.material.name === 'Piel');
  let molde = null; cara.traverse((o) => { if (o.isMesh && o.geometry.morphAttributes.position) molde = o; });
  if (!piel || !molde || 'cejasBajan' in piel.morphTargetDictionary) return;
  modelo.updateMatrixWorld(true); molde.updateWorldMatrix(true, false);
  for (const o of mallas) o.skeleton.update();
  const g = piel.geometry, n = g.attributes.position.count, uv = g.attributes.uv, busca = porLugar(molde.geometry.attributes.uv);
  const es = Int32Array.from({ length: n }, (_, i) => busca(uv.getX(i), uv.getY(i))), k = molde.getWorldScale(new Vector3()).x / metros(piel);
  const enPiel = CONTROLES.map((c) => {
    const m = molde.geometry.morphAttributes.position[molde.morphTargetDictionary[c]], d = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) if (es[i] >= 0) { d[i * 3] = m.getX(es[i]) * k; d[i * 3 + 1] = m.getY(es[i]) * k; d[i * 3 + 2] = m.getZ(es[i]) * k; }
    return d;
  });
  poner(piel, enPiel, enPiel.map((d) => normalesDe(g, d)));
  // Cejas y pestañas: cada punto se mueve como los cuatro de la piel que tiene más cerca.
  const sitio = (o, i) => o.getVertexPosition(i, new Vector3()).applyMatrix4(o.matrixWorld), cara3d = [];
  for (let i = 0; i < n; i++) if (es[i] >= 0) cara3d.push([i, sitio(piel, i)]);
  for (const o of mallas) if (o !== piel) {
    const m = o.geometry.attributes.position.count, r = metros(piel) / metros(o), ds = enPiel.map(() => new Float32Array(m * 3));
    for (let i = 0; i < m; i++) for (const [j, w] of cercanos(cara3d, sitio(o, i))) {
      ds.forEach((d, c) => { for (let e = 0; e < 3; e++) d[i * 3 + e] += enPiel[c][j * 3 + e] * r * w; });
    }
    poner(o, ds, null);
  }
}
function poner(o, posiciones, normales) {
  const g = o.geometry, ya = g.morphAttributes.position, n = g.attributes.position.count, at = (x) => new BufferAttribute(x, 3);
  if (normales) g.morphAttributes.normal = [...ya.map(() => at(new Float32Array(n * 3))), ...normales.map(at)];
  g.morphAttributes.position = [...ya, ...posiciones.map(at)];
  CONTROLES.forEach((c, i) => { o.morphTargetDictionary[c] = ya.length + i; o.morphTargetInfluences[ya.length + i] = 0; });
}

/** Mueve la cara: pesos por control (0 a 1). */
export function moverCara(mallas, pesos) {
  for (const o of mallas) for (const c of CONTROLES) o.morphTargetInfluences[o.morphTargetDictionary[c]] = pesos[c] ?? 0;
}
