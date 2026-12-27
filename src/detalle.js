// Detalle fino de la piel y la tela, y color de cine. Solo cambia lo que se ve.
//
// Piel y tela: a la distancia de la vista de la cara, una textura de 2048 px no alcanza para los poros ni para el hilo de
// la camisa, y todo se veía liso como plástico. Aquí el relieve se calcula en la tarjeta gráfica, en metros y sobre el
// cuerpo en reposo (no se mueve al cambiar de posición, igual que las úlceras). De lejos se apaga solo: un poro más
// pequeño que un píxel solo haría que la imagen titile.
//   - Piel: poros y surcos de unos 0.1 mm, y brillo a parches (la grasa de la piel no es pareja).
//   - Guantes del rescatista: pliegues anchos y suaves del nitrilo, como en la película.
//   - Ropa: hilos cruzados en dos direcciones (ruido estirado: una trama perfecta hacía franjas en la pantalla), y la pelusa que aclara la orilla de la tela cuando se mira de lado.
// No toca el color de la piel: la cianosis de labios, uñas y dedos se ve igual.
//
// Color (REVELADO): el mismo de la película (blender/cine_color.py). AgX pasa la luz a la pantalla sin quemar los brillos ni
// volver neón los colores; después, sombras un poco hacia azul verdoso, luces un poco cálidas y contraste suave en S. Sin
// posproceso va dentro de cada material; con posproceso se aplica una sola vez, al final.
import { BufferAttribute, CustomBlending, DoubleSide, FrontSide, MathUtils, NoBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderChunk, SrcAlphaFactor, Vector2, Vector3 } from 'three';

const RUIDO = `
float dtH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dtN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dtH(i), dtH(i + vec3(1, 0, 0)), f.x), mix(dtH(i + vec3(0, 1, 0)), dtH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(dtH(i + vec3(0, 0, 1)), dtH(i + vec3(1, 0, 1)), f.x), mix(dtH(i + vec3(0, 1, 1)), dtH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 dtRelieve(vec3 pos, vec3 n, float h, float cara) {
  vec3 dx = dFdx(pos), dy = dFdy(pos), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1) * cara;
  // En un doblez muy cerrado la normal queda acostada sobre la cara: ahí el relieve la volteaba y salía una raya negra.
  float k = smoothstep(0.1, 0.45, abs(det) / max(length(cross(dx, dy)), 1e-12));
  return k > 0.0 ? normalize(abs(det) * n - sign(det) * k * (dFdx(h) * r1 + dFdy(h) * r2)) : n;
}
`;
// dtP: metros por píxel. dtK: cuánto detalle cabe a esta distancia (1 de cerca, 0 de lejos).
const PIEL = {
  aspereza: `
  float dtBr = dtN(dtPos * 95.0) * 0.6 + dtN(dtPos * 260.0) * 0.4;
  roughnessFactor = clamp(roughnessFactor * (0.9 + 0.2 * dtBr), 0.05, 1.0); // más contraste parecía piel mojada a parches`,
  normal: `
  float dtK = 1.0 - smoothstep(0.00035, 0.0011, dtP);
  float dtH1 = dtN(dtPos * 1500.0), dtH2 = dtN(dtPos * 620.0 + 7.0);
  normal = dtRelieve(-vViewPosition, normal, (smoothstep(0.1, 0.75, dtH1) * 0.6 + dtH2) * 0.00008 * dtK, faceDirection);`,
  luz: '',
};
// La tela es la de la película (tela en blender/cine.py): arrugas suaves de unos 4 cm, el hilo de 0.8 mm solo de muy cerca y
// el desgaste del color a parches. Con bultos de un centímetro parecía cuero.
const TELA = {
  aspereza: '',
  color: `
  {
    float dtG = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = mix(vec3(dtG), diffuseColor.rgb, 0.84) * (0.84 + 0.22 * (0.65 * dtN(dtPos * 9.0) + 0.35 * dtN(dtPos * 31.0)));
  }`,
  normal: `
  float dtK = 1.0 - smoothstep(0.0025, 0.007, dtP), dtHilo = 1.0 - smoothstep(0.00012, 0.0003, dtP);
  vec3 dtQ = dtPos + 0.014 * dtN(dtPos * 19.0 + 4.0);
  float dtArruga = 0.68 * dtN(dtQ * 24.0) + 0.32 * dtN(dtQ * 57.0 + 2.0);
  normal = dtRelieve(-vViewPosition, normal, dtArruga * 0.0016 * dtK + sin(dtPos.x * 7854.0) * sin(dtPos.y * 7854.0) * 0.00002 * dtHilo, faceDirection);`,
  // Pelusa: el borde de la tela aclara un poco. Con la normal de la malla, no la de los pliegues: si no, brillaba como raso.
  luz: `
  float dtF = pow(1.0 - abs(dot(nonPerturbedNormal, normalize(vViewPosition))), 3.0);
  totalDiffuse *= 1.0 + 0.4 * dtF;`,
};

