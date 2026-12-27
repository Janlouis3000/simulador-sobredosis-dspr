// Luz de cada escenario. Es la de la película (blender/cine.py), en vivo: el sol entra por una ventana de verdad y da en la
// cara y el pecho de la persona, que es donde hay que mirar; el resto queda en una sombra fresca donde todo se distingue.
//
// Las medidas de `ventana` y `sol.hacia` tienen que ser las de LUZ en blender/generar_escenarios.py: ahí se hornea la mancha
// de sol en el piso y los muebles, y aquí se calcula, punto por punto, si a la persona, al teléfono o a las manos les da
// ese mismo sol (solVentana). Si no coinciden, la mancha del piso y la del cuerpo quedan corridas.
//
// Labios, uñas, piel y pupilas son signos que hay que poder leer:
//   - Sobre la persona el sol es más blanco que en el cuarto, y la sombra tiene su propia luz (cielo, relleno y entorno).
//   - Al acercar la cámara a la cara o al abdomen la luz se arma como en un rodaje (acercarLuz): una suave desde arriba y desde
//     el otro lado, y un relleno más débil desde donde mira la cámara.
//   - La ventana no proyecta las rayas de sus rejas o persianas: caerían sobre la cara.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ventana: pared ('x' izquierda, 'z' fondo), en (dónde está) y hueco [a0, a1, y0, y1]; a es z en la izquierda y x en el fondo.
// sol, cielo, relleno: fuerza = irradiancia / pi. sombra: qué queda de la luz del piso donde el cuerpo tapa el sol (medido en
// el horneado: sombra / sol, por canal). ent: cuánto ilumina el propio cuarto (entornoDe). bruma: el rayo de luz en el aire.
// En el callejón (xilazina) el sol llega hasta los pies: con las canillas en la sombra casi no se veían las úlceras.
// tapa: mueble (caja en metros, de generar_escenarios.py) que le quita el sol a un pedazo de piso donde cae la sombra del cuerpo.
export const LUZ = {
  fentanilo: { ventana: { pared: 'x', en: -1.45, hueco: [-1.42, -0.42, 1.42, 2.22] }, sol: { hacia: [0.05, 0.1, -0.28], color: [1, 0.86, 0.68], fuerza: 2.4 }, cielo: { color: [0.66, 0.82, 1], fuerza: 0.2 }, relleno: { color: [1, 0.95, 0.9], fuerza: 0.17, cerca: 0.48 }, hemi: [0xb9cfe6, 0x8d8a84, 0.06], sombra: [0.09, 0.12, 0.17], ent: 1, exposicion: 1.6, bruma: 0.08 },
  pastillas: { ventana: { pared: 'x', en: -1.45, hueco: [0.05, 1.15, 1.0, 2.05] }, sol: { hacia: [0.05, 0.1, -0.3], color: [1, 0.83, 0.62], fuerza: 2.4 }, cielo: { color: [0.84, 0.9, 1], fuerza: 0.18 }, relleno: { color: [0.92, 0.95, 1], fuerza: 0.18, cerca: 0.45 }, hemi: [0xd5dcea, 0x8a6f55, 0.06], sombra: [0.12, 0.13, 0.17], ent: 1, exposicion: 1.6, bruma: 0.05 },
  xilazina: { ventana: { pared: 'x', en: 3.4, hueco: [-1.68, 0.3, 2.26, 3.56] }, sol: { hacia: [0.1, 0.1, 0.09], color: [1, 0.87, 0.7], fuerza: 2.4 }, cielo: { color: [0.7, 0.84, 1], fuerza: 0.16 }, relleno: { color: [0.95, 0.97, 1], fuerza: 0.32, cerca: 0.45 }, hemi: [0xa9c2ea, 0x77736c, 0.14], sombra: [0.12, 0.16, 0.24], ent: 1, exposicion: 1.5, bruma: 0.01 },
  tardio: { ventana: { pared: 'z', en: -1.75, hueco: [0.32, 1.02, 1.25, 2.2] }, sol: { hacia: [0.02, 0.1, -0.25], color: [1, 0.83, 0.64], fuerza: 2.4 }, cielo: { color: [0.76, 0.87, 1], fuerza: 0.18 }, relleno: { color: [0.93, 0.96, 1], fuerza: 0.18, cerca: 0.45 }, hemi: [0xc3d2e4, 0x84694f, 0.06], sombra: [0.12, 0.14, 0.18], tapa: [[-1.45, 0.14, -1.75], [-0.32, 0.55, 0.23]], ent: 1, exposicion: 1.6, bruma: 0.05 },
};
const LI = Math.PI; // desde r155 las luces de three son físicas
const PENUMBRA = 0.02; // m: medio ancho del borde de la mancha de sol (el sol del horneado mide 0.9 grados)

