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
import { CAJA, CERCA, TAPA, VENTANA } from './iluminacion.js';

const LADO = 2.6;      // m que cubre la textura (una persona acostada mide hasta 1.8 m)
const BAJO = 0.04;     // m bajo el piso donde empieza la cámara: el pelo puede quedar hasta 2 cm por debajo
const ALTO = 0.3;      // m sobre el piso a partir de los cuales el cuerpo ya no oscurece
const CAPA = 1;        // capa de three que ve solo las mallas del cuerpo

// Compartidos por todos los materiales horneados: se escriben una vez por cuadro.
const U = { uContacto: { value: null }, uCentro: { value: new THREE.Vector2() }, uLuz: { value: new THREE.Vector3(0, 1, 0) }, uSombraSol: { value: new THREE.Vector3(0.4, 0.4, 0.4) }, ventana: { value: VENTANA }, uCerca: CERCA,
  uCajaMin: { value: CAJA.min }, uCajaMax: { value: CAJA.max }, uDesde: { value: CAJA.desde }, uTapaMin: { value: TAPA.min }, uTapaMax: { value: TAPA.max } };

// El reflejo de cada punto sale de la pared que tiene enfrente. three refleja el entorno como si estuviera en el infinito: la
// ventana salía sobre el piso junto a la bañera, y esa esquina se veía lavada. Lo muy brillante (la ventana) tiene un tope: el
// cuerpo no puede taparle el reflejo, y quedaba una mancha blanca suelta delante de los pies.
const LEE = 'textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) )';
const SALE = 'return envMapColor.rgb * envMapIntensity;'; // la primera es la de getIBLRadiance
const TOPE = 0.6;
const REFLEJO = /* glsl */`
  uniform vec3 uCajaMin, uCajaMax, uDesde;
  vec3 enCaja( vec3 v ) {
    v += vec3( equal( v, vec3( 0.0 ) ) ) * 1e-5;
    vec3 m = max( ( uCajaMin - vMundo ) / v, ( uCajaMax - vMundo ) / v );
    return vMundo + v * min( min( m.x, m.y ), m.z ) - uDesde;
  }
` + THREE.ShaderChunk.envmap_physical_pars_fragment.replace(LEE, LEE.replace('reflectVec', 'enCaja( reflectVec )'))
  .replace(SALE, `envMapColor.rgb *= envMapIntensity; return envMapColor.rgb * pow( 1.0 + pow3( max( envMapColor.r, max( envMapColor.g, envMapColor.b ) ) / ${TOPE.toFixed(2)} ), - 1.0 / 3.0 );`);
if (!REFLEJO.includes('enCaja( reflectVec )') || !REFLEJO.includes('pow3( max( envMapColor.r')) console.warn('sombraContacto.js: el shader de three cambió; el cuarto se refleja como si estuviera en el infinito');

// La sombra del sol sobre el cuarto tiene la orilla más ancha que sobre la persona (1.6 cm), como en la película. Son 24
// muestras fijas, para que no se vea grano, y la luz muy poca no cuenta: el sol que pasa entre los dedos dejaba un punto suelto.
const SOMBRA_PISO = /* glsl */`
  float sombraPiso() {
    float s = 24.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      vec3 c = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
      #ifdef USE_REVERSED_DEPTH_BUFFER
        c.z -= directionalLightShadows[ 0 ].shadowBias;
      #else
        c.z += directionalLightShadows[ 0 ].shadowBias;
      #endif
      if ( receiveShadow && c.z <= 1.0 && c.x >= 0.0 && c.x <= 1.0 && c.y >= 0.0 && c.y <= 1.0 ) {
        s = 0.0;
        for ( int i = 0; i < 24; i ++ ) s += textureLod( directionalShadowMap[ 0 ], vec3( c.xy + vogelDiskSample( i, 24, 0.0 ) * 0.0055, c.z ), 0.0 );
      }
    #endif
    return smoothstep( 0.12, 1.0, s / 24.0 );
  }`;