// Manga de quien ayuda: viene lisa del generador y, con los brazos en primer plano (compresiones), parecía de plástico. Pliegues
// que rodean el brazo, más marcados junto al puño y al codo. dtEje: de la mano al codo.
const MANGA = {
  ...TELA,
  uniformes: 'uniform vec3 dtEje;\n',
  normal: `
  {
    float dtT = dot(dtPos, dtEje), dtLejos = 1.0 - smoothstep(0.003, 0.009, dtP);
    vec3 dtR = dtPos - dtEje * dtT;
    vec3 dtW = dtR * 18.0 + dtEje * (dtT + (2.0 * dtN(dtPos * 6.0) - 0.4) * (dtR.x + dtR.y + dtR.z)) * 40.0; // en diagonal, no en anillos
    float dtF = 1.0 - abs(2.0 * dtN(dtW + 2.0 * dtN(dtPos * 17.0 + 9.0)) - 1.0);
    float dtMas = 0.25 + exp(-pow((dtT - 0.27) / 0.07, 2.0)) + 0.6 * exp(-pow((dtT - 0.06) / 0.035, 2.0));
    dtMas *= smoothstep(0.2, 0.75, dtN(dtPos * 14.0 + 3.0)); // unas partes quedan lisas
    normal = dtRelieve(-vViewPosition, normal, dtF * dtF * 0.0042 * dtMas * dtLejos, faceDirection);
  }${TELA.normal}`,
};

const GUANTE = {
  aspereza: `
  roughnessFactor = clamp(roughnessFactor * (0.86 + 0.28 * dtN(dtPos * 130.0)), 0.05, 1.0);`,
  normal: `
  float dtK = 1.0 - smoothstep(0.0008, 0.0026, dtP), dtPl = 0.0;
  if (dtK > 0.0) {
    vec3 dtQ = dtPos + 0.0035 * sin(dtPos.yzx * 131.0 + dtPos.zxy * 83.0); // los pliegues no van en cuadrícula
    dtPl = (dtN(dtQ * vec3(78.0, 78.0, 46.0)) * 0.0007 + dtN(dtQ * vec3(170.0, 170.0, 100.0) + 3.0) * 0.00016) * dtK;
  }
  normal = dtRelieve(-vViewPosition, normal, dtPl, faceDirection);`,
  luz: '',
};
const DETALLE = { piel: PIEL, tela: TELA, manga: MANGA, guante: GUANTE };

const poner = (s, a, b) => {
  if (!s.includes(a)) { console.warn('detalle.js: el shader de three cambió, falta ' + a); return s; }
  return s.replace(a, b);
};