// Uniformes compartidos por todos los materiales con luz: three copia el objeto por referencia, así que basta con cambiarlo
// aquí una vez por caso. a y b dan, para un punto del mundo, por qué parte de la ventana le llegaría el sol (m desde el
// centro del hueco); m: medio ancho, medio alto y penumbra.
export const TAPA = { min: new THREE.Vector3(), max: new THREE.Vector3() };
export const VENTANA = { a: new THREE.Vector4(), b: new THREE.Vector4(), m: new THREE.Vector4(1, 1, PENUMBRA, 0) };
export const SOL_GLSL = /* glsl */`
struct Ventana { vec4 a; vec4 b; vec4 m; };
uniform Ventana ventana;
vec2 enVentana( vec4 w ) { return vec2( dot( ventana.a, w ), dot( ventana.b, w ) ); }
float solVentana( vec3 w ) {
  vec2 k = 1.0 - smoothstep( ventana.m.xy - ventana.m.z, ventana.m.xy + ventana.m.z, abs( enVentana( vec4( w, 1.0 ) ) ) );
  return k.x * k.y;
}
`;

/** La luz principal de todos los materiales pasa por la ventana. Llamar antes de compilar el primer material. */
export function ponerSol() {
  const C = THREE.ShaderChunk, marca = '// dspr_ventana';
  if (C.lights_pars_begin.includes(marca)) return;
  const a = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \],[^;]*?\)) : 1\.0;/;
  if (!a.test(C.lights_fragment_begin)) { console.warn('iluminacion.js: el shader de three cambió; el sol no pasa por la ventana'); return; }
  C.lights_pars_begin = marca + SOL_GLSL + C.lights_pars_begin;
  // La sombra solo se busca donde da el sol. Tiene que ser un `if` y con textureLod: con `? :` o con texture(), la tarjeta
  // gráfica calculaba las doce muestras en toda la persona aunque estuviera a la sombra.
  C.lights_fragment_begin = C.lights_fragment_begin.replace(a, (_, sombra) => `float dsSol = solVentana( cameraPosition + geometryPosition * mat3( viewMatrix ) );
		directLight.color *= dsSol;
		if ( dsSol > 0.0 && directLight.visible && receiveShadow ) directLight.color *= ${sombra};`);
  // Sombra: doce muestras fijas en vez de cinco giradas al azar en cada píxel. Así el borde sale liso; con las de three se
  // veía granulado de cerca.
  const cinco = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/;
  if (cinco.test(C.shadowmap_pars_fragment)) {
    C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(cinco, `shadow = 0.0;
				for ( int dsI = 0; dsI < 12; dsI ++ ) shadow += textureLod( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( dsI, 12, phi ) * radius, shadowCoord.z ), 0.0 );
				shadow /= 12.0;`).replace('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'const float phi = 0.0;');
  } else console.warn('iluminacion.js: el shader de three cambió; la sombra usa el filtro de three');
  for (const k of ['lambert', 'phong', 'standard', 'toon', 'shadow', 'physical']) THREE.ShaderLib[k].uniforms.ventana = { value: VENTANA };
}

/** Las luces se crean una vez y pasan de un caso al siguiente (el mapa de sombras de 2048 px no se repite). */
export function crearLuces({ sombra }) {
  const L = { hemi: new THREE.HemisphereLight(), key: new THREE.DirectionalLight(), fill: new THREE.DirectionalLight(), rim: new THREE.DirectionalLight() };
  const s = L.key.shadow;
  L.key.castShadow = true;
  s.mapSize.set(sombra, sombra);
  Object.assign(s.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 6 });
  s.bias = -0.0004; s.normalBias = 0.014; s.radius = 4.5;
  return L;
}
export function cambiarSombra(luz, lado) {
  const s = luz.shadow;
  if (s.mapSize.x === lado) return;
  s.mapSize.set(lado, lado); s.map?.dispose(); s.map = null;
}

const color = ([r, g, b], c = new THREE.Color()) => c.setRGB(r, g, b);
const _d = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
/** Pone en las luces (y en la ventana de los shaders) los valores del caso. */
export function iluminar(L, id) {
  const E = LUZ[id], { pared, en, hueco: [a0, a1, y0, y1] } = E.ventana, eje = pared === 'x' ? 0 : 2, otro = 2 - eje;
  const c = [0, (y0 + y1) / 2, 0]; c[eje] = en; c[otro] = (a0 + a1) / 2;
  const d = E.sol.hacia.map((x, i) => x - c[i]); // por dónde va el rayo de sol
  const fila = (v, i) => { const q = [0, 0, 0, d[i] / d[eje] * en - c[i]]; q[i] = 1; q[eje] = -d[i] / d[eje]; return v.fromArray(q); };
  fila(VENTANA.a, otro); fila(VENTANA.b, 1);
  VENTANA.m.set((a1 - a0) / 2, (y1 - y0) / 2, PENUMBRA, 0);
  const [min, max] = E.tapa ?? [[0, -9, 0], [0, -9, 0]];
  TAPA.min.fromArray(min); TAPA.max.fromArray(max);
  L.key.position.fromArray(d).normalize().multiplyScalar(-3.6);
  color(E.sol.color, L.key.color); L.key.intensity = E.sol.fuerza * LI;
  // El cielo entra por la misma ventana, más alto que el sol, y sin sombra: dibuja el borde del cuerpo.
  L.rim.position.copy(L.key.position).setY(L.key.position.y * 1.35);
  color(E.cielo.color, L.rim.color); L.rim.intensity = E.cielo.fuerza * LI;
  L.fill.position.set(2.2, 2.4, 2.2); color(E.relleno.color, L.fill.color); L.fill.intensity = E.relleno.fuerza * LI;
  L.hemi.color.set(E.hemi[0]); L.hemi.groundColor.set(E.hemi[1]); L.hemi.intensity = E.hemi[2] * LI;
  L.caso = id;
  return E;
}