// Metros que el rayo hacia el sol pasa por dentro del mueble que tapa ese pedazo de piso (la cama del caso 4). Ahí el horneado ya
// está a la sombra: sin esto, la del cuerpo lo oscurecía otra vez y quedaba una mancha negra junto al zapato.
const TAPADO = /* glsl */`
  uniform vec3 uTapaMin, uTapaMax;
  float tapado( vec3 p ) {
    vec3 a = ( uTapaMin - p ) / uLuz, b = ( uTapaMax - p ) / uLuz, i = min( a, b ), f = max( a, b );
    return min( min( f.x, f.y ), f.z ) - max( max( i.x, 0.0 ), max( i.y, i.z ) );
  }`;

/** El material horneado recibe la sombra de contacto y la de la luz principal. Se llama una vez por material. */
export function oscurecerHorneado(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMundo = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;\nuniform sampler2D uContacto;\nuniform vec2 uCentro;\nuniform vec3 uLuz, uSombraSol;\nuniform float uCerca;\nfloat hnSombra = 1.0;')
      .replace('#include <envmap_physical_pars_fragment>', REFLEJO)
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + SOMBRA_PISO + TAPADO)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        {
          // Una cara que no mira a la luz ya está en sombra en el horneado: no se oscurece otra vez.
          float haciaLuz = smoothstep( 0.0, 0.3, dot( inverseTransformDirection( normal, viewMatrix ), uLuz ) );
          // El cuerpo solo da sombra donde llega el sol de la ventana; ahí queda la luz del cuarto (uSombraSol).
          float sol = haciaLuz * solVentana( vMundo );
          float directa = 0.0;
          if ( sol > 0.0 ) directa = ( 1.0 - sombraPiso() ) * sol * ( 1.0 - smoothstep( 0.03, 0.12, tapado( vMundo ) ) );
          vec2 uvC = ( vMundo.xz - uCentro ) / ${LADO.toFixed(1)} + 0.5;
          vec2 c = texture2D( uContacto, uvC ).rg * ( 1.0 - smoothstep( 0.03, 0.1, vMundo.y ) );
          if ( uvC.x < 0.0 || uvC.x > 1.0 || uvC.y < 0.0 || uvC.y > 1.0 ) c = vec2( 0.0 );
          hnSombra = ( 1.0 - 0.7 * c.r ) * ( 1.0 - 0.8 * c.g );
          // De cerca, la luz suave que recibe la persona (acercarLuz) también levanta lo casi negro del cuarto: sin eso, el
          // concreto del callejón se hundía a negro alrededor de la cara. Los demás cuartos casi no cambian.
          totalEmissiveRadiance *= 1.0 + uCerca * 2.2 * exp( - 42.0 * dot( totalEmissiveRadiance, vec3( 0.2126, 0.7152, 0.0722 ) ) );
          totalEmissiveRadiance *= mix( vec3( 1.0 ), uSombraSol, directa ) * hnSombra;
          // El cuarto va un poco menos saturado que la persona (la curva de color aviva los rojos y anaranjados): la mirada
          // va al cuerpo, y el rebote del piso no tiñe la piel. El color de la persona no se toca: es un signo.
          totalEmissiveRadiance = mix( vec3( dot( totalEmissiveRadiance, vec3( 0.2126, 0.7152, 0.0722 ) ) ), totalEmissiveRadiance, 0.82 );
        }`)
      // La luz directa ya está en el horneado. Su reflejo en vivo era una mancha blanca en las losetas que la persona no
      // tapaba; quedan los reflejos del cuarto, y debajo del cuerpo se apagan. Por eso las tres luces ni se calculan: el
      // cuarto llena casi toda la imagen y era lo que más tiempo tomaba.
      .replace('#include <lights_fragment_begin>', '#undef RE_Direct\n#include <lights_fragment_begin>')
      .replace('vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;', 'vec3 totalSpecular = reflectedLight.indirectSpecular * hnSombra;');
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
    /** Compila sus shaders por adelantado (ver compilando() en scene.js). Solo los de estas mallas: con el cuerpo entero compilaba
     *  otra vez los ojos, las cejas y las manos, que aquí no se dibujan. */
    compilar() {
      const rt = R.getRenderTarget();
      R.setRenderTarget(A);
      try { return conMateriales(() => Promise.all(mallas.map((o) => R.compileAsync(o, cam)))); } finally { R.setRenderTarget(rt); }
    },
    dibujar(raices, x, z, luz, sombra) {
      U.uCentro.value.set(x, z); U.uLuz.value.copy(luz).normalize(); U.uSombraSol.value.fromArray(sombra);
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