/** Agrega el detalle fino a un material. metros: metros por unidad de la geometría (las mallas vienen cuantizadas). eje: hacia dónde va el brazo ('manga'). */
export function detalleFino(m, tipo, metros, eje) {
  const D = DETALLE[tipo], antes = m.onBeforeCompile, clave = m.customProgramCacheKey;
  const u = { value: metros };
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    sh.uniforms.dtMetros = u;
    if (eje) sh.uniforms.dtEje = { value: eje.clone().normalize() };
    sh.vertexShader = 'uniform float dtMetros;\nvarying vec3 dtPos;\n' + poner(sh.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n  dtPos = position * dtMetros;');
    let f = (D.uniformes ?? '') + 'varying vec3 dtPos;\n' + poner(sh.fragmentShader, '#include <common>', '#include <common>\n' + RUIDO);
    if (D.color) f = poner(f, '#include <map_fragment>', `#include <map_fragment>${D.color}`);
    f = poner(f, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  float dtP = length(fwidth(dtPos));${D.aspereza}`);
    // Los pliegues de la tela se leen de una copia más pequeña del mapa: con el sol de lado, los bloques de la compresión
    // se veían como grumos.
    const N = tipo === 'tela' ? ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, vNormalMapUv, 1.4 )') : '#include <normal_fragment_maps>';
    f = poner(f, '#include <normal_fragment_maps>', N + D.normal);
    if (D.luz) f = poner(f, 'vec3 totalSpecular =', D.luz + '\n  vec3 totalSpecular =');
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `${clave.call(m)}|detalle-${tipo}`;
}

/** Pone la curva de color en CustomToneMapping de three. Llamar antes de compilar el primer material. */
export function ponerRevelado(THREE) {
  const c = THREE.ShaderChunk, a = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (c.tonemapping_pars_fragment.includes('dspr_revelado')) return THREE.CustomToneMapping;
  if (!c.tonemapping_pars_fragment.includes(a)) return THREE.ACESFilmicToneMapping; // three cambió: queda la curva de antes
  c.tonemapping_pars_fragment = c.tonemapping_pars_fragment.replace(a, `
vec3 CustomToneMapping( vec3 color ) { // dspr_revelado
  const mat3 dentro = mat3( 0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859 );
  const mat3 fuera = mat3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826, - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294, - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 );
  const vec3 lum = vec3( 0.2126, 0.7152, 0.0722 );
  vec3 c = dentro * max( LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * toneMappingExposure ), 0.0 );
  c = agxDefaultContrastApprox( clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 ) );
  c = pow( max( c, 0.0 ), vec3( 1.18 ) );
  c = mix( vec3( dot( c, lum ) ), c, 1.12 );
  c = clamp( LINEAR_REC2020_TO_LINEAR_SRGB * pow( max( fuera * c, 0.0 ), vec3( 2.2 ) ), 0.0, 1.0 );
  c = pow( c, vec3( 0.4545 ) );
  float l = dot( c, lum ), som = pow( clamp( 1.0 - 2.2 * l, 0.0, 1.0 ), 1.5 ), luz = clamp( ( l - 0.45 ) * 1.8, 0.0, 1.0 );
  c = clamp( c + som * vec3( - 0.012, 0.004, 0.018 ) + luz * vec3( 0.020, 0.006, - 0.022 ), 0.0, 1.0 );
  return pow( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.25 ), vec3( 2.2 ) );
}`);
  return THREE.CustomToneMapping;
}

const encadenar = (m, clave, f) => {
  const antes = m.onBeforeCompile, k = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { antes.call(m, sh, r); f(sh); };
  m.customProgramCacheKey = () => `${k.call(m)}|${clave}`;
};

/**
 * Donde la tela o la piel se dobla mucho (la axila, la ingle), un pliegue queda al revés aunque su normal siga mirando hacia
 * afuera. three voltea la normal de toda cara vista por detrás: el pliegue recibía la luz de adentro del cuerpo y parecía un
 * roto negro. Aquí solo se voltea la que de verdad mira hacia adentro, como el interior de una manga.
 */
const CARA = 'gl_FrontFacing ? 1.0 : - 1.0';
export function pliegues(m) {
  encadenar(m, 'pliegues', (sh) => {
    sh.fragmentShader = poner(sh.fragmentShader, '#include <normal_fragment_begin>', poner(ShaderChunk.normal_fragment_begin, CARA, '( gl_FrontFacing || dot( vNormal, vViewPosition ) > 0.0 ) ? 1.0 : - 1.0'));
  });
}

/**
 * Luz dentro de la piel. La luz entra, rebota y sale un poco más allá, sobre todo la roja: el borde entre luz y sombra es
 * suave y algo cálido. Sin eso la piel parece barro. Es muy poco y se apaga donde hay cianosis: los labios y las uñas
 * morados no se calientan. raiz (opcional): color del pelo para el cuero cabelludo (marcarRaizPelo, malla.js), que además se
 * hunde 3 mm: en un personaje la piel atravesaba el pelo. metros: cuánto mide una unidad de la malla. parpado
 * (opcional): { color, cierra } para que el párpado cerrado tenga el tono de la piel que lo rodea (marcarParpados, malla.js).
 */
export function pielViva(THREE, m, { raiz = null, metros = 1, parpado = null } = {}) {
  const canoso = raiz && raiz.g > 0.1;
  encadenar(m, 'piel-viva' + (raiz ? '-raiz' : '') + (parpado ? '-parpado' : '') + (canoso ? '-canoso' : ''), (sh) => {
    const C = THREE.ShaderChunk;
    const luces = poner(C.lights_physical_pars_fragment, 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', `
	vec3 dvAncho = vec3( 0.15, 0.08, 0.055 );
	vec3 dvLuz = max( ( vec3( dot( geometryNormal, directLight.direction ) ) + dvAncho ) / ( ( 1.0 + dvAncho ) * ( 1.0 + dvAncho ) ), 0.0 );
	reflectedLight.directDiffuse += dvLuz * directLight.color * diffuseBRDF * ( 1.0 - F );`);
    // La penumbra de la sombra también se tiñe: el rojo llega un poco más adentro.
    let inicio = C.lights_fragment_begin;
    const a = /directLight\.color \*= (getShadow\( directionalShadowMap\[ i \][^;]*);/; // como la deja ponerSol (iluminacion.js)
    // El pelo no le hace sombra a su propia raíz: con el pelo blanco quedaba una franja oscura sobre la frente.
    const s = raiz ? 'mix( $1, 1.0, 0.85 * smoothstep( 0.1, 0.7, vRaiz ) )' : '$1';
    if (a.test(inicio)) inicio = inicio.replace(a, `{ float dvS = ${s}; directLight.color *= pow( vec3( dvS ), vec3( 0.86, 1.0, 1.04 ) ); }`);
    else console.warn('detalle.js: el shader de three cambió, falta la sombra');
    let f = poner(sh.fragmentShader, '#include <lights_physical_pars_fragment>', luces);
    f = poner(f, '#include <lights_fragment_begin>', inicio);
    if (raiz) {
      // Entre canas se ve la piel. El castaño brilla: con su color de base, la raíz se veía como una raya oscura.
      const castano = canoso ? 0 : MathUtils.smoothstep(raiz.g, 0.02, 0.045);
      // La textura de piel trae pintado pelo negro recién cortado: bajo las canas se cambia por piel con muy poco gris.
      sh.uniforms.dvRaiz = { value: canoso && parpado ? parpado.color.clone().lerp(raiz, 0.1).multiplyScalar(1.05) : raiz.clone().multiplyScalar(0.8 * MathUtils.lerp(oscuroDePelo(raiz), 1.5, castano)) };
      sh.uniforms.dvFuerza = { value: canoso ? (parpado ? new Vector3(0.9, 0.95, 0) : new Vector3(0.3, 0.35, 0)) : new Vector3(0.75, 0.95 - 0.1 * castano, 0.85) };
      // El hundido va como valor de cada persona: el programa del shader se comparte entre todas.
      sh.uniforms.dvHunde = { value: 0.003 / metros };
      sh.vertexShader = 'attribute float raizPelo;\nuniform float dvHunde;\nvarying float vRaiz;\n' + poner(sh.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>
  vRaiz = raizPelo; transformed -= normalize( normal ) * raizPelo * dvHunde;`);
      f = 'uniform vec3 dvRaiz;\nuniform vec3 dvFuerza;\nvarying float vRaiz;\n' + poner(poner(f, 'vec3 totalSpecular =', `{ float dvB = 1.0 - dvFuerza.z * smoothstep( 0.2, 0.9, vRaiz ); reflectedLight.directSpecular *= dvB; reflectedLight.indirectSpecular *= dvB; }
  vec3 totalSpecular =`), '#include <map_fragment>', `#include <map_fragment>
  { // pelo por pelo: hacia la frente quedan cada vez menos, y junto al pelo casi no se ve piel. Con un tono parejo se veía
    // la orilla de una gorra; con piel entre medio, una franja gris
    float dvN = 0.65 * mix( 0.5, dtN( dtPos * vec3( 1900.0, 900.0, 1900.0 ) ), 1.0 - smoothstep( 0.0004, 0.0012, length( fwidth( dtPos ) ) ) ) + 0.35 * dtN( dtPos * 340.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, dvRaiz, smoothstep( dvN * 0.75, dvN * 0.75 + 0.45, vRaiz ) * mix( dvFuerza.x, dvFuerza.y, smoothstep( 0.45, 0.9, vRaiz ) ) );
  }`);
    }
    if (parpado) {
      // La misma textura trae pintado el pelo hasta la frente. Con canas y entradas se veía un parche oscuro en las sienes: ahí se
      // aclara lo que esté más oscuro que la piel. El cuero cabelludo es esa zona de la textura de MakeHuman, igual en todas.
      sh.uniforms.dvParpado = { value: parpado.color }; sh.uniforms.dvCierra = { value: parpado.cierra };
      sh.vertexShader = 'attribute float parpado;\nattribute vec3 normalCerrado;\nuniform vec2 dvCierra;\nvarying float vParpado;\n' + poner(poner(sh.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n  vParpado = parpado;'),
        '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = mix( objectNormal, normalCerrado, parpado > 0.0 ? dvCierra.x : dvCierra.y );');
      f = 'uniform vec3 dvParpado;\nuniform vec2 dvCierra;\nvarying float vParpado;\n' + poner(f, '#include <map_fragment>', `#include <map_fragment>
  ${ canoso ? `{
    float dvC = step( 0.64, vMapUv.x ) * ( 1.0 - smoothstep( 0.78, 0.815, vMapUv.x ) ) * ( 1.0 - step( 0.79, vMapUv.y ) );
    float dvO = dot( diffuseColor.rgb, vec3( 0.333 ) ) / max( 0.002, dot( dvParpado, vec3( 0.333 ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, dvParpado, dvC * ( 1.0 - smoothstep( 0.72, 0.98, dvO ) ) );
  }` : '' }
  { // queda algo de la claridad que traía, para que se sigan viendo los pliegues
    float dvP = vParpado > 0.0 ? vParpado * dvCierra.x : - vParpado * dvCierra.y;
    float dvK = dot( diffuseColor.rgb, vec3( 0.333 ) ) / max( 0.002, dot( dvParpado, vec3( 0.333 ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, dvParpado * mix( 0.9, dvK, 0.25 ), dvP * 0.85 );
  }`);
    }
    sh.fragmentShader = f;
  });
}

