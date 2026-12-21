// Sombra de contacto del cuerpo sobre el escenario horneado (solo visual).
//
// La luz del escenario viene horneada, así que el piso no sabe que hay una persona encima. Antes había un óvalo
// oscuro genérico y un plano a ras del piso para la sombra: ninguno seguía la forma del cuerpo y los dos quedaban
// debajo de las alfombras (1.2 cm), donde no se veía sombra. Ahora:
//   1. El cuerpo se dibuja desde abajo en una textura pequeña: cuanto más cerca del piso, más oscuro.
//   2. Se suaviza en dos anchos: uno corto (donde toca) y uno ancho (la luz que el cuerpo tapa alrededor).
//   3. Los materiales horneados la leen en su shader (oscurecerHorneado), junto con la sombra de la luz principal.
//      Así cae sobre el piso, la alfombra o el costado de un mueble, según lo que haya debajo.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const LADO = 2.6;      // m que cubre la textura (una persona acostada mide hasta 1.8 m)
const BAJO = 0.04;     // m bajo el piso donde empieza la cámara: el pelo puede quedar hasta 2 cm por debajo
const ALTO = 0.3;      // m sobre el piso a partir de los cuales el cuerpo ya no oscurece
const CAPA = 1;        // capa de three que ve solo las mallas del cuerpo

// Compartidos por todos los materiales horneados: se escriben una vez por cuadro.
const U = { uContacto: { value: null }, uCentro: { value: new THREE.Vector2() }, uLuz: { value: new THREE.Vector3(0, 1, 0) } };

/** El material horneado recibe la sombra de contacto y la de la luz principal. Se llama una vez por material. */
export function oscurecerHorneado(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMundo = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;\nuniform sampler2D uContacto;\nuniform vec2 uCentro;\nuniform vec3 uLuz;')
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        {
          // Una cara que no mira a la luz ya está en sombra en el horneado: no se oscurece otra vez.
          float haciaLuz = smoothstep( 0.0, 0.3, dot( inverseTransformDirection( normal, viewMatrix ), uLuz ) );
          float directa = haciaLuz > 0.0 ? ( 1.0 - getShadowMask() ) * haciaLuz : 0.0;
          vec2 uvC = ( vMundo.xz - uCentro ) / ${LADO.toFixed(1)} + 0.5;
          vec2 c = texture2D( uContacto, uvC ).rg * ( 1.0 - smoothstep( 0.03, 0.1, vMundo.y ) );
          if ( uvC.x < 0.0 || uvC.x > 1.0 || uvC.y < 0.0 || uvC.y > 1.0 ) c = vec2( 0.0 );
          totalEmissiveRadiance *= ( 1.0 - 0.6 * directa ) * ( 1.0 - 0.7 * c.r ) * ( 1.0 - 0.8 * c.g );
        }`);
  };
  m.customProgramCacheKey = () => 'horneado-contacto';
  m.needsUpdate = true;
}

export function crearSombraContacto(R, { lado = 512 } = {}) {
  const opciones = { depthBuffer: true, generateMipmaps: false };
  const A = new THREE.WebGLRenderTarget(lado, lado, opciones);
  const B = new THREE.WebGLRenderTarget(lado, lado, { ...opciones, depthBuffer: false });
  U.uContacto.value = A.texture;
  // Mira hacia arriba desde debajo del piso: x de la imagen = x del mundo, y de la imagen = z del mundo.
  const cam = new THREE.OrthographicCamera(-LADO / 2, LADO / 2, LADO / 2, -LADO / 2, 0, BAJO + ALTO);
  cam.up.set(0, 0, 1); cam.layers.set(CAPA);

  // Un material por tipo de malla (con huesos o sin ellos, y cantidad de claves de forma), como profundidadPersona en scene.js: si no, three busca otra vez
  // el programa de shader al pasar de una malla a otra. r = casi tocando el piso, g = cerca del piso.
  const porClaves = new Map();
  function material(o) {
    const n = `${o.isSkinnedMesh ? 'h' : ''}${o.geometry.morphAttributes.position?.length ?? 0}`;
    if (!porClaves.has(n)) {
      const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
      m.onBeforeCompile = (s) => {
        s.fragmentShader = `void main() {
          float h = max( 0.0, gl_FragCoord.z * ${(BAJO + ALTO).toFixed(3)} - ${BAJO.toFixed(3)} );
          gl_FragColor = vec4( exp( - h / 0.025 ), pow( max( 0.0, 1.0 - h / ${ALTO.toFixed(3)} ), 1.6 ), 0.0, 1.0 );
        }`;
      };
      m.customProgramCacheKey = () => 'contacto';
      porClaves.set(n, m);
    }
    return porClaves.get(n);
  }

  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, paso: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: /* glsl */`
      uniform sampler2D t; uniform vec2 paso; varying vec2 vUv;
      void main() {
        vec2 c = vec2( 0.0 ); float total = 0.0;
        for ( int i = - 7; i <= 7; i ++ ) {
          float k = float( i ), w = exp( - k * k / 18.0 );
          c.r += texture2D( t, vUv + paso * k * 0.0022 ).r * w; // unos 1.5 cm a cada lado
          c.g += texture2D( t, vUv + paso * k * 0.0075 ).g * w; // unos 6 cm
          total += w;
        }
        gl_FragColor = vec4( c / total, 0.0, 1.0 );
      }`,
    depthTest: false, depthWrite: false, toneMapped: false,
  }));

  const negro = new THREE.Color(0), antes = new THREE.Color();
  let mallas = [];
  function conMateriales(f) {
    const orig = mallas.map((o) => o.material);
    mallas.forEach((o) => { o.material = material(o); });
    try { return f(); } finally { mallas.forEach((o, i) => { o.material = orig[i]; }); }
  }

  return {
    /** Mallas que dan sombra: el cuerpo (piel, ropa, pelo, zapatos), el teléfono y el kit. */
    mallas(lista) { mallas = lista; for (const o of lista) o.layers.enable(CAPA); },
    /** Compila sus shaders por adelantado (ver compilando() en scene.js). */
    compilar(raices) {
      const rt = R.getRenderTarget();
      R.setRenderTarget(A);
      try { return conMateriales(() => Promise.all(raices.map((o) => R.compileAsync(o, cam)))); } finally { R.setRenderTarget(rt); }
    },
    dibujar(raices, x, z, luz) {
      U.uCentro.value.set(x, z); U.uLuz.value.copy(luz).normalize();
      cam.position.set(x, -BAJO, z); cam.lookAt(x, 1, z);
      const rt = R.getRenderTarget(), alfa = R.getClearAlpha();
      R.getClearColor(antes); R.setClearColor(negro, 1);
      R.setRenderTarget(A); R.clear();
      const limpia = R.autoClear; R.autoClear = false;
      conMateriales(() => { for (const o of raices) if (o.visible) R.render(o, cam); });
      R.autoClear = limpia;
      const m = quad.material.uniforms;
      R.setRenderTarget(B); m.t.value = A.texture; m.paso.value.set(1, 0); quad.render(R);
      R.setRenderTarget(A); m.t.value = B.texture; m.paso.value.set(0, 1); quad.render(R);
      R.setRenderTarget(rt); R.setClearColor(antes, alfa);
    },
  };
}