/**
 * De cerca (cara, abdomen) la luz se arma como en un rodaje: una suave desde arriba y desde el otro lado, que dibuja la
 * nariz, los labios y los pliegues, y un relleno más débil desde donde mira la cámara. Toda desde la cámara, la cara se veía
 * plana. Sentada, la cara mira al frente y esa luz le quedaría a la espalda: pasa delante de la persona, del lado de la
 * ventana, y el sol baja, porque de lado dejaba sombras sueltas en la mejilla que parecían moretones. Devuelve la exposición.
 */
const ARRIBA = { color: [1, 0.96, 0.9], fuerza: 0.62 };
/** Cuánto se acercó la cámara (0 a 1). La leen los materiales horneados: esa luz también levanta las sombras del piso. */
export const CERCA = { value: 0 };
export function acercarLuz(L, cam, mira) {
  const E = LUZ[L.caso], dist = cam.position.distanceTo(mira), sentada = THREE.MathUtils.smoothstep(mira.y, 0.35, 0.7);
  const k = 1 - THREE.MathUtils.smoothstep(dist, 0.75 + 0.55 * sentada, 2 + 0.8 * sentada); // sentada, también en el plano medio de la conversación
  CERCA.value = k;
  _d.copy(cam.position).sub(mira).setY(0).normalize();
  L.fill.intensity = (E.relleno.fuerza + (E.relleno.cerca - E.relleno.fuerza) * k) * LI;
  L.fill.position.set(2.2 + (_d.x * 2.6 - 2.2) * k, 2.4 + (0.6 - 1.7 * sentada) * k, 2.2 + (_d.z * 2.6 - 2.2) * k); // sentada, más de frente: que llegue a la cara aunque la baje
  L.rim.intensity = (E.cielo.fuerza + (ARRIBA.fuerza - E.cielo.fuerza) * k) * LI;
  color(E.cielo.color, L.rim.color).lerp(color(ARRIBA.color, _c), k);
  const { x, z } = _d, lado = Math.sign(z * L.key.position.x - x * L.key.position.z) || 1, c = Math.cos(0.9), s = Math.sin(0.9) * lado;
  _d.multiplyScalar(-1.5).setY(3).lerp(_v.set((x * c + z * s) * 2.4, 2, (z * c - x * s) * 2.4), sentada);
  L.key.intensity = E.sol.fuerza * LI * (1 - 0.65 * k * sentada);
  L.rim.position.copy(L.key.position).setY(L.key.position.y * 1.35).lerp(_d, k);
  return E.exposicion * (1 - 0.1 * k);
}

/** El cuarto por dentro (medidas de generar_escenarios.py) y desde dónde se mira para sacar su luz de entorno. */
export const CAJA = { min: new THREE.Vector3(-1.45, 0, -1.75), max: new THREE.Vector3(3.4, 2.6, 3.2), desde: new THREE.Vector3(0.1, 0.55, 0) };

/**
 * Luz de entorno sacada del propio cuarto: se mira alrededor desde donde está la persona y eso es lo que rebota y se
 * refleja en la piel, el teléfono y los grifos. Se agrega lo que el cuarto no tiene: el lado abierto por donde mira la cámara.
 */
export function entornoDe(pmrem, id, cuarto) {
  const E = LUZ[id], s = new THREE.Scene();
  s.background = new THREE.Color(E.hemi[0]).multiplyScalar(0.16);
  if (cuarto) s.add(cuarto);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshBasicMaterial({ color: color(E.relleno.color).multiplyScalar(0.6), side: THREE.DoubleSide, toneMapped: false }));
  m.position.set(2.6, 1.5, 2.2); m.lookAt(0, 0.4, 0); s.add(m);
  const t = pmrem.fromScene(s, 0.03, 0.05, 20, { position: CAJA.desde }).texture;
  m.geometry.dispose(); m.material.dispose();
  if (cuarto) s.remove(cuarto);
  return t;
}

/** Entorno de reserva, mientras carga el cuarto o si no carga. */
export const entornoGenerico = (pmrem) => pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