/**
 * Cejas: láminas pegadas a la frente. La película casi transparente que hay entre los pelos brillaba y se veía como un
 * parche claro al mirarlas de lado. Quedan solo los pelos, sin brillo, y la lámina se desvanece vista de canto. En las
 * cejas canosas la película es más tupida y pide un corte más alto (canosa).
 */
export function cejas(m, canosa = false) {
  encadenar(m, 'cejas' + (canosa ? '-canosas' : ''), (sh) => {
    let f = poner(sh.fragmentShader, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  diffuseColor.a *= smoothstep( ${ canosa ? '0.3, 0.85' : '0.18, 0.55' }, diffuseColor.a ) * smoothstep( 0.03, 0.2, abs( dot( normal, normalize( vViewPosition ) ) ) );`);
    f = poner(f, 'vec3 totalSpecular =', 'reflectedLight.directSpecular *= 0.0; reflectedLight.indirectSpecular *= 0.0;\n  vec3 totalSpecular =');
    sh.fragmentShader = f;
  });
}

/**
 * Para decidir qué tapa a qué, la malla cuenta como si estuviera unos milímetros más cerca de la cámara; no se mueve de
 * lugar. Es para la correa del reloj: al doblar la muñeca, los pliegues del puño la tapaban a pedazos.
 */
export function porEncima(m, metros) {
  encadenar(m, 'encima-' + metros, (sh) => {
    sh.vertexShader = poner(sh.vertexShader, '#include <project_vertex>', `#include <project_vertex>
  { vec4 peC = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - ${ metros.toFixed(4) } / length( mvPosition.xyz ) ), 1.0 ); gl_Position.z = peC.z / peC.w * gl_Position.w; }`);
  });
}

/**
 * Hilos de saliva. Más finos que un píxel salían como una línea de puntos: aquí ninguno mide menos de un píxel. En el medio
 * cuelgan hacia el piso. Devuelve los valores que scene.js cambia en cada cuadro: cae (hacia dónde y cuánto, en el marco del
 * hilo), alto (dónde está el extremo de arriba y cuánto está estirado) y fino (metros por medio píxel, a un metro).
 */
export function hilosDeSaliva(m) {
  const u = { saCae: { value: new Vector3() }, saAlto: { value: new Vector2(1, 1) }, saFino: { value: 0 } };
  encadenar(m, 'saliva', (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'uniform vec3 saCae;\nuniform vec2 saAlto;\nuniform float saFino;\n' + poner(poner(sh.vertexShader, '#include <morphtarget_vertex>', `#include <morphtarget_vertex>
  { float saT = clamp( ( saAlto.x - transformed.y ) / saAlto.y, 0.0, 1.0 ); transformed += saCae * ( 4.0 * saT * ( 1.0 - saT ) ); }`),
      '#include <project_vertex>', `#include <project_vertex>
  mvPosition.xyz -= normalize( transformedNormal ) * mvPosition.z * saFino; gl_Position = projectionMatrix * mvPosition;`);
  });
  return { cae: u.saCae.value, alto: u.saAlto.value, fino: u.saFino };
}

/**
 * Material que se puede ver a medias y aun así guarda su profundidad. El color se mezcla como siempre; en el alfa de la imagen
 * queda 1 + cuánto se ve. Sin ese dato el posproceso trataba como sólida la parte casi transparente de la manga: en la vista
 * general terminaba en un corte recto, sin la bruma de la ventana.
 */
export function translucida(m) {
  m.transparent = true; m.depthWrite = true; m.blending = CustomBlending;
  m.blendSrc = SrcAlphaFactor; m.blendDst = OneMinusSrcAlphaFactor; m.blendSrcAlpha = OneFactor; m.blendDstAlpha = OneFactor;
}
/**
 * Un material translucida() que ya se ve entero se dibuja como sólido y antes que el cuerpo: así la tarjeta gráfica no dibuja
 * también lo que queda detrás. Con todo transparente, abrir las vías aéreas costaba 3 ms por cuadro. Es el mismo programa de
 * shader; con la mezcla normal, three compilaba otro a mitad de la acción.
 */
export const solido = (m, si) => { m.transparent = !si; m.blending = si ? NoBlending : CustomBlending; };

/**
 * Plástico transparente (la cúpula de la mascarilla). Casi no tiñe lo que tiene detrás: los labios se ven con su color. Lo que
 * se nota es la orilla, más cerrada cuando se mira de lado, y el brillo, que no depende de cuánto se ve el plástico.
 */
export function plasticoClaro(m) {
  m.transparent = true; m.depthWrite = false; m.side = DoubleSide; m.forceSinglePass = true; m.premultipliedAlpha = true;
  encadenar(m, 'plastico', (sh) => {
    sh.fragmentShader = poner(poner(sh.fragmentShader, '#include <opaque_fragment>', `
  float pcA = opacity * ( 0.05 + 0.5 * pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 3.0 ) );
  gl_FragColor = vec4( totalDiffuse * pcA + totalSpecular * opacity, pcA );`), '#include <premultiplied_alpha_fragment>', '');
  });
}

/**
 * Desvanece las mangas del rescatista hacia el codo. `largo`: dónde queda cada punto, de la mano (0) al codo (1). Devuelve
 * [desde, hasta], por si el tramo cambia mientras se ve la mano.
 */
export function desvanecer(o, largo) {
  const g = o.geometry, m = o.material, i = g.index.array, caras = [], rango = new Vector2(0.35, 0.9);
  g.setAttribute('aLargo', new BufferAttribute(largo, 1));
  // Las caras se dibujan de la mano hacia el codo. En otro orden, el codo, casi transparente pero más cerca de la cámara,
  // taparía el resto de la manga.
  for (let k = 0; k < i.length; k += 3) caras.push([Math.min(largo[i[k]], largo[i[k + 1]], largo[i[k + 2]]), i[k], i[k + 1], i[k + 2]]);
  caras.sort((x, y) => x[0] - y[0]).forEach((f, k) => i.set(f.slice(1), k * 3));
  g.index.needsUpdate = true;
  translucida(m); m.side = FrontSide; o.renderOrder = 2;
  encadenar(m, 'desvanecer', (sh) => {
    sh.uniforms.dsRango = { value: rango };
    sh.vertexShader = 'attribute float aLargo;\nvarying float dsT;\n' + poner(sh.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\n  dsT = aLargo;');
    sh.fragmentShader = 'uniform vec2 dsRango;\nvarying float dsT;\n' + poner(sh.fragmentShader, '#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= 1.0 - smoothstep( dsRango.x, dsRango.y, dsT );\n  if ( diffuseColor.a < 0.01 ) discard;');
  });
  return rango;
}

// Por dentro (la cara que da al cuello o a la espalda) el pelo queda en sombra. Recibía tanta luz como por fuera y, con la
// persona de lado, el pelo largo parecía humo. El canoso deja pasar más luz: con la misma sombra se le veía una orilla negra.
// MakeHuman pinta el forro de negro y, por los huecos junto a la oreja y la frente, el pelo castaño y el canoso mostraban
// una mancha: por dentro se usa el color medio del pelo (cbFondo).
// Las normales de los dos lados miran hacia afuera (normalesDePelo, malla.js).
const PELO_FORRO = `
  float cbFuera = smoothstep( - 0.45, 0.1, dot( normalize( vNormal ), normalize( vViewPosition ) ) );
  diffuseColor.rgb = mix( cbFondo, diffuseColor.rgb, cbFuera );`;
const PELO_POR_DENTRO = `
  {
    float cbDentro = mix( 0.2 + 0.45 * smoothstep( 0.08, 0.3, dot( cbFondo, vec3( 0.2126, 0.7152, 0.0722 ) ) ), 1.0, cbFuera );
    totalDiffuse = max( totalDiffuse * cbDentro, diffuseColor.rgb * mix( 0.8, 0.3, cbFuera ) ); reflectedLight.directSpecular *= cbDentro; reflectedLight.indirectSpecular *= cbDentro;
  }`;
const PELO_DOS_CARAS = ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '');
const fondoDePelo = (color) => ({ value: color.clone().multiplyScalar(oscuroDePelo(color)) });

/** El cabello en calidad baja: un solo volumen, en sombra por dentro. */
export function cabelloSimple(m, color) {
  encadenar(m, 'cabello-simple', (sh) => {
    sh.uniforms.cbFondo = fondoDePelo(color);
    let f = 'uniform vec3 cbFondo;\n' + poner(sh.fragmentShader, '#include <normal_fragment_begin>', PELO_DOS_CARAS);
    f = poner(f, '#include <map_fragment>', '#include <map_fragment>' + PELO_FORRO);
    sh.fragmentShader = poner(f, 'vec3 totalSpecular =', PELO_POR_DENTRO + '\n  reflectedLight.directSpecular *= 0.3;\n  vec3 totalSpecular =');
  });
}

/**
 * Cabello: el relieve de los mechones sale de la misma textura, el brillo corre a lo largo del pelo (Kajiya y Kay, 1989) y
 * no como en una bola de plástico, y la luz entra un poco por los bordes. Con alphaToCoverage las puntas se deshacen en
 * vez de terminar en una orilla recortada. color: el promedio de la textura (colorPromedio, malla.js); el tono se acerca a
 * él porque las texturas de MakeHuman tienen zonas verdosas. El pelo negro de esas texturas es gris oscuro y al sol se veía
 * canoso: oscuroDePelo lo lleva a negro de verdad y deja igual el rubio y el gris. El castaño baja solo un poco (los negros
 * miden 0.02 o menos; el castaño, 0.05): más oscuro, con poca luz se leía negro.
 */
export function oscuroDePelo(color) {
  const l = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b, t = Math.min(1, Math.max(0, (l - 0.02) / 0.055));
  return 0.22 + 0.78 * t * t * (3 - 2 * t);
}
export function cabello(m, color) {
  encadenar(m, 'cabello', (sh) => {
    sh.uniforms.cbColor = { value: color }; sh.uniforms.cbOscuro = { value: oscuroDePelo(color) }; sh.uniforms.cbFondo = fondoDePelo(color);
    sh.vertexShader = 'attribute vec4 hebra;\nvarying vec4 vHebra;\n' + poner(sh.vertexShader, '#include <skinnormal_vertex>', `#include <skinnormal_vertex>
  vHebra = vec4( hebra.xyz, 0.0 );
  #ifdef USE_SKINNING
    vHebra = skinMatrix * vHebra;
  #endif
  vHebra = vec4( normalize( mat3( modelViewMatrix ) * vHebra.xyz ), hebra.w );`);
    let f = 'uniform vec3 cbColor, cbFondo; uniform float cbOscuro; varying vec4 vHebra;\n' + poner(sh.fragmentShader, '#include <common>', '#include <common>\n' + RUIDO);
    // Una lámina de pelo no le hace sombra a la de al lado (quedaban parches con orillas rectas): solo cuenta lo que está a
    // más de 1.5 cm hacia el sol, como un brazo o la misma cabeza.
    // El brillo de cada luz se suma aquí mismo, con la sombra y la ventana ya contadas: si no, brillaba en la oscuridad.
    f = poner(f, '#include <lights_fragment_begin>', 'vec3 cbBrillo = vec3( 0.0 );\n' + ShaderChunk.lights_fragment_begin.replace('directionalLightShadow.shadowBias', '( directionalLightShadow.shadowBias - 0.003 )')
      .replace(/directionalLight = directionalLights\[ i \];[\s\S]*?RE_Direct\([^;]*;/, (t) => `${ t }
    {
      vec3 cbH = normalize( directLight.direction + geometryViewDir );
      float cbTH = dot( normalize( cbT + normal * ( cbL * 0.5 - 0.12 ) ), cbH ), cbS = sqrt( max( 0.0, 1.0 - cbTH * cbTH ) );
      float cbCara = smoothstep( - 0.25, 0.4, dot( normal, directLight.direction ) ) * smoothstep( 0.67, 0.95, vHebra.w ); // el pelo rizado no tiene un brillo corrido
      cbBrillo += directLight.color * cbCara * ( 0.15 + 2.6 * cbP ) * ( 0.004 * pow( cbS, 70.0 ) + diffuseColor.rgb * 0.07 * pow( cbS, 14.0 ) );
    }`));
    // Las dos caras de cada lámina miran hacia afuera (normalesDePelo, malla.js).
    f = poner(f, '#include <normal_fragment_begin>', PELO_DOS_CARAS);
    f = poner(f, '#include <map_fragment>', `#include <map_fragment>
  {
    // La orilla se deshace pelo por pelo en vez de terminar en un recorte: cada hebra (a lo largo de v) llega hasta un punto
    // distinto. El ancho de la orilla sale de una copia pequeña de la textura. Solo de cerca: de lejos abriría huecos.
    vec2 cbT2 = vMapUv * vec2( textureSize( map, 0 ) );
    float cbCerca = 1.0 - smoothstep( 0.8, 2.2, log2( max( length( dFdx( cbT2 ) ), length( dFdy( cbT2 ) ) ) ) );
    if ( cbCerca > 0.0 ) {
      float cbF = fwidth( vMapUv.x * 1500.0 );
      float cbH = 0.55 * mix( 0.5, dtN( vec3( vMapUv.x * 1500.0, vMapUv.y * 17.0, 1.0 ) ), 1.0 - smoothstep( 0.5, 1.6, cbF ) ) + 0.3 * dtN( vec3( vMapUv.x * 380.0, vMapUv.y * 21.0, 4.0 ) );
      diffuseColor.a *= mix( 1.0, smoothstep( cbH, cbH + 0.3, textureLod( map, vMapUv, 3.5 ).a ), cbCerca );
    }
    const vec3 cbY3 = vec3( 0.2126, 0.7152, 0.0722 );
    diffuseColor.rgb = mix( diffuseColor.rgb, cbColor * dot( diffuseColor.rgb, cbY3 ) / max( 0.002, dot( cbColor, cbY3 ) ), 0.75 ) * cbOscuro;
  }${ PELO_FORRO }`);
    f = poner(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float cbL = dot( texture2D( map, vMapUv ).rgb, vec3( 0.333 ) );
  vec3 cbX = dFdx( - vViewPosition ), cbY = dFdy( - vViewPosition );
  vec3 cbT = length( vHebra.xyz ) > 0.0 ? normalize( vHebra.xyz ) : vec3( 0.0, 1.0, 0.0 ); // el largo del mechón (normalesDePelo)
  float cbP = dtN( vec3( vMapUv.x * 420.0, vMapUv.y * 26.0, 1.0 ) ); // brillo de cada hebra; de lejos, el promedio
  cbP = mix( 0.33, cbP * cbP, 1.0 - smoothstep( 0.3, 1.0, fwidth( vMapUv.x * 420.0 ) ) );
  vec3 cbN = cross( cbY, normal ), cbM = cross( normal, cbX ); float cbD = dot( cbX, cbN );
  vec2 cbG = clamp( vec2( dFdx( cbL ), dFdy( cbL ) ), - 0.25, 0.25 ) * 0.0022;
  normal = normalize( abs( cbD ) * normal - sign( cbD ) * ( cbG.x * cbN + cbG.y * cbM ) );`);
    f = poner(f, 'vec3 totalSpecular =', `
  // El brillo de una superficie lisa dejaba canoso el pelo negro y, a contraluz, el largo parecía humo: queda solo en el
  // rizado, que no tiene un brillo propio.
  reflectedLight.directSpecular = reflectedLight.directSpecular * 0.2 * ( 1.0 - smoothstep( 0.67, 0.95, vHebra.w ) ) + cbBrillo;
  reflectedLight.indirectSpecular *= 0.35; // el pelo no refleja el cuarto como una superficie lisa
  { // La luz del cuarto corre por las hebras: sin esto, en la sombra el pelo negro era una silueta.
    float cbF = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
    reflectedLight.indirectSpecular += irradiance * RECIPROCAL_PI * ( 0.02 + 0.11 * cbP + 0.03 * cbF * cbF );
  }
${ PELO_POR_DENTRO }
  vec3 totalSpecular =`);
    sh.fragmentShader = f;
  });
}

/**
 * Grano fino para el cuarto horneado. De cerca (la cara, las manos), a la textura del piso le tocan unos 0.6 texeles por
 * milímetro y se ve borrosa: aquí se le suma el grano que le falta, solo de cerca. tipo sale del nombre del material.
 */
const GRANO = {
  madera: { luz: 0.16, eje: 'vec3( 70.0, 900.0, 900.0 )' },
  concreto: { luz: 0.3, eje: 'vec3( 1100.0 )' },
  tela: { luz: 0.34, eje: 'vec3( 1300.0, 500.0, 1300.0 )' },
};
export const tipoDeGrano = (nombre) => (/madera|Mesa|Mueble/i.test(nombre) ? 'madera' : /concreto|ladrillo|Carton/i.test(nombre) ? 'concreto' : /Alfombra/i.test(nombre) ? 'tela' : null);
export function granoFino(m, tipo) {
  const G = GRANO[tipo];
  encadenar(m, 'grano-' + tipo, (sh) => {
    let f = poner(sh.fragmentShader, '#include <common>', '#include <common>\n' + RUIDO);
    f = poner(f, '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  {
    float gP = length( fwidth( vMundo ) ), gK = 1.0 - smoothstep( 0.0005, 0.0016, gP );
    if ( gK > 0.0 ) { vec3 gX = vMundo * ${G.eje}; float gN = dtN( gX ) * 0.6 + dtN( gX * 0.41 + 3.0 ) * 0.4; totalEmissiveRadiance *= 1.0 + ( gN - 0.5 ) * ${G.luz.toFixed(2)} * gK; }
  }`);
    sh.fragmentShader = f;
  });
}
