// ================= Escena 3D (Three.js moderno, ES modules) =================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
// Geometría comprimida con scripts/comprimir.js. Sin useWorkers(): decodifica en el hilo principal, sin Worker ni blob:.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ESCENARIOS, buildSet, contactShadow, vomitPuddle } from './ambiente.js';
import { apoyarMaterial, marcarApoyo } from './apoyo.js';
import { crearVigia, NIVELES, nivelPedido, siguiente } from './calidad.js';
import { LUZ, acercarLuz, cambiarSombra, crearLuces, entornoDe, entornoGenerico, iluminar, ponerSol } from './iluminacion.js';
import { caerPelo, pesoDelPelo } from './pelo.js';
import { aLoLargo, colorPromedio, emparejarPesos, escogerPiezas, fosasNasales, marcarBoca, marcarParpados, marcarRaizPelo, normalesDePelo, pegarPelo, peinarOrejas, redondear, rellenarNegro, separarCapas, suavizar as suavizarMalla, verticesBase } from './malla.js';
import { crearPosproceso } from './posproceso.js';
import { crearSombraContacto, oscurecerHorneado } from './sombraContacto.js';
import { arrastro, crearTurnos, DESDE_LA_CABEZA, ENTRADA, vistaFija } from './camara.js';
import { avanceParte, compresion, duracionCambio, jadeo, minimoTiron, parpadeo, resorte, respiracion, respiracionDeRescate, sacudida, tipoDeCambio } from './movimiento.js';
import { cabello, cabelloSimple, cejas, desvanecer, detalleFino, granoFino, hilosDeSaliva, oscuroDePelo, pielViva, pliegues, ponerRevelado, porEncima, tipoDeGrano } from './detalle.js';
import { colocar, crearMano, enMomento, medirContactos } from './manos.js';
import { crearMascarilla } from './mascarilla.js';
import { agregarControles, CONTROLES, crearMirada, girarOjos, moverCara, pesosDe } from './cara.js';
import { medirUlceras, ULCERAS_DECL, ULCERAS_COLOR } from './ulceras.js';

// Calidad de la imagen: alta, media o baja (calidad.js). Se empieza en alta y baja sola si el equipo no llega;
// `?calidad=` en la dirección la fija. Los efectos que se deciden al armar un material (grano fino, malla suavizada)
// quedan como estaban cuando se cargó el modelo.
const PEDIDO = typeof location === 'undefined' ? null : nivelPedido(location.search);
let nivel = PEDIDO ?? 'alta', CALIDAD = NIVELES[nivel];

export const Scene3D = (() => {
  let R, scene, cam, libre, controls, clock, person, props = {}, ready = false, setGroup = null;
  let contenedor = null, observador = null; // dónde está el lienzo ahora
  let oyente = null; // quien recibe cada cuadro para ponerle sonido (escuchar)
  let nalox = null; // animación de la naloxona en curso
  let naloxEspera = null; // { fijo }: se dio la dosis mientras la persona todavía cambiaba de posición
  let arcada = null; // boca abierta y saliva antes del charco (animarArcada)
  let escenarioGLB = false; // el escenario a la vista es el horneado (true) o el procedural de respaldo (false)
  let camGoal = null; // { pos, target, tiempo } a donde va la cámara; tiempo: segundos del resorte (movimiento.js)
  const velCam = [new THREE.Vector3(), new THREE.Vector3()]; // con qué velocidad van la posición y el punto al que mira
  const turnos = crearTurnos(); // quién tiene la cámara: la persona usuaria o lo que se está viendo de cerca (camara.js)
  const state = { pose: 'supine', anim: 'none', rr: 0, arrest: false, cyan: 0, cons: 0, vomit: false, phone: false, dosesUsed: 0, dosisAplicadas: 0, t: 0, pupil: 3.8, agit: 0, emocion: null };
  const D = Math.PI / 180, _uno = new THREE.Quaternion();
  let envMap = null; // luz de entorno a la vista: la del cuarto (entornoDe) o, mientras carga, la genérica
  const entornos = {}; // caso -> luz de entorno sacada de su cuarto
  let luces = null; // hemi, key, fill, rim (iluminacion.js): se crean con el renderer y se reusan en cada caso
  let post = null; // posproceso (posproceso.js), si el nivel de calidad lo usa
  const vigia = crearVigia();

  const SKIN = new THREE.Color('#9a6647'), SKIN_CY = new THREE.Color('#8b8798');
  const LIPS = new THREE.Color('#9b4d47'), LIPS_CY = new THREE.Color('#4a5689');

  // Pisos, paredes, muebles y luces de cada caso: ambiente.js.
  const SET = {
    // persona: primera letra de las variantes que sirven al texto del caso (content.js): 'h' hombre adulto,
    // 'm' mujer adulta, 'a' adolescente, 'v' adulto mayor, 'c' hombre adulto con mahones cortados sobre la rodilla
    // (caso 3: el texto dice que tiene heridas abiertas en las piernas). shirt y pants son para el maniquí.
    // reloj: reloj de pulsera digital en la muñeca izquierda (pedido de la persona a cargo; solo con el personaje GLB).
    // ulceras: heridas por xilazina en las canillas (ulceras.js; solo con el personaje GLB).
    fentanilo: { shirt: '#3e6f91', pants: '#2e3a48', persona: 'h', reloj: true },
    // telefono: [x, z] en el piso (TELEFONO_LUGAR). En la sala, en su lugar de siempre la mesa de centro lo tapaba en la
    // vista general: va junto al pecho, delante de la mesa.
    pastillas: { shirt: '#9c3d5a', pants: '#3b4b6b', persona: 'a', telefono: [0.375, -0.075] },
    xilazina: { shirt: '#5b6b3a', pants: '#3f3a35', persona: 'c', ulceras: true },
    tardio:   { shirt: '#4b4f63', pants: '#2b3140', persona: 'v' },
  };

  function mat(color, rough = 0.75, extra = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: 0 }, extra)); }
  function mesh(geo, m, parent, pos, scale, rot) {
    const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true;
    if (pos) o.position.set(...pos); if (scale) o.scale.set(...scale); if (rot) o.rotation.set(...rot);
    parent.add(o); return o;
  }
  function joint(parent, pos) { const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g; }

  // ---------- Personaje articulado ----------
  function buildPerson(cfg) {
    const M = {
      skin: mat(SKIN.clone(), 0.62), lips: mat(LIPS.clone(), 0.45), shirt: mat(cfg.shirt, 0.88), pants: mat(cfg.pants, 0.9),
      shoe: mat('#1d1f24', 0.55), hair: mat('#1b1512', 0.8), lid: mat('#3a2418', 0.7), sole: mat('#e8e4dc', 0.7),
    };
    const sph = new THREE.SphereGeometry(1, 32, 22);
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20);
    const J = {};
    const root = new THREE.Group();
    // Pelvis
    mesh(sph, M.pants, root, [0, 0, 0], [0.165, 0.12, 0.115]);
    J.spine = joint(root, [0, 0.06, 0]);
    J.chest = joint(J.spine, [0, 0, 0]);
    mesh(cap(0.135, 0.25), M.shirt, J.chest, [0, 0.215, 0], [1.24, 1, 0.78]);
    mesh(sph, M.shirt, J.chest, [0, 0.05, 0.01], [0.16, 0.1, 0.11]);
    // Cuello y cabeza
    J.neck = joint(J.spine, [0, 0.47, 0]);
    mesh(new THREE.CylinderGeometry(0.047, 0.052, 0.11, 18), M.skin, J.neck, [0, 0.03, 0]);
    J.head = joint(J.neck, [0, 0.08, 0.005]);
    mesh(sph, M.skin, J.head, [0, 0.1, 0], [0.095, 0.118, 0.105]);
    mesh(sph, M.skin, J.head, [0, 0.045, 0.03], [0.072, 0.06, 0.075]); // mandíbula
    const hair = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
    mesh(hair, M.hair, J.head, [0, 0.115, -0.012], [0.1, 0.112, 0.112], [-0.42, 0, 0]);
    mesh(sph, M.skin, J.head, [0.096, 0.1, -0.005], [0.014, 0.026, 0.018]);
    mesh(sph, M.skin, J.head, [-0.096, 0.1, -0.005], [0.014, 0.026, 0.018]);
    mesh(sph, M.skin, J.head, [0, 0.09, 0.104], [0.016, 0.022, 0.02]); // nariz
    const lid = cap(0.0085, 0.03);
    mesh(lid, M.lid, J.head, [0.036, 0.118, 0.094], null, [0, 0, Math.PI / 2]);
    mesh(lid, M.lid, J.head, [-0.036, 0.118, 0.094], null, [0, 0, Math.PI / 2]);
    mesh(cap(0.005, 0.03), M.hair, J.head, [0.037, 0.142, 0.094], null, [0, 0, Math.PI / 2 + 0.08]);
    mesh(cap(0.005, 0.03), M.hair, J.head, [-0.037, 0.142, 0.094], null, [0, 0, Math.PI / 2 - 0.08]);
    J.lips = mesh(sph, M.lips, J.head, [0, 0.05, 0.095], [0.03, 0.011, 0.014]);
    // Brazos
    for (const [s, x] of [['R', -1], ['L', 1]]) {
      const sh = J['sh' + s] = joint(J.spine, [0.2 * x, 0.395, 0]);
      mesh(sph, M.shirt, sh, [0, 0, 0], [0.062, 0.06, 0.06]);
      mesh(cap(0.047, 0.19), M.shirt, sh, [0, -0.125, 0]);
      const el = J['el' + s] = joint(sh, [0, -0.275, 0]);
      mesh(cap(0.039, 0.19), M.skin, el, [0, -0.12, 0]);
      mesh(sph, M.skin, el, [0, -0.27, 0.005], [0.04, 0.068, 0.023]);
      mesh(cap(0.011, 0.04), M.skin, el, [0.035 * x, -0.25, 0.02], null, [0.2, 0, -0.5 * x]);
      // Piernas
      const hp = J['hip' + s] = joint(root, [0.088 * x, -0.06, 0]);
      mesh(cap(0.068, 0.29), M.pants, hp, [0, -0.21, 0]);
      const kn = J['knee' + s] = joint(hp, [0, -0.43, 0]);
      mesh(cap(0.053, 0.3), M.pants, kn, [0, -0.2, 0]);
      const an = J['ankle' + s] = joint(kn, [0, -0.41, 0]);
      mesh(cap(0.046, 0.13), M.shoe, an, [0, -0.03, 0.055], [1, 1, 0.82], [Math.PI / 2, 0, 0]);
    }
    root.updateMatrixWorld(true);
    const pecho = medirPecho(root, J);
    return { root, J, M, hands: rescuerHands(root), pecho, faceUp: 0.1 };
  }

  // Manos del rescatista (RCP), en el espacio de la raíz (x a lo ancho del cuerpo, y hacia la cabeza, z hacia el
  // frente del pecho). El origen del grupo es el talón de la mano de abajo, que se apoya en el esternón: loop() lo
  // pone sobre la superficie del pecho medida en cada modelo (medirPecho) y lo baja con la compresión.
  // Las manos son modelos/mano_rcp.glb (blender/generar_mano_rcp.py): las dos manos de una persona MPFB con guante
  // de nitrilo azul y manga azul marino, como la mano que da la naloxona. La de abajo con el talón en el esternón y
  // los dedos levantados; la de arriba encima, con los dedos entre los de abajo; las muñecas en extensión y los
  // antebrazos hacia arriba y hacia el lado de la cámara, donde se arrodilla el rescatista. Los dedos van hacia el
  // otro lado del cuerpo.
  // Mientras carga, o si no carga, quedan las manos simples: dos manos planas de esferas y los antebrazos de
  // cápsulas, en la misma posición. Antes de eso eran dos óvalos dorados que se hundían de 5 a 8 cm en el pecho.
  function rescuerHands(root) {
    const hands = new THREE.Group(), simple = new THREE.Group(), sph = new THREE.SphereGeometry(1, 28, 18);
    hands.add(simple);
    const guante = mat('#6fb4de', 0.55), manga = mat('#1c2854', 0.85);
    // Cada mano: palma (más gruesa, con el talón en x ≈ 0) y dedos juntos hacia -x. La de arriba, algo girada.
    mesh(sph, guante, simple, [-0.005, 0, 0.016], [0.045, 0.043, 0.016]);                   // palma de abajo
    mesh(sph, guante, simple, [-0.075, 0, 0.011], [0.05, 0.039, 0.011]);                    // dedos de abajo
    const arriba = new THREE.Group(); arriba.position.set(0, 0.004, 0.027); arriba.rotation.z = 0.12; simple.add(arriba);
    mesh(sph, guante, arriba, [-0.005, 0, 0.015], [0.044, 0.041, 0.015]);                   // palma de arriba
    mesh(sph, guante, arriba, [-0.072, 0, 0.01], [0.048, 0.037, 0.01]);                     // dedos de arriba
    // Antebrazos: cápsulas de 30 cm (eje y) giradas hacia +z y 20° hacia +x; la muñeca entra en el guante, sobre el talón.
    const brazo = new THREE.CapsuleGeometry(0.028, 0.24, 6, 14);
    for (const y of [-0.03, 0.03]) mesh(brazo, manga, simple, [0.051, y, 0.178], null, [Math.PI / 2, 0, -0.35]);
    if (MANOS_RCP_GLB) {
      // 5 mm más abajo: medirPecho toma lo más alto del esternón y la palma, más ancha, quedaba unos 7 mm sobre la
      // piel (medido con raycast en v1). Así se apoya sin hundirse.
      const poner = (m) => { m.userData.rango?.set(0.72, 0.98); const c = m.clone(); c.position.z = -0.005; hands.add(c); simple.visible = false; }; // los brazos se desvanecen fuera del cuadro
      if (listos[MANOS_RCP_GLB]) poner(listos[MANOS_RCP_GLB]);
      else {
        const sceneNow = scene;
        cargar(MANOS_RCP_GLB, prepararRCP).then((m) => {
          if (scene !== sceneNow || !hands.parent) return;
          poner(m); compilarDespues();
        }, (e) => console.warn('No se pudieron cargar las manos de la RCP; se usan las manos simples.', e));
      }
    }
    hands.visible = false;
    root.add(hands);
    return hands;
  }
  // Superficie del pecho en el esternón (mitad inferior), en el espacio de la raíz y con la persona en reposo: el
  // punto más al frente de la piel o la ropa en el centro del pecho, a 0.6 de la altura del cuello sobre la pelvis.
  // También la profundidad del hueso chest, que es el centro desde donde la respiración y la compresión escalan el
  // pecho. Sirve para el maniquí y para los GLB.
  function medirPecho(root, J) {
    const v = new THREE.Vector3(), cuello = J.neck ? J.neck.getWorldPosition(new THREE.Vector3()).y : 0.5;
    const y = 0.6 * cuello, hueso = J.chest ? J.chest.getWorldPosition(new THREE.Vector3()).z : 0;
    let sup = -Infinity;
    root.traverse((o) => {
      if (!o.isMesh || SIN_VOLUMEN.has(o.material.name) || !o.geometry.attributes.position) return;
      if (o.isSkinnedMesh) o.skeleton.update();
      for (let i = 0, n = verticesBase(o); i < n; i++) {
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
        if (Math.abs(v.x) < 0.03 && Math.abs(v.y - y) < 0.025 && v.z > sup) sup = v.z;
      }
    });
    return Number.isFinite(sup) ? { y, sup, hueso } : { y: 0.3, sup: 0.13, hueso: 0.03 };
  }

  // ---------- Personajes GLB (modelos/persona_*.glb, generados con blender/generar_personajes_mpfb.py) ----------
  // Cada caso pide un género (SET[id].persona) y se escoge al azar una de sus variantes: así ningún caso queda
  // atado a un tono de piel. Mientras carga, o si no carga, se usa el maniquí de figuras de buildPerson.
  // En el build, vite-plugin-singlefile los embebe en dist/index.html como data URL.
  // Las mujeres adultas (persona_m*) no las pide ningún caso desde que el caso 2 es de una adolescente: se dejan
  // fuera del build para no sumarle 1.1 MB. Siguen en modelos/ por si un caso nuevo las necesita.
  const MODELOS = import.meta.glob(['../modelos/persona_*.glb', '!../modelos/persona_m*.glb'], { query: '?url', import: 'default', eager: true });
  const VARIANTES = Object.entries(MODELOS).map(([ruta, url]) => ({ id: ruta.match(/persona_(\w+)\.glb$/)[1], url }));
  const cargados = {}; // url -> promesa de gltf.scene preparada
  let elegida = null;   // { caseId, url }

  // ?persona=h2 en la dirección fija la variante (si es del tipo que pide el caso), p. ej. para capturas o talleres.
  function elegir(id) {
    const g = SET[id].persona, opciones = VARIANTES.filter((v) => v.id[0] === g);
    const fija = opciones.find((v) => v.id === new URLSearchParams(location.search).get('persona'));
    elegida = { caseId: id, url: (fija || opciones[Math.floor(Math.random() * opciones.length)]).url };
    return elegida.url;
  }
  // En el build el GLB viene como data URL y se decodifica aquí, sin fetch: algunos visores de archivos locales
  // interceptan fetch (DataCloneError) y reescriben las URL blob: (blob-request://), y fallan con lo embebido.
  // Por eso las texturas del GLB pasan a data URL antes de armar la escena y se cargan con TextureLoader
  // (elemento <img>), no con ImageBitmapLoader, que usa fetch.
  function aBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const listos = {}; // url -> modelo ya cargado (para usarlo sin esperar)
  function cargar(url, preparar = prepararModelo) {
    if (!cargados[url]) {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      loader.register((parser) => {
        parser.textureLoader = new THREE.TextureLoader(parser.options.manager);
        return {
          name: 'texturas_img',
          beforeRoot: () => Promise.all((parser.json.images || []).map(async (img) => {
            if (img.bufferView === undefined) return;
            const bytes = new Uint8Array(await parser.getDependency('bufferView', img.bufferView));
            img.uri = `data:${img.mimeType};base64,${aBase64(bytes)}`;
            delete img.bufferView;
          })),
        };
      });
      let g;
      if (url.startsWith('data:')) {
        const bin = atob(url.slice(url.indexOf(',') + 1)), buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        g = loader.parseAsync(buf.buffer, '');
      } else g = loader.loadAsync(url);
      cargados[url] = g.then((r) => (listos[url] = preparar(r.scene)));
      cargados[url].catch(() => { delete cargados[url]; }); // si falló la red, el próximo caso lo vuelve a pedir
    }
    return cargados[url];
  }

  // Controles de la cara (cara.js): van en su propio archivo y se agregan antes de suavizar la malla, así que la persona los
  // espera, pero tres segundos como mucho. Si no llegan, entra sin expresión y todo lo demás sigue igual; en el próximo caso se
  // piden otra vez.
  const CARA_GLB = Object.values(import.meta.glob('../modelos/cara.glb', { query: '?url', import: 'default', eager: true }))[0];
  const ESPERA_CARA = 3000;
  let pedida, cara;
  function cargarPersona(url) {
    const g = CARA_GLB && cargar(CARA_GLB, (m) => m);
    if (g !== pedida) {
      pedida = g;
      const llega = g.catch((e) => console.warn('No se pudieron cargar los controles de la cara; la persona queda sin expresión.', e));
      cara = Promise.race([llega, new Promise((sigue) => { setTimeout(sigue, ESPERA_CARA); })]);
    }
    return Promise.all([cargar(url), cara]).then(([m]) => m);
  }

  // ---------- Escenarios horneados (modelos/escenario_*.glb, generados con blender/generar_escenarios.py) ----------
  // Los materiales horneados vienen negros con la luz de Cycles como emisión: el navegador solo agrega reflejos.
  // Si el escenario no ha cargado todavía, o no carga, se arma el escenario procedural de ambiente.js.
  const ESCENAS_GLB = import.meta.glob('../modelos/escenario_*.glb', { query: '?url', import: 'default', eager: true });
  const escenaURL = (id) => (Object.entries(ESCENAS_GLB).find(([ruta]) => ruta.endsWith(`escenario_${id}.glb`)) || [])[1];
  // Filtro anisotrópico: las texturas se ven nítidas en ángulo rasante (el piso de losas o de madera visto desde
  // la cámara, las alfombras, la ropa). Se limita a 8 muestras, que casi cualquier equipo soporta sin costo visible.
  // Los modelos que se precargan al escoger el caso (prepare) llegan antes que el renderer: sus texturas esperan.
  const sinNitidez = [];
  const nitida = (t) => {
    if (!t) return;
    if (!R) { sinNitidez.push(t); return; }
    t.anisotropy = Math.min(CALIDAD.anisotropia, R.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
  };
  function prepararEscenario(model) {
    model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      nitida(m.emissiveMap); nitida(m.map);
      if (m.emissiveMap) {
        m.color.set(0x000000); m.emissive.set(0xffffff); o.castShadow = false;
        o.receiveShadow = true; // la sombra de la persona (oscurecerHorneado); la del cuarto ya viene horneada
        if (!m.userData.contacto) {
          m.userData.contacto = true; oscurecerHorneado(m);
          const grano = CALIDAD.detalle && tipoDeGrano(m.name);
          if (grano) granoFino(m, grano);
        }
      } else {
        // Su sombra ya está en el horneado: si la dieran otra vez en vivo, el piso y la mesa se oscurecerían dos veces.
        o.castShadow = false; o.receiveShadow = true;
        if (m.metalness > 0.5) m.envMapIntensity = 1.4; // espejo y grifos: reflejan el cuarto
      }
    });
    return model;
  }
  function ponerEscenario(id) {
    compilarDespues();
    if (setGroup) { scene.remove(setGroup); soltar(setGroup); }
    setGroup = new THREE.Group(); scene.add(setGroup);
    const url = escenaURL(id), listo = url && listos[url];
    escenarioGLB = Boolean(listo);
    if (listo) {
      ponerEntorno(id, listo);
      // Espejo, grifos y ducha (sin horneado): three solo usa su envMapIntensity si el material tiene envMap
      // propio; con la luz de entorno de la escena se veían negros. Los materiales se comparten entre clones.
      listo.traverse((o) => {
        const m = o.isMesh && o.material;
        if (m && !m.emissiveMap && m.metalness > 0.5 && m.envMap !== envMap) {
          m.envMap = envMap; if (m.roughness < 0.1) m.envMapIntensity = 1; m.needsUpdate = true;
        }
      });
      setGroup.add(listo.clone());
      reapoyarCharco();
      return true;
    }
    ponerEntorno(id, null);
    buildSet(setGroup, id);
    reapoyarCharco();
    if (url) {
      const sceneNow = scene;
      cargar(url, prepararEscenario).then(() => { if (scene === sceneNow) ponerEscenario(id); },
        (e) => console.warn('No se pudo cargar el escenario GLB; se usa el procedural.', e));
    }
    return false;
  }

  // Luz que rebota del cuarto (iluminacion.js). Se saca una vez por caso, con materiales simples: el color horneado tal cual.
  let pmrem = null, generico = null;
  function ponerEntorno(id, cuarto) {
    pmrem ??= new THREE.PMREMGenerator(R);
    if (cuarto && !entornos[id]) {
      const copia = cuarto.clone(), sueltos = [];
      copia.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material, b = new THREE.MeshBasicMaterial({ map: m.emissiveMap ?? m.map, side: THREE.DoubleSide, toneMapped: false });
        // El rebote del piso de madera teñía la piel de anaranjado: del cuarto llega sobre todo la claridad y poco el color.
        b.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), diffuseColor.rgb, 0.45 );'); };
        if (m.emissiveMap) b.color.setScalar(m.emissiveIntensity);
        else if (m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0) b.color.copy(m.emissive).multiplyScalar(m.emissiveIntensity);
        else b.color.copy(m.color).multiplyScalar(m.metalness > 0.5 ? 0.5 : 0.7);
        o.material = b; sueltos.push(b);
      });
      entornos[id] = entornoDe(pmrem, id, copia);
      sueltos.forEach((b) => b.dispose());
    }
    envMap = entornos[id] ?? (generico ??= entornoGenerico(pmrem));
    scene.environment = envMap;
    scene.environmentIntensity = entornos[id] ? iluminar(luces, id).ent : ESCENARIOS[id].env;
  }

  // Ajustes que se hacen una vez por modelo (la geometría se comparte entre clones).
  function prepararModelo(model) {
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      for (const m of [].concat(o.material)) { nitida(m.map); nitida(m.normalMap); } // piel, pelo y ropa
      // Zonas de cianosis en COLOR_0 (ver generar_personajes_mpfb.py): r = labios, g = uñas, b = dedos.
      const c = o.geometry.attributes.color;
      if (c) {
        const z = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) { z[i * 3] = c.getX(i); z[i * 3 + 1] = c.getY(i); z[i * 3 + 2] = c.getZ(i); }
        o.geometry.setAttribute('cyMask', new THREE.BufferAttribute(z, 3));
        o.geometry.deleteAttribute('color');
      }
    });
    // Mangas, ruedos, zapatos y cabello sin orillas a planos (malla.js). La piel de la cabeza y las manos se suaviza al
    // armar la persona (buildPersonGLB), cuando ya tiene marcada la raíz del pelo.
    model.traverse((o) => { if (o.isSkinnedMesh && /^Ropa/.test(o.material.name)) { emparejarPesos(o); rellenarNegro(o); } });
    if (CALIDAD.malla) model.traverse((o) => { if (o.isSkinnedMesh && o.material.name === 'Piel') model.traverse((r) => { if (r.isSkinnedMesh && /^Ropa/.test(r.material.name)) separarCapas(o, metrosPorUnidad(o), { hunde: 0.003, sobre: r }); }); });
    if (CALIDAD.malla) model.traverse((o) => {
      if (!o.isSkinnedMesh || !/^(Ropa|Zapatos|Pelo|Ojos)/.test(o.material.name)) return;
      if (/^Ropa/.test(o.material.name)) separarCapas(o, metrosPorUnidad(o));
      suavizarMalla(o);
    });
    return model;
  }

  // Cianosis de labios, uñas y dedos (protocolo DSPR: "cianosis en labios y uñas"). Labios y uñas se mezclan
  // hacia un morado grisáceo; los dedos se enfrían con un tinte azulado más leve. Solo el material de la piel la lleva.
  // ulc (opcional, de medirUlceras): úlceras por xilazina en las piernas (ulceras.js). Van después de la cianosis,
  // que no las tiñe, y cambian también la aspereza (fondo húmedo, escara seca) y la normal (hundidas o en relieve).
  // El labio en la textura de la piel, en el mismo lugar en las nueve personas: u hacia la barbilla y v hacia los lados. La máscara del
  // modelo llega unos milímetros más afuera, y el morado se veía como un borde pintado alrededor de una boca todavía rosada. En las
  // pieles de adultos mayores el labio de abajo es más fino.
  const LABIO = { u: 0.9095, v: 0.517, ancho: 0.0225, arriba: 0.0125, abajo: 0.0147, fino: 0.0085 };
  function cyanosisShader(m, ulc = null, mayor = false) {
    const u = { uCyan: { value: 0 }, uCy: { value: new THREE.Vector3(0.42, 0.275, 0.45) }, // proporción de rojo, verde y azul
      uLabio: { value: new THREE.Vector2(LABIO.arriba, mayor ? LABIO.fino : LABIO.abajo) } };
    if (ulc) Object.assign(u, { uUlcC: { value: ulc.centro }, uUlcA: { value: ulc.eje }, uUlcN: { value: ulc.normal } });
    m.vertexColors = false;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'attribute vec3 cyMask;\nattribute float dentroBoca;\nvarying vec3 vCy;\nvarying float vDentro;\n' + (ulc ? 'varying vec3 vReposo;\n' : '') +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCy = cyMask; vDentro = dentroBoca;' + (ulc ? '\n  vReposo = position;' : ''));
      let fs = 'uniform float uCyan;\nuniform vec3 uCy;\nuniform vec2 uLabio;\nvarying vec3 vCy;\nvarying float vDentro;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float cyL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(vec3(cyL), diffuseColor.rgb, 0.78); // las pieles de MakeHuman son anaranjadas
  // Morado con la misma claridad que tenía la piel en ese punto: se siguen viendo los pliegues del labio y la forma de la
  // uña. Con un color parejo los labios parecían pintados. Es más intenso hacia adentro y se pierde en el borde, como
  // sangre sin oxígeno bajo la piel; alrededor de la boca queda apenas un tono frío.
  vec3 morado = cyL * uCy + vec3(0.008, 0.006, 0.014);
  vec2 cyP = vec2(vMapUv.x - ${LABIO.u}, (vMapUv.y - ${LABIO.v}) / ${LABIO.ancho}); cyP.x /= cyP.x < 0.0 ? uLabio.x : uLabio.y;
  float labio = 1.0 - smoothstep(0.6, 1.3, dot(cyP, cyP));
  diffuseColor.rgb = mix(diffuseColor.rgb, morado, 0.1 * uCyan * smoothstep(0.02, 0.6, vCy.r) + 0.8 * smoothstep(0.0, 0.85, uCyan) * labio);
  diffuseColor.rgb = mix(diffuseColor.rgb, morado * 0.7, 0.8 * smoothstep(0.45, 0.8, uCyan) * vCy.g); // las uñas, cuando el texto ya las nombra
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.83, 1.1), clamp(uCyan * vCy.b, 0.0, 1.0) * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.009, 0.009), vDentro); // el fondo de la boca (marcarBoca, malla.js)` + (ulc ? ULCERAS_COLOR : ''));
      if (ulc) {
        fs = `#define ULC_N ${ulc.n}\n${ULCERAS_DECL}\n${fs}`
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, ulcRough, ulcRM);')
          .replace('vec3 totalSpecular =', '{ float seca = 1.0 - 0.85 * ulcSeca; reflectedLight.directSpecular *= seca; reflectedLight.indirectSpecular *= seca; }\n  vec3 totalSpecular =')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = ulcRelieve(-vViewPosition, normal, vec2(dFdx(ulcH), dFdy(ulcH)), faceDirection);');
      }
      sh.fragmentShader = fs;
    };
    m.customProgramCacheKey = () => (ulc ? 'cianosis-ulceras-' + ulc.n : 'cianosis');
    return u.uCyan;
  }

  let seVe = null; // la cianosis que se ve ahora: sigue a state.cyan poco a poco (null: al empezar el caso, de una vez)

  // Tinte multiplicado sobre la textura de piel cuando falta oxígeno (gris azulado).
  const TINT = new THREE.Color(1, 1, 1), TINT_CY = new THREE.Color(0.74, 0.8, 1.05);

  const sueloPorModelo = new WeakMap(); // modelo GLB -> altura de la raíz y extensión de cadera en cada pose (groundPoses)
  const pechoPorModelo = new WeakMap(); // modelo GLB -> superficie del pecho para las manos de la RCP (medirPecho)
  const raizPorModelo = new WeakMap(); // modelo GLB -> color de la raíz del pelo sobre la piel
  const parpadoPorModelo = new WeakMap(); // modelo GLB -> color de la piel alrededor de los ojos (marcarParpados)
  const ulcerasPorModelo = new WeakMap(); // modelo GLB -> úlceras ubicadas en la piel en reposo (medirUlceras) o null

  // ---------- Reloj de pulsera (modelos/reloj_pulsera.glb, preparado con blender/preparar_objetos.py) ----------
  // El GLB es un aro alrededor de su eje x (el antebrazo), con la esfera hacia +y (el dorso de la mano) y los lados
  // hacia z. Se ajusta a la muñeca de cada personaje (con la manga, si la hay) midiendo su contorno en reposo, y se mueve
  // con los mismos huesos y pesos que la piel o la tela que tiene debajo: así no se separa del puño al doblar la mano.
  const RELOJ_GLB = Object.values(import.meta.glob('../modelos/reloj_pulsera.glb', { query: '?url', import: 'default', eager: true }))[0];
  const RELOJ = { atras: 0.03, holgura: 0.005, giro: 60 * D };
  const relojPorModelo = new WeakMap(); // modelo GLB -> contorno de la muñeca, ejes, huesos y pesos (o null)
  function prepararReloj(model) {
    model.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; nitida(o.material.map); porEncima(o.material, 0.009); } });
    return model;
  }
  // Con el personaje en reposo: eje del antebrazo (a), dorso (d) y lado del pulgar (l) de la mano izquierda, y la
  // sección de la muñeca a RELOJ.atras de la articulación (piel y ropa a menos de 1 cm de ese plano). Con manga
  // larga el puño llega a la muñeca: el reloj queda por encima del puño, no escondido debajo.
  const SIN_VOLUMEN = new Set(['Ojos', 'Cejas', 'Pestanas', 'Pelo']);
  function ajusteReloj(model, J) {
    if (!J.hand_l || !J.elL || !J.thumb_01_l || !J.pinky_01_l) return null;
    const mallas = [];
    model.traverse((o) => { if (o.isSkinnedMesh && !SIN_VOLUMEN.has(o.material.name)) mallas.push(o); });
    if (!mallas.length) return null;
    const wp = (b) => b.getWorldPosition(new THREE.Vector3());
    const mano = wp(J.hand_l), a = mano.clone().sub(wp(J.elL)).normalize();
    const l = wp(J.thumb_01_l).sub(wp(J.pinky_01_l));
    l.addScaledVector(a, -l.dot(a)).normalize();
    const d = new THREE.Vector3().crossVectors(l, a).normalize();
    l.crossVectors(a, d);
    // Boca arriba la palma mira al techo y el dorso al piso: el reloj, algo flojo, se corre hacia el pulgar
    // (RELOJ.giro) para que la esfera se vea desde la cámara.
    const dg = d.clone().multiplyScalar(Math.cos(RELOJ.giro)).addScaledVector(l, Math.sin(RELOJ.giro));
    l.crossVectors(a, dg); d.copy(dg);
    const c = mano.addScaledVector(a, -RELOJ.atras);
    const v = new THREE.Vector3(), cerca = []; // [y, z, pesos de los huesos, x]
    for (const m of mallas) {
      const { skinIndex: si, skinWeight: sw } = m.geometry.attributes;
      for (let i = 0, n = verticesBase(m); i < n; i++) {
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(c);
        const x = v.dot(a), y = v.dot(d), z = v.dot(l);
        if (Math.abs(x) > 0.024) continue;
        if (y * y + z * z > 0.06 * 0.06) continue; // otra parte del cuerpo que cruza el plano (cadera, muslo)
        const w = {};
        for (let j = 0; j < 4; j++) if (sw.getComponent(i, j) > 0) w[m.skeleton.bones[si.getComponent(i, j)].name] = sw.getComponent(i, j);
        cerca.push([y, z, w, x]);
      }
    }
    const puntos = cerca.filter((p) => Math.abs(p[3]) <= 0.012);
    if (puntos.length < 8) return null;
    // Una correa tensa sigue el contorno convexo (Andrew, 1979).
    puntos.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cruz = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    const mitad = (L) => { const h = []; for (const p of L) { while (h.length > 1 && cruz(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
    const orilla = [...mitad(puntos), ...mitad([...puntos].reverse())];
    const cy = orilla.reduce((s, p) => s + p[0], 0) / orilla.length, cz = orilla.reduce((s, p) => s + p[1], 0) / orilla.length;
    for (const p of cerca) { p[0] -= cy; p[1] -= cz; }
    c.addScaledVector(d, cy).addScaledVector(l, cz);
    // Pesos de los huesos en cada punto de la muñeca (x a lo largo del brazo, t alrededor): los de la tela o la piel que
    // queda debajo. El puño de la camisa no se mueve igual por arriba que por debajo, ni en la orilla que más adentro.
    const total = {}, fuera = cerca.map((p) => { const t = Math.atan2(p[1], p[0]), r = Math.hypot(p[0], p[1]); return { x: p[3], t, r, w: p[2], hondo: Math.max(0, radioDe(orilla, t) - r) }; });
    for (const q of fuera) for (const k in q.w) total[k] = (total[k] ?? 0) + q.w[k];
    const nombres = Object.keys(total).sort((p, q) => total[q] - total[p]).slice(0, 4);
    const pesos = (x, t) => {
      const out = nombres.map(() => 1e-9);
      for (const q of fuera) {
        const arco = q.r * Math.abs(Math.atan2(Math.sin(q.t - t), Math.cos(q.t - t)));
        const k = Math.exp(-((q.x - x) ** 2 + arco * arco) / (2 * 0.006 ** 2) - (q.hondo / 0.004) ** 2); // la piel bajo la manga no cuenta
        nombres.forEach((h, i) => { out[i] += k * (q.w[h] ?? 0); });
      }
      const s = out.reduce((p, q) => p + q, 0); return out.map((p) => p / s);
    };
    return { ejes: new THREE.Matrix4().makeBasis(a, d, l).setPosition(c), orilla, pesos, huesos: nombres.map((k) => ({ k, inv: J[k].matrixWorld.clone().invert() })) };
  }
  // Distancia del centro a la orilla en la dirección t (0 = la esfera, +y).
  function radioDe(orilla, t) {
    const y = Math.cos(t), z = Math.sin(t); let r = 0;
    for (let i = 0; i < orilla.length; i++) {
      const p = orilla[i], q = orilla[(i + 1) % orilla.length], ey = q[0] - p[0], ez = q[1] - p[1], den = y * ez - z * ey;
      if (Math.abs(den) < 1e-9) continue;
      const k = (p[0] * ez - p[1] * ey) / den, u = (p[0] * z - p[1] * y) / den;
      if (k > 0 && u >= -1e-6 && u <= 1 + 1e-6) r = Math.max(r, k);
    }
    return r;
  }
  // La caja del reloj es rígida: solo se acerca o se aleja del brazo. Cada eslabón de la correa se corre hasta la orilla.
  function vestirReloj(modelo, A, J) {
    let o = null; modelo.traverse((x) => { if (x.isMesh) o = x; });
    modelo.updateMatrixWorld(true);
    const g = o.geometry.clone(), n = g.attributes.position.count, P = new Float32Array(n * 3), M = new Float32Array(n * 3), v = new THREE.Vector3(), N = 72, dentro = new Array(N).fill(Infinity);
    const casilla = (t) => ((Math.round(t / (2 * Math.PI) * N) % N) + N) % N;
    let caja = Infinity;
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(P, i * 3);
      const k = casilla(Math.atan2(v.z, v.y)); dentro[k] = Math.min(dentro[k], Math.hypot(v.y, v.z));
      if (v.y > 0 && Math.abs(v.z) < 0.012) caja = Math.min(caja, v.y);
    }
    const paso = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    let toca = 0; // lo más alto de la muñeca debajo de la caja
    for (let t = -0.6; t <= 0.6; t += 0.05) toca = Math.max(toca, radioDe(A.orilla, t) * Math.cos(t));
    const sube = toca + RELOJ.holgura - caja, hi = new Uint16Array(n * 4), hw = new Float32Array(n * 4), pesoCaja = A.pesos(0, 0);
    for (let i = 0; i < n; i++) {
      v.fromArray(P, i * 3);
      const p = A.pesos(v.x, Math.atan2(v.z, v.y)); // la caja, rígida, lleva los mismos pesos en todos sus puntos
      const t = Math.atan2(v.z, v.y), r = Math.hypot(v.y, v.z), k = casilla(t), interior = dentro[k] < Infinity ? dentro[k] : r;
      const correa = (radioDe(A.orilla, t) + RELOJ.holgura + r - interior) / r, w = paso(0.62, 1.05, Math.abs(t));
      v.set(v.x, (v.y + sube) * (1 - w) + v.y * correa * w, v.z * (1 - w) + v.z * correa * w).applyMatrix4(A.ejes).toArray(P, i * 3);
      v.fromBufferAttribute(g.attributes.normal, i).transformDirection(A.ejes).toArray(M, i * 3);
      A.huesos.forEach((h, j) => { hi[i * 4 + j] = j; hw[i * 4 + j] = pesoCaja[j] * (1 - w) + p[j] * w; });
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(hi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(hw, 4));
    const s = new THREE.SkinnedMesh(g, o.material);
    s.castShadow = false; s.receiveShadow = true; s.frustumCulled = false; s.name = 'Reloj';
    s.bind(new THREE.Skeleton(A.huesos.map((h) => J[h.k]), A.huesos.map((h) => h.inv.clone())), new THREE.Matrix4());
    return s;
  }
  function ponerReloj(p) {
    const ajuste = p.reloj;
    if (!ajuste) return;
    const colgar = (m) => {
      if (person !== p) return;
      p.root.add(vestirReloj(m, ajuste, p.J)); compilarDespues();
    };
    if (listos[RELOJ_GLB]) colgar(listos[RELOJ_GLB]);
    else cargar(RELOJ_GLB, prepararReloj).then(colgar, (e) => console.warn('No se pudo cargar el reloj de pulsera.', e));
  }

  // ---------- Boca y saliva antes de vomitar (modelos/saliva.glb, hecho con blender/generar_saliva.py) ----------
  // Unos segundos antes del charco la persona abre la boca (clave jawOpen de MPFB en piel, dientes, lengua, cejas y
  // pelo), se ven los dientes y se estiran unos hilos de saliva entre los labios. Es solo lo que se ve: el motor y
  // los textos no cambian. El GLB son 5 hilos con claves de forma s1…s7 (cuadros de una simulación de tela): de 3 mm
  // de alto con la boca cerrada a SALIVA.alto con la mandíbula abajo. x va de una comisura a la otra, y hacia arriba
  // (el extremo de arriba en y = 0) y z hacia afuera de la cara.
  const SALIVA_GLB = Object.values(import.meta.glob('../modelos/saliva.glb', { query: '?url', import: 'default', eager: true }))[0];
  const SALIVA = { alto: 0.02, ancho: 0.032, cuadros: [1, 8, 14, 20, 26, 32, 38, 44], baja: 38, fps: 24 };
  // Tiempos (s desde que empieza el vómito): la boca se abre en `abre`, el charco aparece en `charco` (la saliva se
  // desvanece en `desvanece`), la boca se cierra desde `cierra` durante `cierre`, y la cámara vuelve en `vuelve`.
  const ARCADA = { abre: 1.6, charco: 2.2, desvanece: 0.4, cierra: 4.5, cierre: 1, vuelve: 3.8, boca: 0.55, opacidad: 0.4, cuelga: 0.0045 };
  // `?arcada=1.2` en la dirección deja la secuencia quieta en ese segundo (capturas y talleres), como `?nalox=`.
  const ARCADA_FIJA = (() => { try { const v = new URLSearchParams(location.search).get('arcada'); return v === null ? null : Number(v); } catch { return null; } })();
  const movimientoReducido = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const bocaPorModelo = new WeakMap(); // modelo GLB -> matriz de la saliva en el marco del hueso head (o null)
  function prepararSaliva(model) {
    model.traverse((o) => {
      if (!o.isMesh) return;
      // Líquido claro y brillante (agua con algo de mucosidad, IOR ≈ 1.34): reflejos del entorno, sin sombra. Con un
      // brillo muy cerrado, cada tramo del hilo brillaba por su cuenta y se veía como una costura blanca.
      o.material = new THREE.MeshPhysicalMaterial({ color: '#a7a194', roughness: 0.25, metalness: 0, ior: 1.34, transparent: true,
        opacity: ARCADA.opacidad, depthWrite: false, envMapIntensity: 1.6 });
      escogerPiezas(o.geometry, [null, 0.03, 0, null, -0.14]);
      // Hasta dónde baja el hilo en cada clave de forma (la primera, con la boca cerrada).
      const g = o.geometry, y = (i, k) => g.attributes.position.getY(i) + (k ? g.morphAttributes.position[k - 1].getY(i) : 0);
      const abajo = Array.from({ length: SALIVA.cuadros.length }, (_, k) => { let m = Infinity; for (let i = 0; i < g.attributes.position.count; i++) m = Math.min(m, y(i, k)); return m; });
      let arriba = -Infinity; for (let i = 0; i < g.attributes.position.count; i++) arriba = Math.max(arriba, y(i, 0));
      g.userData.hilo = { arriba, abajo };
      o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
    });
    return model;
  }
  // Con el personaje en reposo: los labios son los vértices de la piel con la máscara de cianosis r (labios). El
  // labio de abajo es el que se mueve con jawOpen. Los hilos van del borde del labio de arriba al de abajo (con la
  // boca abierta ARCADA.boca), en el centro de la boca y a lo ancho de algo más de la mitad de ella.
  function medirBoca(model, J) {
    let piel = null;
    model.traverse((o) => { if (o.isSkinnedMesh && o.material.name === 'Piel') piel = o; });
    const jaw = piel?.morphTargetDictionary?.jawOpen, mask = piel?.geometry.attributes.cyMask;
    if (jaw === undefined || !mask || !J.head) return null;
    piel.skeleton.update(); // getVertexPosition aplica las matrices de los huesos
    const labios = [], v = new THREE.Vector3();
    for (let i = 0, n = verticesBase(piel); i < n; i++) {
      if (mask.getX(i) < 0.5) continue;
      piel.morphTargetInfluences[jaw] = 0;
      const p0 = piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld).clone();
      piel.morphTargetInfluences[jaw] = 1;
      const d = piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld).sub(p0).clone();
      labios.push({ p: p0, d });
    }
    piel.morphTargetInfluences[jaw] = 0;
    if (labios.length < 20) return null;
    const dMax = Math.max(...labios.map((l) => l.d.length()));
    let x0 = Infinity, x1 = -Infinity, cx = 0;
    for (const l of labios) { x0 = Math.min(x0, l.p.x); x1 = Math.max(x1, l.p.x); cx += l.p.x; }
    cx /= labios.length;
    const centro = labios.filter((l) => Math.abs(l.p.x - cx) < 0.008);
    const arriba = centro.filter((l) => l.d.length() < 0.15 * dMax), abajo = centro.filter((l) => l.d.length() > 0.4 * dMax);
    if (!arriba.length || !abajo.length) return null;
    const media = (ls) => ls.reduce((a, l) => a.add(l.p), new THREE.Vector3()).divideScalar(ls.length);
    const yA = Math.min(...arriba.map((l) => l.p.y)), yB = Math.max(...abajo.map((l) => l.p.y));
    const T = media(arriba.filter((l) => l.p.y < yA + 0.001)).setX(cx);
    const B = media(abajo.filter((l) => l.p.y > yB - 0.001)).setX(cx);
    const dB = abajo.reduce((a, l) => a.add(l.d), new THREE.Vector3()).divideScalar(abajo.length);
    const hilo = B.addScaledVector(dB, ARCADA.boca).sub(T); // de arriba abajo, con la boca abierta
    const y = hilo.clone().normalize().negate(), x = new THREE.Vector3(1, 0, 0);
    x.addScaledVector(y, -x.dot(y)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    const sx = 0.6 * (x1 - x0) / SALIVA.ancho, sy = hilo.length() / SALIVA.alto;
    const W = new THREE.Matrix4().makeBasis(x, y, z).setPosition(T.addScaledVector(z, 0.0015))
      .multiply(new THREE.Matrix4().makeScale(sx, sy, sx));
    return J.head.matrixWorld.clone().invert().multiply(W);
  }
  function ponerSaliva(p) {
    if (!p.boca || !SALIVA_GLB) return;
    const colgar = (m) => {
      if (person !== p) return;
      const s = m.clone();
      s.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); p.saliva = o; p.hilos = hilosDeSaliva(o.material); } });
      p.boca.decompose(s.position, s.quaternion, s.scale);
      s.visible = false; p.salivaRaiz = s;
      p.J.head.add(s); compilarDespues();
    };
    if (listos[SALIVA_GLB]) colgar(listos[SALIVA_GLB]);
    else cargar(SALIVA_GLB, prepararSaliva).then(colgar, (e) => console.warn('No se pudo cargar la saliva.', e));
  }
  // Abre la boca (0 a 1) en todas las mallas que tienen la clave jawOpen.
  function setBoca(p, v) {
    for (const o of p.jaw) {
      o.morphTargetInfluences[o.morphTargetDictionary.jawOpen] = v;
      // Con la boca cerrada, los dientes brillaban como puntitos blancos en la línea de los labios.
      if (/^(Dientes|Lengua)$/.test(o.material.name)) o.visible = v > 0.01;
    }
  }
  // Mira la boca: de cerca si está boca arriba; de lado (posición de rescate), de frente a la cara, por encima de la mano.
  function vistaBoca() {
    const n = nariz(0), boca = n.p.clone().addScaledVector(n.up, -0.04);
    const lat = new THREE.Vector3().crossVectors(n.up, n.fwd), Y = new THREE.Vector3(0, 1, 0);
    const haciaVista = new THREE.Vector3(1.5, 1.5, 1.15).sub(boca).normalize();
    if (lat.dot(haciaVista) < 0) lat.negate();
    const bocaArriba = n.fwd.y > 0.5;
    const d = bocaArriba ? n.fwd.clone().multiplyScalar(0.8).addScaledVector(lat, 0.3).addScaledVector(n.up, -0.6).normalize()
      : new THREE.Vector3(n.fwd.x, 0, n.fwd.z).normalize().multiplyScalar(0.7).addScaledVector(haciaVista, 0.4).addScaledVector(Y, 0.6).normalize();
    const pos = boca.clone().addScaledVector(d, bocaArriba ? 0.42 : 0.8);
    if (pos.y < 0.15) pos.y = 0.15;
    camGoal = { pos, target: boca };
  }
  const suavizar = (a) => { a = Math.max(0, Math.min(1, a)); return a * a * (3 - 2 * a); }, _inv = new THREE.Matrix4();
  // Boca, saliva, charco y cámara en el segundo ta de la secuencia (ta < 0: no hay vómito).
  function animarArcada(ta, dt) {
    const p = person, quieto = movimientoReducido();
    if (p.jaw?.length) {
      let j = 0;
      if (ta >= 0) {
        j = quieto ? 1 : suavizar(ta / ARCADA.abre);
        if (ta > ARCADA.cierra) j *= 1 - suavizar((ta - ARCADA.cierra) / ARCADA.cierre);
      }
      p.bocaAbierta = (p.bocaAbierta ?? 0) + (ARCADA.boca * j - (p.bocaAbierta ?? 0)) * (1 - Math.exp(-dt * 12));
      setBoca(p, p.bocaAbierta);
    }
    const s = p.saliva;
    if (s) {
      const vis = ta >= 0 && ta < ARCADA.charco + ARCADA.desvanece;
      p.salivaRaiz.visible = vis;
      if (vis) {
        const C = SALIVA.cuadros;
        let f = quieto ? SALIVA.baja : ta < ARCADA.abre ? 1 + (SALIVA.baja - 1) * suavizar(ta / ARCADA.abre) : SALIVA.baja + (ta - ARCADA.abre) * SALIVA.fps;
        f = Math.min(C[C.length - 1], f);
        const inf = s.morphTargetInfluences;
        inf.fill(0);
        const { arriba, abajo } = s.geometry.userData.hilo, H = p.hilos;
        for (let i = 1; i < C.length; i++) {
          if (f > C[i]) continue;
          const a = (f - C[i - 1]) / (C[i] - C[i - 1]);
          // Cuelga más mientras más se estira: hasta 4 mm, hacia el piso.
          const largo = arriba - THREE.MathUtils.lerp(abajo[i - 1], abajo[i], a);
          H.alto.set(arriba, largo); s.updateWorldMatrix(true, false);
          H.cae.set(0, -1, 0).transformDirection(_inv.copy(s.matrixWorld).invert()).multiplyScalar(ARCADA.cuelga * (largo - arriba + abajo[0]) / s.matrixWorld.getMaxScaleOnAxis());
          H.fino.value = Math.tan(cam.fov * D / 2) / R.domElement.height;
          if (i > 1) inf[i - 2] = 1 - a; // la clave s(i-1) está en inf[i-2]; el cuadro 1 es la base
          inf[i - 1] = a;
          break;
        }
        const entra = quieto ? 1 : Math.min(1, ta / 0.2), sale = 1 - Math.max(0, (ta - ARCADA.charco) / ARCADA.desvanece);
        s.material.opacity = ARCADA.opacidad * entra * sale;
      }
    }
    if (arcada && !quieto && p.glb) {
      if (!arcada.mira) { arcada.mira = true; prestar('boca'); vistaBoca(); }
      if (ARCADA_FIJA === null && (arcada.tReal ?? ta) >= ARCADA.vuelve) devolver('boca');
    }
  }

  // Material de profundidad (sombra) propio para la persona, uno por cantidad de claves de forma. three usa uno solo
  // para todo lo que proyecta sombra; al pasar de la utilería (sin huesos) a la piel (con huesos y claves de forma) y a
  // la ropa (con huesos, sin claves) volvía a buscar su programa de shader tres veces por cuadro, con unos 16 KB de
  // basura por cuadro. Lo que se recorta por alfa (el pelo) ya recibe de three un material propio y se deja igual.
  const profundidadPorClaves = new Map();
  function profundidadPersona(o, m) {
    if (m.alphaTest > 0 && (m.map || m.alphaMap)) return undefined;
    const n = o.geometry.morphAttributes.position?.length ?? 0;
    if (!profundidadPorClaves.has(n)) profundidadPorClaves.set(n, new THREE.MeshDepthMaterial());
    return profundidadPorClaves.get(n);
  }

  // Metros por unidad de la geometría: comprimir.js guarda las posiciones cuantizadas y los huesos traen la escala.
  function metrosPorUnidad(o) {
    const p = o.geometry.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), n = p.count - 1;
    const crudo = a.fromBufferAttribute(p, 0).distanceTo(b.fromBufferAttribute(p, n));
    return crudo > 0 ? o.getVertexPosition(0, a).distanceTo(o.getVertexPosition(n, b)) / crudo : 1;
  }

  function buildPersonGLB(template, { reloj: conReloj = false, ulceras = false, mayor = false } = {}) {
    if (listos[CARA_GLB]) agregarControles(template, listos[CARA_GLB], metrosPorUnidad);
    const root = new THREE.Group(), model = cloneSkinned(template);
    root.add(model); root.updateMatrixWorld(true);
    const J = {}, M = {}, blink = [], jaw = [], ropa = [], pelos = [], cara = [];
    let pielMesh = null;
    const reposo = {}; // matriz de cada hueso en reposo (para esqueleto())
    model.traverse((o) => {
      if (o.isBone) { J[o.name] = o; reposo[o.name] = o.matrixWorld.clone(); }
      if (!o.isSkinnedMesh) return;
      const m = o.material = o.material.clone(), name = m.name;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; // la caja de reposo no sigue las poses
      // Blender exporta todo como BLEND. El pelo va recortado por alfa; cejas y pestañas, que tienen bordes
      // suaves, con transparencia (son mallas pequeñas pegadas a la piel y no tienen problemas de orden).
      m.transparent = false; m.depthWrite = true;
      // alphaToCoverage: el suavizado de bordes reparte la transparencia de las puntas; con el recorte solo, el cabello
      // terminaba en una orilla dentada.
      if (name === 'Pelo') { m.alphaTest = 0.35; m.alphaToCoverage = CALIDAD.muestras > 0; m.side = THREE.DoubleSide; m.roughness = 0.62; pelos.push(o); }
      // forceSinglePass: transparentes y de dos caras, three las dibujaba en dos pasadas cambiando `side` y marcando
      // needsUpdate, lo que recalculaba su programa de shader en cada cuadro (unos 20 KB de basura por cuadro cada una).
      if (name === 'Cejas' || name === 'Pestanas') { m.transparent = true; m.depthWrite = false; m.forceSinglePass = true; o.renderOrder = 1; }
      // Las cejas de los adultos mayores: canas, pero más oscuras que el pelo. Tan claras se perdían sobre la piel.
      if (name === 'Cejas') { const canosa = colorPromedio(m.map).g > 0.2; cejas(m, canosa); if (canosa) m.color.setRGB(0.42, 0.37, 0.33); }
      // Cejas, pestañas y ojos no proyectan sombra: es menor que un texel del mapa de sombras (unos 2 mm) y, como
      // llevan claves de forma y la ropa no, alternaban el material de profundidad compartido en cada cuadro.
      if (name === 'Cejas' || name === 'Pestanas' || name === 'Ojos') o.castShadow = false;
      if (name === 'Piel') { M.skin = m; pielMesh = o; }
      if (/^(Piel|Ropa|Zapatos)/.test(name)) pliegues(m);
      if (name === 'Ojos') M.eyes = o;
      if (/^Ropa/.test(name) || /^Ropa/.test(o.name)) ropa.push(o);
      if (o.morphTargetDictionary && 'eyeBlinkLeft' in o.morphTargetDictionary) blink.push(o);
      if (o.morphTargetDictionary && 'jawOpen' in o.morphTargetDictionary) jaw.push(o);
      if (o.morphTargetDictionary && CONTROLES[0] in o.morphTargetDictionary) cara.push(o);
      // Dientes y lengua quedan dentro de la boca: no proyectan sombra (como los ojos).
      // Adentro llega poca luz: con todo su brillo, los dientes parecían de plástico blanco y la lengua, pintada.
      if (name === 'Dientes' || name === 'Lengua') { o.castShadow = false; m.color.setRGB(...(name === 'Dientes' ? [0.42, 0.37, 0.3] : [0.23, 0.25, 0.26])); m.envMapIntensity = 0.35; m.specularIntensity = 0.6; }
      if (o.castShadow) o.customDepthMaterial = profundidadPersona(o, m);
    });
    // Úlceras: se ubican en la piel en reposo una vez por modelo (la geometría es la misma en todas las copias).
    if (ulceras && pielMesh && !ulcerasPorModelo.has(template)) ulcerasPorModelo.set(template, medirUlceras(THREE, pielMesh));
    const ulc = ulceras ? ulcerasPorModelo.get(template) : null;
    const uMirada = { value: new THREE.Vector2() }; // hacia dónde giran los ojos (animarCara)
    const lips = cyanosisShader(M.skin, ulc, mayor), pupil = M.eyes ? pupilShader(M.eyes, uMirada) : null;
    if (pielMesh && !pielMesh.geometry.attributes.dentroBoca) { pielMesh.skeleton.update(); marcarBoca(pielMesh); }
    // El pelo se peina por detrás de la oreja una vez por modelo; en alta y media también se marca su raíz en la piel.
    const peinar = pielMesh && pelos.length && !pielMesh.geometry.userData.peinada, ojos = peinar && model.getObjectByName('Ojos');
    const centro = ojos ? new THREE.Box3().setFromObject(ojos).getCenter(new THREE.Vector3()) : null;
    if (peinar) {
      pielMesh.geometry.userData.peinada = true;
      for (const o of [pielMesh, ...pelos]) o.skeleton.update();
      if (centro) { pegarPelo(pielMesh, pelos, centro, metrosPorUnidad(pelos[0])); peinarOrejas(pielMesh, pelos, centro.x, metrosPorUnidad(pelos[0])); normalesDePelo(pelos, centro); }
    }
    if (CALIDAD.detalle) {
      if (pielMesh) {
        if (peinar) marcarRaizPelo(pielMesh, pelos, centro);
        raizPorModelo.has(template) || raizPorModelo.set(template, pelos.length ? colorPromedio(pelos[0].material.map).multiply(pelos[0].material.color) : null);
        detalleFino(M.skin, 'piel', metrosPorUnidad(pielMesh));
        parpadoPorModelo.has(template) || parpadoPorModelo.set(template, marcarParpados(pielMesh));
        const color = parpadoPorModelo.get(template);
        if (color) M.parpado = { color, cierra: new THREE.Vector2() };
        pielViva(THREE, M.skin, { raiz: raizPorModelo.get(template), metros: metrosPorUnidad(pielMesh), parpado: M.parpado });
      }
      for (const o of ropa) { o.material.normalScale.multiplyScalar(0.8); o.material.specularIntensity = 0.5; detalleFino(o.material, 'tela', metrosPorUnidad(o)); }
      for (const o of pelos) cabello(o.material, raizPorModelo.get(template));
    } else for (const o of pelos) { // en baja, lo mínimo para que el pelo negro no se vea gris
      const m = o.material, color = colorPromedio(m.map).multiply(m.color);
      m.color.multiplyScalar(oscuroDePelo(color)); m.specularIntensity = 0.25; m.envMapIntensity = 0.4;
      if (o.geometry.userData.volumen) cabelloSimple(m, color);
    }
    // La piel de la cabeza y las manos se suaviza al final: los puntos nuevos heredan la raíz del pelo, la boca y los párpados
    // tal como quedaron marcados. De cerca, la mejilla, la nariz, las orejas y los dedos tenían esquinas en la orilla.
    if (CALIDAD.malla && pielMesh && !pielMesh.geometry.userData.base) {
      const { skinIndex: si, skinWeight: sw } = pielMesh.geometry.attributes, zona = pielMesh.skeleton.bones.map((b) => /^(head|hand_|thumb|index|middle|ring|pinky)/.test(b.name));
      suavizarMalla(pielMesh, { donde: (i) => { let w = 0; for (let j = 0; j < 4; j++) if (zona[si.getComponent(i, j)]) w += sw.getComponent(i, j); return w > 0.5; } });
    }
    // El cuerpo se aplana donde se apoya en el piso (apoyo.js). Los zapatos no: la suela es dura.
    const zapatos = []; model.traverse((o) => { if (o.isSkinnedMesh && /^Zapatos/.test(o.material.name)) zapatos.push(o); });
    const media = zapatos.length ? Math.max(...zapatos.map((o) => { o.skeleton.update(); return new THREE.Box3().setFromObject(o, true).max.y; })) : null;
    model.traverse((o) => { if (o.isSkinnedMesh && /^(Piel|Ropa|Pelo)/.test(o.material.name)) { o.skeleton.update(); marcarApoyo(o, o === pielMesh ? media : null); apoyarMaterial(o.material); } });
    // El hueso spine (pelvis) queda en el origen, como en el maniquí.
    model.position.y = -J.spine.getWorldPosition(new THREE.Vector3()).y;
    root.updateMatrixWorld(true);

    // POSES está escrito para articulaciones sin rotación de reposo y con brazos y piernas rectos hacia abajo.
    // MakeHuman deja los brazos abiertos (pose A) y los codos doblados, y cada hueso tiene su propia rotación.
    // Se corrige el reposo de brazos y piernas para que apunten hacia abajo (Cw) y se aplica la pose en el marco
    // del cuerpo: local = (reposo del padre)⁻¹ · pose · (reposo del hueso).
    const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion()), wp = (b) => b.getWorldPosition(new THREE.Vector3());
    const restQ = {}, Cw = new Map(), down = new THREE.Vector3(0, -1, 0);
    for (const [a, b] of [['shL', 'elL'], ['shR', 'elR'], ['hipL', 'kneeL'], ['hipR', 'kneeR']]) {
      let c = new THREE.Quaternion();
      for (const k of [a, b]) {
        const child = J[k].children.find((x) => x.isBone);
        const dir = wp(child).sub(wp(J[k])).normalize().applyQuaternion(c);
        c = new THREE.Quaternion().setFromUnitVectors(dir, down).multiply(c);
        J[k].traverse((x) => { if (x.isBone) Cw.set(x, c); });
      }
    }
    const corrected = (b) => (Cw.get(b) || new THREE.Quaternion()).clone().multiply(wq(b));
    const parentInv = {};
    for (const [n, b] of Object.entries(J)) { restQ[n] = corrected(b); parentInv[n] = corrected(b.parent).invert(); }
    const toLocal = (k, q) => parentInv[k].clone().multiply(q).multiply(restQ[k]);

    // Manos sueltas: MakeHuman deja los dedos rectos y abiertos. Una mano sin fuerza (o en descanso) queda medio cerrada,
    // más hacia el meñique. Cada falange gira sobre la línea de los nudillos, hacia la palma. dedosPlanos: la mano que se
    // apoya en el piso (posición de rescate), con los dedos casi extendidos.
    const dedos = {}, derecha = {}; // derecha: cada falange de esa mano, según cuánto se cierra (1: suelta)
    for (const l of ['l', 'r']) {
      const en = (n) => wp(J[n]).applyQuaternion(Cw.get(J[n]) || _uno);
      if (!J['index_01_' + l] || !J['pinky_01_' + l] || !J['thumb_03_' + l]) continue;
      const base = en('middle_01_' + l), nudillos = en('pinky_01_' + l).sub(en('index_01_' + l)).normalize();
      const largo = en('middle_03_' + l).sub(base).normalize(), palma = nudillos.clone().cross(largo);
      if (palma.dot(en('thumb_03_' + l).sub(en('index_01_' + l))) < 0) palma.negate();
      // Sentido del giro que lleva la punta del dedo hacia la palma.
      const signo = nudillos.clone().cross(largo).dot(palma) > 0 ? 1 : -1;
      for (const [d, g, junta] of [['index', 16, 7], ['middle', 22, 1], ['ring', 28, -4], ['pinky', 33, -9]]) {
        [1, 1.35, 0.8].forEach((f, i) => {
          const k = `${d}_0${i + 1}_${l}`; if (!J[k]) return;
          const juntar = i ? _uno : new THREE.Quaternion().setFromAxisAngle(palma, (nudillos.clone().cross(largo).dot(palma) > 0 ? -1 : 1) * junta * D);
          const doblar = (cuanto) => toLocal(k, new THREE.Quaternion().setFromAxisAngle(nudillos, signo * g * f * cuanto * D).multiply(juntar));
          dedos[k] = doblar(1);
          if (l === 'r') derecha[k] = doblar;
        });
      }
      // El pulgar de MakeHuman queda abierto, como pidiendo un aventón. Suelto, descansa hacia el índice y un poco doblado.
      const indice = en('index_02_' + l);
      for (const [n, cuanto] of [['01', 0.3], ['02', 0.12], ['03', 0.12]]) {
        const k = `thumb_${n}_${l}`; if (!J[k]) continue;
        const punta = J[`thumb_0${+n + 1}_${l}`] ? en(`thumb_0${+n + 1}_${l}`) : en(k).add(en(k).sub(en('thumb_02_' + l)));
        const va = punta.sub(en(k)).normalize(), quiere = indice.clone().sub(en(k)).normalize();
        dedos[k] = toLocal(k, _uno.clone().slerp(new THREE.Quaternion().setFromUnitVectors(va, quiere), cuanto));
      }
    }
    for (const k of ['hand_l', 'hand_r']) if (J[k]) dedos[k] = toLocal(k, _uno); // las poses que orientan la mano la cambian (fijos)
    const cerrar = (cuanto) => Object.fromEntries(Object.entries(derecha).map(([k, doblar]) => [k, doblar(cuanto)]));

    // Respiración: chest y spine_01 (la barriga) se escalan en el ancho y la profundidad del cuerpo. Se busca qué eje local
    // del hueso corresponde a cada eje del cuerpo. Lo que cuelga de ellos no se escala (ver sinEscalaDelPadre).
    const axisOf = (q) => [0, 1, 2].map((i) => {
      const v = new THREE.Vector3().setComponent(i, 1).applyQuaternion(q);
      const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)]; return a.indexOf(Math.max(...a));
    });
    const chestAxes = axisOf(wq(J.chest));
    const barriga = J.spine_01 ? { b: J.spine_01, axes: axisOf(wq(J.spine_01)) } : null;
    for (const h of [...J.chest.children, ...(barriga ? J.spine_01.children : [])]) if (h.isBone) sinEscalaDelPadre(h);

    // Cámara de cara: altura de los ojos sobre el hueso head, y el frente y arriba del modelo en ejes del hueso.
    const eyes = model.getObjectByName('Ojos');
    const faceUp = eyes ? new THREE.Box3().setFromObject(eyes).getCenter(new THREE.Vector3()).y - wp(J.head).y : 0.07;
    // Centro del ojo derecho (el que se abre al revisar las pupilas), en ejes del hueso head.
    const cajaOjos = eyes && new THREE.Box3().setFromObject(eyes);
    const ojoDer = cajaOjos && J.head.worldToLocal(new THREE.Vector3(cajaOjos.min.x + 0.013, (cajaOjos.min.y + cajaOjos.max.y) / 2, cajaOjos.max.z));
    const entreOjos = cajaOjos && J.head.worldToLocal(cajaOjos.getCenter(new THREE.Vector3()));
    const fosas = pielMesh ? fosasNasales(pielMesh) : null; // a dónde va la boquilla de la naloxona, en ejes del hueso head
    if (fosas) for (const k of Object.values(fosas)) J.head.worldToLocal(k);
    const headInv = wq(J.head).invert();
    const headFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(headInv), headUp = new THREE.Vector3(0, 1, 0).applyQuaternion(headInv);

    // El pecho se mide en reposo, antes de crear las manos (que no cuentan), una vez por modelo.
    if (!pechoPorModelo.has(template)) pechoPorModelo.set(template, medirPecho(root, J));
    const p = { glb: true, modelo: template, root, J, M, hands: rescuerHands(root), pecho: pechoPorModelo.get(template), toLocal, blink, jaw, lips,
      pupil, faceUp, headFwd, headUp, ojoDer, fosas, eyeOpen: EYE_REST, eyeRight: EYE_REST, pupilCheck: -Infinity,
      cara, uMirada, entreOjos, mirada: crearMirada(), usted: { lado: 0, alto: 0 }, expresion: {}, pesos: {}, viva: 0,
      chestAxes, barriga, dedos, dedosPlanos: cerrar(0.3), cerrar, reposo, tint: TINT, tintCy: TINT_CY };
    // El reloj se mide en reposo (antes de groundPoses, que deja al personaje en otra pose), una vez por modelo.
    if (conReloj && RELOJ_GLB) {
      if (!relojPorModelo.has(template)) relojPorModelo.set(template, ajusteReloj(model, J));
      p.reloj = relojPorModelo.get(template);
    }
    // La boca también se mide en reposo, una vez por modelo.
    if (!bocaPorModelo.has(template)) bocaPorModelo.set(template, medirBoca(model, J));
    p.boca = bocaPorModelo.get(template);
    // La altura de cada pose depende solo del modelo y de POSES: se calcula una vez por modelo (recorre todos los
    // vértices con el esqueleto en cuatro poses) y no en cada caso.
    if (!sueloPorModelo.has(template)) sueloPorModelo.set(template, groundPoses(p));
    p.ground = sueloPorModelo.get(template);
    p.pelos = pelos.filter((o) => o.geometry.userData.cae !== undefined);
    for (const o of p.pelos) { (o.morphTargetDictionary ??= {}).cae = o.geometry.userData.cae; (o.morphTargetInfluences ??= [])[o.geometry.userData.cae] = 0; }
    return p;
  }

  // Ojos: 0 cerrados, 1 abiertos (claves de forma eyeBlinkLeft/Right de MPFB en piel, cejas y pestañas).
  // Sin responder quedan entreabiertos (EYE_REST), como suele verse en una sobredosis.
  const EYE_REST = 0.12;
  function setLids(p, izq, der = izq) {
    for (const o of p.blink) {
      const d = o.morphTargetDictionary;
      o.morphTargetInfluences[d.eyeBlinkLeft] = 1 - izq;
      o.morphTargetInfluences[d.eyeBlinkRight] = 1 - der;
    }
    p.M?.parpado?.cierra.set(1 - izq, 1 - der);
  }

  // Pupila: el shader agranda o achica el disco negro de la textura del ojo de MakeHuman. La textura trae los dos
  // ojos; centros (UV, origen arriba a la izquierda) y radios medidos sobre brown_eye.png: pupila 0.037, iris 0.114.
  // El iris real mide unos 11.7 mm, así que el radio en la textura es mm / 11.7 × 0.114.
  const OJO = { c: [[0.708, 0.298], [0.290, 0.708]], rp: 0.037, ri: 0.114, irisMM: 11.7 };
  const pupilRadius = (mm) => Math.min(OJO.ri * 0.8, Math.max(0.006, mm / OJO.irisMM * OJO.ri));
  function pupilShader(o, uMirada) {
    const m = o.material, u = { value: OJO.rp }, f = (x) => x.toFixed(4), gira = girarOjos(o.geometry, uMirada);
    // Altura en el ojo: 0 en el centro, 1 arriba.
    const caja = new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position), alto = { value: new THREE.Vector2((caja.min.y + caja.max.y) / 2, 2 / (caja.max.y - caja.min.y)) };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uPupil = u; Object.assign(sh.uniforms, gira.uniforms);
      sh.fragmentShader = `uniform float uPupil;
vec2 pupila(vec2 uv, vec2 c) {
  vec2 d = uv - c; float r = length(d);
  if (r >= ${f(OJO.ri)} || r < 1e-5) return uv;
  float r0 = r < uPupil ? r * ${f(OJO.rp)} / uPupil : ${f(OJO.rp)} + (r - uPupil) * ${f(OJO.ri - OJO.rp)} / (${f(OJO.ri)} - uPupil);
  return c + d / r * r0;
}
` + sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  diffuseColor *= texture2D(map, pupila(pupila(vMapUv, vec2(${OJO.c[0].map(f)})), vec2(${OJO.c[1].map(f)})));
  // El iris de la textura es rojo puro (la fibra viene en ese canal): se lleva a marrón, con su borde oscuro. El blanco se
  // apaga hacia las esquinas y debajo del párpado de arriba, que le da sombra: parejo se veía como el ojo de un muñeco.
  float ojR = min(distance(vMapUv, vec2(${OJO.c[0].map(f)})), distance(vMapUv, vec2(${OJO.c[1].map(f)}))) / ${f(OJO.ri)};
  vec3 ojIris = diffuseColor.r * vec3(0.62, 0.34, 0.19) * mix(1.15, 0.4, smoothstep(0.72, 1.0, ojR));
  diffuseColor.rgb = mix(ojIris, diffuseColor.rgb * mix(0.8, 0.42, smoothstep(1.1, 2.3, ojR)), smoothstep(0.96, 1.08, ojR));
  diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.05, 0.5, vOjY);
#endif`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(0.07, 0.42, smoothstep(0.95, 1.15, ojR)); // la córnea es lisa: un punto de luz y la pupila negra, no gris`);
      sh.uniforms.uOjY = alto;
      sh.fragmentShader = 'varying float vOjY;\n' + sh.fragmentShader;
      sh.vertexShader = `uniform vec2 uOjY;\nvarying float vOjY;\n${gira.glsl}` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n  ${gira.normal}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n  ${gira.posicion}\n  vOjY = (transformed.y - uOjY.x) * uOjY.y; // la sombra del párpado no gira con el ojo`);
    };
    m.customProgramCacheKey = () => 'pupila';
    return u;
  }

  // Vómito: aparece en el piso junto a la boca (de lado, frente a la cara; boca arriba, al lado de la cabeza).
  function placeVomit() {
    const hq = person.J.head.getWorldQuaternion(new THREE.Quaternion()), h = headWorld();
    const fwd = (person.headFwd || new THREE.Vector3(0, 0, 1)).clone().applyQuaternion(hq);
    const flat = new THREE.Vector3(fwd.x, 0, fwd.z);
    let p;
    // Boca arriba se pone del lado al que se gira en la posición de rescate (+x), para que no lo tape el brazo.
    if (flat.length() < 0.35) { p = h.clone().add(new THREE.Vector3(0.27, 0, -0.03)); flat.set(1, 0, 0); }
    else { flat.normalize(); p = h.clone().addScaledVector(flat, 0.2); }
    props.vomit.position.set(p.x, alturaApoyo(p.x, p.z), p.z);
    props.vomit.rotation.y = Math.atan2(flat.x, flat.z);
    props.vomit.scale.setScalar(0.2);
  }

  // Altura de la superficie donde se apoya el charco en (x, z): el piso o, si hay, la alfombra que está encima.
  // Se lanza un rayo hacia abajo contra el escenario (horneado o procedural) y se toma el punto más alto que esté
  // cerca del piso: así una mesa o una cama al lado no cuentan. Se suma una separación para que no parpadee.
  const SEPARACION_CHARCO = 0.002, ALTURA_MAX_APOYO = 0.06;
  const rayo = new THREE.Raycaster(), ABAJO = new THREE.Vector3(0, -1, 0);
  function alturaApoyo(x, z) {
    let y = 0;
    if (setGroup) {
      setGroup.updateMatrixWorld(true);
      rayo.set(new THREE.Vector3(x, ALTURA_MAX_APOYO + 0.5, z), ABAJO);
      for (const hit of rayo.intersectObject(setGroup, true)) {
        if (!hit.object.isMesh || !hit.object.visible) continue;
        if (hit.point.y <= ALTURA_MAX_APOYO && hit.point.y > y) y = hit.point.y;
      }
    }
    return y + SEPARACION_CHARCO;
  }
  // Al cambiar de escenario (el procedural se cambia por el horneado cuando termina de cargar), el charco que ya
  // está a la vista se vuelve a apoyar sobre la superficie nueva, en el mismo lugar junto a la boca.
  function reapoyarCharco() {
    if (props.vomit?.visible) props.vomit.position.y = alturaApoyo(props.vomit.position.x, props.vomit.position.z);
    if (props.phone?.userData.huella) apoyarEnPiso(props.phone);
  }
  // Solo lectura, para pruebas y diagnóstico: dónde está el charco y sobre qué escenario.
  function charco() {
    const v = props.vomit;
    return v ? { visible: v.visible, x: v.position.x, y: v.position.y, z: v.position.z, apoyo: alturaApoyo(v.position.x, v.position.z), escenarioGLB } : null;
  }

  // Sombra de contacto: elipse oscura bajo el cuerpo, de la cabeza a los tobillos.
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
  // Con el escenario horneado y el personaje GLB, la sombra sigue la forma del cuerpo (sombraContacto.js). El óvalo de
  // siempre queda para el maniquí y el escenario de respaldo.
  let contacto = null, contactoHasta = 0, contactoCuadro = 0;
  function updateShadow() {
    const J = person.J;
    const real = Boolean(escenarioGLB && person.glb);
    props.shadow.visible = !real;
    if (real) {
      // Quieta, la silueta casi no cambia: se vuelve a dibujar cada 12 cuadros (con las compresiones, cada 4). En
      // movimiento, en todos.
      const mueve = state.t < contactoHasta || state.cons === 3;
      if (!mueve && contactoCuadro++ % (state.anim === 'cpr' ? 4 : 12)) return;
      if (!mueve) medirSombra(); // el modelo del teléfono puede llegar después que la persona
      J.head.getWorldPosition(_a); J.ankleL.getWorldPosition(_b);
      contacto.dibujar(conSombra(), (_a.x + _b.x) / 2, (_a.z + _b.z) / 2, luces.key.position, LUZ[casoActual].sombra);
      return;
    }
    J.head.getWorldPosition(_a); J.ankleL.getWorldPosition(_b); J.ankleR.getWorldPosition(_c); J.spine.getWorldPosition(_d);
    _b.add(_c).multiplyScalar(0.5);
    const ax = _a.x - _b.x, az = _a.z - _b.z, len = Math.hypot(ax, az);
    const s = props.shadow;
    s.position.set((_a.x + _b.x + 2 * _d.x) / 4, 0.003, (_a.z + _b.z + 2 * _d.z) / 4);
    s.rotation.set(-Math.PI / 2, 0, Math.atan2(-ax, -az));
    s.scale.set(0.62, Math.max(0.7, len + 0.45), 1);
  }

  // Cuánto sale el abdomen al respirar por su cuenta (respiración diafragmática) y con las respiraciones de rescate, que
  // levantan más el pecho. Pedido de la persona a cargo (23 de diciembre de 2026): al verificar la respiración se tiene
  // que notar si el abdomen sube y baja. Es solo visual; antes era 0.05 y con 4 por minuto subía unos 4 mm.
  // AIRE: con cada respiración de rescate el pecho sube algo más que con una propia.
  const ABDOMEN = 0.18, ABDOMEN_RESCATE = 0.05, AIRE = 1.1;
  // Escala de respiración en ejes del cuerpo (x ancho, y largo, z profundidad) → ejes locales del hueso.
  // HUNDE: cuánto baja el esternón en cada compresión de la RCP, en metros (solo visual). AHA: al menos 5 cm en
  // adultos. El pecho se aplana lo que haga falta en cada cuerpo para bajar eso (hundePecho), hasta COMPRIME_MAX.
  const HUNDE = 0.05, COMPRIME_MAX = 0.34;
  const hundePecho = (p) => Math.min(COMPRIME_MAX, HUNDE / Math.max(0.05, p.pecho.sup - p.pecho.hueso));
  const _bodyScale = [1, 1, 1];
  // barriga: cuánto crece la barriga hacia el frente. Al entrar el aire el diafragma la empuja hacia afuera, y al
  // comprimir el pecho también sale un poco.
  function breathe(p, sx, sz, barriga = 0) {
    if (p.barriga) {
      _bodyScale[0] = 1 + barriga * 0.3; _bodyScale[2] = 1 + barriga;
      p.barriga.b.scale.set(...p.barriga.axes.map((i) => _bodyScale[i]));
    }
    _bodyScale[0] = sx; _bodyScale[2] = sz;
    if (p.chestAxes) p.J.chest.scale.set(...p.chestAxes.map((i) => _bodyScale[i])); else p.J.chest.scale.set(sx, 1, sz);
  }
  // El cuerpo con el pecho lleno (amp, 0 a 1) o comprimido (sq, 0 a 1). Devuelve cuánto se escala el fondo del pecho.
  function inflar(p, amp, abdomen, sq = 0) {
    const sz = 1 + 0.07 * amp - (sq ? hundePecho(p) * sq : 0);
    breathe(p, 1 + 0.025 * amp + 0.02 * sq, sz, abdomen * amp + 0.07 * sq);
    return sz;
  }
  // Lo que cuelga del pecho y de la barriga (la espalda alta, el cuello y los hombros) no sigue su escala: al respirar suben el
  // pecho y el abdomen, y al comprimir baja el esternón, sin mover la cabeza ni los brazos. Se deshace en la matriz del hueso.
  // Con una escala inversa en el hijo no bastaba: va girado, y la cabeza subía y bajaba hasta 3.5 cm al respirar y se aplanaba
  // un 15 % con cada compresión.
  const _deshace = new THREE.Matrix4();
  function sinEscalaDelPadre(hueso) {
    hueso.updateMatrix = function () {
      THREE.Object3D.prototype.updateMatrix.call(this);
      const s = this.parent.scale;
      if (s.x !== 1 || s.y !== 1 || s.z !== 1) this.matrix.premultiply(_deshace.makeScale(1 / s.x, 1 / s.y, 1 / s.z));
    };
  }

  // Apoyo en el piso: altura de la raíz en cada pose y, acostada boca arriba, pequeños giros para que el peso descanse
  // donde descansa el de una persona (nalgas, espalda alta, talones, brazos y nuca). Se calcula una vez por modelo.
  // Un cuerpo sin fuerza no queda rígido: antes se apoyaba en la nalga y la nuca, y la espalda, los brazos y las piernas
  // quedaban de 2 a 8 cm en el aire (se notaba en la vista del pecho).
  // - inclina: giro del tronco sobre las nalgas hasta apoyar la espalda alta.
  // - cadera: extensión de las dos caderas hasta apoyar los talones.
  // - brazoL, brazoR: giro del hombro hasta apoyar el antebrazo o la mano.
  // - nuca: el cuello se dobla y la cabeza se extiende lo mismo. La cabeza sube o baja sin cambiar su inclinación, que
  //   es la que muestra la vía aérea cerrada o abierta (ver repartir, para cuando el cuello solo no alcanza).
  // El pelo puede quedar hasta PELO_BAJO bajo el piso (el pelo largo se reparte en el piso).
  // HUNDIDO: la carne y la ropa se aplanan contra el piso. La malla no se deforma, pero si baja un poco el piso tapa lo
  // que sobra y la zona de apoyo se ve ancha, no una línea.
  const HUNDIDO = 0.012, PELO_BAJO = 0.03, ALFOMBRA = 0.012, ACOSTADA = new Set(['supine', 'open']);
  const LIMITES = { inclina: [-4, 12], cadera: [-6, 20], brazoL: [-8, 24], brazoR: [-8, 24], cabeza: [-62, 40] };
  // Giro total para apoyar la cabeza, repartido en orden: primero el cuello (nuca); si llega a su límite, la cabeza cede un
  // poco hacia atrás (alza), y en último caso la espalda alta (dorso).
  const entre = (x, a, b) => Math.max(a, Math.min(b, x));
  const repartir = (g) => ({ nuca: Math.max(-42, g), alza: entre(g + 42, -12, 0), dorso: entre(g + 54, -8, 0) });
  const ZONAS = [['cabeza', /^(head|neck)$/], ['tronco', /^chest$/], ['nalgas', /^(spine|hip[LR])$/], ['piernaL', /^(kneeL|ankleL|ball_l)$/], ['piernaR', /^(kneeR|ankleR|ball_r)$/],
    ['brazoL', /^elL$|_l$/], ['brazoR', /^elR$|_r$/]];
  // Zona de cada vértice (de la muestra), por el hueso que más pesa en él.
  function zonasDe(malla, paso) {
    const { skinIndex: si, skinWeight: sw } = malla.geometry.attributes, out = [], n = verticesBase(malla);
    const deHueso = malla.skeleton.bones.map((b) => (/^clavicle/.test(b.name) ? 'tronco' : ZONAS.find(([, re]) => re.test(b.name))?.[0]));
    for (let i = 0; i < n; i += paso) {
      let k = 0;
      for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j;
      const zona = deHueso[si.getComponent(i, k)];
      if (zona) out.push([i, zona]);
    }
    return out;
  }
  // Posición de rescate: la mano de arriba va al piso, delante de la barbilla, y el codo descansa por delante del pecho,
  // sobre el brazo de abajo. La boca y la nariz quedan a la vista. Antes el antebrazo quedaba en el aire, delante de la
  // cara. Dos huesos con largo fijo (hombro-codo y codo-muñeca) y un solo grado libre: hacia dónde dobla el codo. Devuelve
  // los giros locales de hombro, codo, mano y dedos.
  const MEJILLA = { x: 0.23, y: 0.04, z: 0.17 }; // muñeca: por delante del hueso de la cabeza, sobre el piso, hacia el pecho
  function brazoArriba(p, piso) {
    const H = p.J.head.getWorldPosition(new THREE.Vector3());
    for (const [k, q] of Object.entries(p.dedosPlanos)) p.J[k].quaternion.copy(q);
    return { ...p.dedosPlanos, ...doblarBrazo(p, 'R', new THREE.Vector3(H.x + MEJILLA.x, piso + MEJILLA.y, H.z + MEJILLA.z), new THREE.Vector3(1, -0.45, 0.5),
      new THREE.Vector3(-0.5, -0.04, -1), new THREE.Vector3(0, -1, 0)) };
  }
  // Sentada, los antebrazos descansan sobre las rodillas y las manos cuelgan sueltas por delante. Antes los brazos quedaban
  // en el aire, extendidos hacia el frente. El codo va hacia afuera y abajo.
  function brazosEnRodillas(p) {
    const out = {};
    for (const [l, k, x] of [['L', 'kneeL', 1], ['R', 'kneeR', -1]]) {
      const K = en(p.J[k]), e = en(p.J['el' + l]).distanceTo(en(p.J['hand_' + l.toLowerCase()])) / 0.27; // según el largo del antebrazo
      Object.assign(out, doblarBrazo(p, l, new THREE.Vector3(K.x - 0.02 * x, K.y + 0.02 + 0.046 * e, K.z + 0.115 * e - 0.01 * (1 - e) / 0.3), new THREE.Vector3(x, -0.3, 0),
        new THREE.Vector3(-0.45 * x, -0.45, 0.77).normalize(), new THREE.Vector3(-0.1 * x, -0.85, -0.5).normalize()));
    }
    return out;
  }
  // Mano derecha a la mejilla (vergüenza, miedo), a la boca (asco) o a la nariz (efectos de la naloxona). Se calcula una vez
  // por modelo desde la cara de cada persona, con la cabeza ya inclinada. Con giros fijos la mano llegaba a la frente.
  // baja: cuánto se inclina la cabeza (grados). en: punto de la cara, desde el centro de la boca. toca: la parte de la mano
  // que llega ahí. dedos y palma: hacia dónde van. cierra: cuánto se cierran los dedos (1: mano suelta). Los vectores están en
  // los ejes de la cara: izquierda de la persona, arriba y al frente.
  const GESTOS = {
    cara: { baja: 14, en: [-0.058, 0.035, -0.03], toca: 'middle_02_r', dedos: [0.12, 0.95, -0.28], palma: [0.86, 0.02, -0.5], cierra: 0.3 },
    boca: { baja: 8, en: [0.024, -0.024, 0], toca: 'middle_02_r', dedos: [0.82, 0.42, 0.26], palma: [0.3, 0.05, -1], cierra: 0.6 },
    nariz: { baja: 10, en: [0.004, 0.026, 0.004], toca: 'index_02_r', dedos: [0.92, 0.25, -0.1], palma: [0, -0.4, -0.9], cierra: 1.5 },
  };
  const HUESOS_GESTO = ['shR', 'elR', 'hand_r', ...['index', 'middle', 'ring', 'pinky'].flatMap((d) => [1, 2, 3].map((i) => `${d}_0${i}_r`))];
  // Cuánto entran los dedos de la mano derecha en la cara (metros). Mira uno de cada dos puntos: alcanza y tarda la cuarta parte.
  function entraEnCara(piel, head) {
    const g = piel.geometry, { skinIndex: si, skinWeight: sw, normal } = g.attributes, b = piel.skeleton.bones, h = b.indexOf(head), v = new THREE.Vector3(), M = new THREE.Matrix4();
    const partes = g.userData.dedosYCara ??= (() => {
      const dedos = [], cara = [], n = verticesBase(piel), yema = b.map((x) => /^((index|middle|ring)_0[23]|thumb_03)_r$/.test(x.name));
      for (let i = 0; i < n; i += 2) { const k = [0, 1, 2, 3].reduce((m, j) => (sw.getComponent(i, j) > sw.getComponent(i, m) ? j : m), 0), x = si.getComponent(i, k); if (yema[x]) dedos.push(i); else if (x === h && sw.getComponent(i, k) > 0.9) cara.push(i); }
      return { dedos, cara };
    })();
    piel.skeleton.update(); M.copy(head.matrixWorld).multiply(piel.skeleton.boneInverses[h]).multiply(piel.bindMatrix);
    const P = partes.cara.map((i) => v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(M).toArray()); let entra = 0;
    for (const i of partes.dedos) {
      piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld);
      let d = 0.03 ** 2, m = -1; for (let k = 0; k < P.length; k++) { const q = P[k], e = (q[0] - v.x) ** 2 + (q[1] - v.y) ** 2 + (q[2] - v.z) ** 2; if (e < d) { d = e; m = k; } }
      if (m >= 0) { const q = P[m]; v.x -= q[0]; v.y -= q[1]; v.z -= q[2]; entra = Math.max(entra, -v.dot(_giroN.fromBufferAttribute(normal, partes.cara[m]).transformDirection(M))); }
    }
    return entra;
  }
  const _giroN = new THREE.Vector3();
  function gestosDeMano(p, piel) {
    if (!p.boca || !piel || !p.J.index_03_r) return null;
    const J = p.J, out = {}, en = (k) => J[k].getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3();
    const antes = Object.fromEntries(['neck', 'head', ...HUESOS_GESTO].map((k) => [k, J[k].quaternion.clone()]));
    const cabeza = zonasDe(piel, 1).filter(([, zona]) => zona === 'cabeza');
    for (const [cual, g] of Object.entries(GESTOS)) {
      for (const [k, parte] of [['neck', 0.4], ['head', 0.6]]) J[k].quaternion.premultiply(giroExtra(p, POSES.sitting, k, [g.baja * parte, 0, 0]));
      p.root.updateMatrixWorld(true); piel.skeleton.update();
      const hq = J.head.getWorldQuaternion(new THREE.Quaternion()), arriba = p.headUp.clone().applyQuaternion(hq), frente = p.headFwd.clone().applyQuaternion(hq);
      const lado = new THREE.Vector3().crossVectors(arriba, frente);
      const cara = ([x, y, z]) => lado.clone().multiplyScalar(x).addScaledVector(arriba, y).addScaledVector(frente, z);
      const dedos = cara(g.dedos).normalize(), palma = cara(g.palma).normalize(), cerrada = p.cerrar(g.cierra);
      for (const k in cerrada) J[k].quaternion.copy(cerrada[k]);
      const punto = new THREE.Vector3().setFromMatrixPosition(p.boca).applyMatrix4(J.head.matrixWorld).add(cara(g.en));
      // La piel más salida en ese punto, y de ahí la mitad del grueso de un dedo.
      let sale = -Infinity;
      for (const [i] of cabeza) {
        piel.getVertexPosition(i, v).applyMatrix4(piel.matrixWorld).sub(punto);
        const h = -v.dot(palma);
        if (h > sale && h < 0.06 && v.lengthSq() - h * h < 0.018 ** 2) sale = h;
      }
      if (sale > -Infinity) punto.addScaledVector(palma, -sale - 0.01);
      const T = punto.clone().addScaledVector(dedos, -0.13);
      const llevar = () => { out[cual] = { ...cerrada, ...doblarBrazo(p, 'R', T.clone(), new THREE.Vector3(-0.5, -1, 0.1), dedos, palma) }; };
      for (let k = 0; k < 3; k++) { llevar(); T.add(punto).sub(en(g.toca)); }
      for (let k = 0; k < 2; k++) { const entra = entraEnCara(piel, J.head); if (entra > 0.0015) { T.addScaledVector(palma, -entra); llevar(); } } // las yemas se apoyan, no entran
      for (const k in antes) J[k].quaternion.copy(antes[k]);
    }
    p.root.updateMatrixWorld(true);
    return out;
  }
  // Giro que lleva una articulación de su pose a esa pose con un giro extra (grados).
  function giroExtra(p, pose, k, extra) {
    const giro = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * D, e[1] * D, e[2] * D));
    const a = giro(pose[k]), b = a.clone().multiply(giro(extra));
    return p.toLocal ? p.toLocal(k, b).multiply(p.toLocal(k, a).invert()) : b.multiply(a.invert());
  }
  const en = (o) => o.getWorldPosition(new THREE.Vector3());
  const girarEnMundo = (o, q) => { // sin mover los hijos de antes
    const padre = o.parent.getWorldQuaternion(new THREE.Quaternion());
    o.quaternion.copy(padre.clone().invert().multiply(q).multiply(padre).multiply(o.quaternion)); o.updateMatrixWorld(true);
  };
  // Brazo o pierna: lleva el extremo (muñeca, tobillo) a T doblando el codo o la rodilla hacia `polo`. Los huesos no cambian
  // de largo; si T queda muy lejos, se estira casi del todo.
  function dosHuesos(raiz, medio, extremo, T, polo) {
    const S0 = en(raiz), E0 = en(medio), W0 = en(extremo);
    const largo = S0.distanceTo(E0), ante = E0.distanceTo(W0), d = T.clone().sub(S0);
    const L = Math.min(d.length(), (largo + ante) * 0.985); d.normalize(); T.copy(S0).addScaledVector(d, L);
    const m = (largo * largo - ante * ante + L * L) / (2 * L), alto = Math.sqrt(Math.max(0, largo * largo - m * m));
    const E = S0.clone().addScaledVector(d, m).addScaledVector(polo.clone().addScaledVector(d, -polo.dot(d)).normalize(), alto);
    const entre = (a, b) => new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize());
    girarEnMundo(raiz, entre(E0.clone().sub(S0), E.clone().sub(S0)));
    girarEnMundo(medio, entre(en(extremo).sub(en(medio)), T.clone().sub(en(medio))));
  }
  // Lleva la muñeca a T doblando el codo hacia `haciaCodo`, y orienta la mano (hacia dónde van los dedos y la palma).
  function doblarBrazo(p, lado, T, haciaCodo, haciaDedos, haciaPalma) {
    const l = lado.toLowerCase(), shR = p.J['sh' + lado], elR = p.J['el' + lado], mano = p.J['hand_' + l];
    dosHuesos(shR, elR, mano, T, haciaCodo);
    const i1 = p.J['index_01_' + l], m1 = p.J['middle_01_' + l], p1 = p.J['pinky_01_' + l], t3 = p.J['thumb_03_' + l];
    if (i1 && m1 && p1 && t3) {
      const ejes = (dedos, palma) => { const x = new THREE.Vector3().crossVectors(dedos, palma).normalize(); return new THREE.Matrix4().makeBasis(dedos, palma.clone().crossVectors(x, dedos).normalize(), x); };
      const dedos = en(m1).sub(en(mano)).normalize(), palma = en(p1).sub(en(i1)).cross(dedos).normalize();
      if (palma.dot(en(t3).sub(en(i1))) < 0) palma.negate();
      girarEnMundo(mano, new THREE.Quaternion().setFromRotationMatrix(ejes(haciaDedos.clone().normalize(), haciaPalma)).multiply(new THREE.Quaternion().setFromRotationMatrix(ejes(dedos, palma)).invert()));
    }
    return { ['sh' + lado]: shR.quaternion.clone(), ['el' + lado]: elR.quaternion.clone(), ['hand_' + l]: mano.quaternion.clone() };
  }
  function groundPoses(p) {
    const out = {}, v = new THREE.Vector3(), cuerpo = [], pelo = [];
    p.root.traverse((o) => { if (o.isSkinnedMesh) (o.material.name === 'Pelo' ? pelo : cuerpo).push(o); });
    const recorrer = (mallas, f) => {
      for (const m of mallas) {
        m.skeleton.update();
        for (let i = 0, n = verticesBase(m); i < n; i++) f(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld));
      }
    };
    const poner = (name, ajuste) => {
      const T = poseTargets(name, p, ajuste);
      applyPoseInstant(p, T); p.root.updateMatrixWorld(true);
      return T;
    };
    const z = (k) => p.J[k].getWorldPosition(new THREE.Vector3()).z;
    const muestra = p.J.hipL && p.J.hand_l ? cuerpo.map((m) => [m, zonasDe(m, 3)]) : null;
    const medir = () => {
      // Espalda alta: de la mitad del tronco hacia el cuello. Más abajo cuelga la camisa y está la curva de la cintura.
      const min = {}, mitad = (z('hipL') + 2 * z('neck')) / 3;
      for (const [m, lista] of muestra) {
        m.skeleton.update();
        for (const [i, zona] of lista) {
          m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
          if (zona === 'tronco' && v.z > mitad) continue;
          if (!min[zona] || v.y < min[zona].y) min[zona] = { x: v.x, y: v.y, z: v.z };
        }
      }
      min.piernas = min.piernaL.y < min.piernaR.y ? min.piernaL : min.piernaR;
      return min;
    };
    for (const name of Object.keys(POSES)) {
      const a = { inclina: 0, cadera: 0, brazoL: 0, brazoR: 0, cabeza: 0, ...repartir(0) };
      // Cada vuelta mide lo más bajo de cada zona y gira lo que haga falta (Newton). El cuerpo va a lo largo de z, con la
      // cabeza hacia -z. Primero el tronco, que mueve todo lo demás.
      if (ACOSTADA.has(name) && muestra) {
        for (let k = 0; k < 12; k++) {
          const antes = Object.values(a);
          poner(name, a);
          const m = medir(), piso = m.nalgas.y, girar = (c, sube, brazo) => { a[c] = Math.max(LIMITES[c][0], Math.min(LIMITES[c][1], a[c] + Math.atan2(sube, Math.max(0.06, brazo)) / D)); };
          girar('inclina', m.tronco.y - piso, m.nalgas.z - m.tronco.z);
          if (k < 1) continue;
          girar('cadera', m.piernas.y - piso, m.piernas.z - z('hipL'));
          girar('brazoL', m.brazoL.y - piso, m.brazoL.z - z('shL'));
          girar('brazoR', m.brazoR.y - piso, m.brazoR.z - z('shR'));
          girar('cabeza', piso - m.cabeza.y, a.cabeza < -54 ? z('chest') - z('head') : z('neck') - z('head'));
          if (name !== 'supine') a.cabeza = Math.max(-42, a.cabeza); // con la vía aérea abierta la cabeza no cambia de inclinación
          Object.assign(a, repartir(a.cabeza));
          if (k > 2 && Object.values(a).every((x, i) => Math.abs(x - antes[i]) < 0.1)) break; // ya no cambia
        }
      }
      // Sentada: las nalgas y los pies en el piso (antes los pies sostenían el cuerpo y las nalgas quedaban en el aire). Se
      // doblan más las caderas y el pie gira lo mismo al revés, para seguir plano.
      if (name === 'sitting' && muestra) {
        for (let k = 0; k < 6; k++) {
          poner(name, a);
          const m = medir();
          a.cadera = Math.max(-34, Math.min(10, a.cadera + Math.atan2(m.piernas.y - m.nalgas.y, m.piernas.z - z('hipL')) / D));
        }
        poner(name, a);
        a.fijos = brazosEnRodillas(p);
        a.gestos = gestosDeMano(p, cuerpo.find((m) => m.material.name === 'Piel'));
      }
      // De lado: descansa en el hombro y la cadera de abajo. El tronco se inclina hasta apoyar el hombro, y la pierna y el
      // brazo de abajo giran en el plano del cuerpo hasta tocar el piso. La cabeza baja hasta apoyarse.
      if (name === 'side' && muestra) {
        Object.assign(a, { lado: 0, brazoAbajo: 0, piernaAbajo: 0, ladea: 0 });
        const girar = (c, tope, sube, brazo) => { a[c] = Math.max(-tope, Math.min(tope, a[c] + Math.atan2(sube, Math.max(0.1, brazo)) / D)); };
        const plano = (k, m) => { const h = p.J[k].getWorldPosition(new THREE.Vector3()); return Math.hypot(m.x - h.x, m.z - h.z); };
        for (let k = 0; k < 7; k++) {
          poner(name, a);
          const m = medir(), piso = m.nalgas.y;
          girar('lado', 9, m.tronco.y - piso, m.nalgas.z - m.tronco.z);
          if (k < 1) continue;
          girar('piernaAbajo', 20, m.piernaL.y - piso, plano('hipL', m.piernaL));
          girar('brazoAbajo', 40, m.brazoL.y - piso, plano('shL', m.brazoL));
          // Mitad en el cuello y mitad en la cabeza.
          girar('ladea', 14, piso - m.cabeza.y, plano('neck', m.cabeza));
        }
        // La mano baja o sube hasta que lo más bajo de ella toca el piso (los dedos cambian de largo entre personas).
        let sube = 0;
        for (let k = 0; k < 4; k++) {
          delete a.fijos; poner(name, a);
          const piso = medir().nalgas.y;
          a.fijos = brazoArriba(p, piso + sube);
          p.root.updateMatrixWorld(true);
          sube += piso + 0.006 - medir().brazoR.y;
        }
      }
      const T = poner(name, a), zonas = muestra ? medir() : null;
      let minCuerpo = Infinity, minPelo = Infinity;
      // La barriga y la ropa de la cintura cuelgan y se aplanan: no sostienen el cuerpo (zonasDe no las cuenta).
      if (zonas) minCuerpo = Math.min(...Object.entries(zonas).map(([k, w]) => (a.fijos && (k === 'brazoR' || name === 'sitting' && k === 'brazoL') ? Infinity : w.y)));
      else recorrer(cuerpo, (w) => { if (w.y < minCuerpo) minCuerpo = w.y; });
      recorrer(pelo, (w) => { if (w.y < minPelo) minPelo = w.y; });
      out[name] = { y: Math.max(T._rootP.y - minCuerpo - (name === 'sitting' ? 0.006 : HUNDIDO), T._rootP.y - minPelo - PELO_BAJO), ajuste: a };
      // Altura de los tobillos y hacia dónde queda «arriba» en ejes del pie: sentada, la planta está apoyada (piesEnPiso).
      if (muestra) out[name].pies = ['ankleL', 'ankleR'].map((k) => ({ y: en(p.J[k]).y - T._rootP.y + out[name].y,
        arriba: new THREE.Vector3(0, 1, 0).applyQuaternion(p.J[k].getWorldQuaternion(new THREE.Quaternion()).invert()) }));
      // Para diagnóstico: a qué altura del piso queda cada zona (cm).
      if (zonas) out[name].zonas = Object.fromEntries(Object.entries(zonas).map(([k, w]) => [k, +((w.y - T._rootP.y + out[name].y) * 100).toFixed(1)]));
      if (name === 'side') for (const o of pelo) caerPelo(o, cuerpo, p.reposo, T._rootP.y - out.side.y + ALFOMBRA);
    }
    return out;
  }

  // Lo que da sombra de contacto: el cuerpo, el teléfono y el kit que está en el piso.
  const conSombra = () => [person.root, props.phone].filter(Boolean);
  function medirSombra() {
    const m = [];
    person.root.traverse((o) => { if (o.isSkinnedMesh && o.castShadow) m.push(o); });
    for (const g of conSombra().slice(1)) g.traverse((o) => { if (o.isMesh) m.push(o); });
    contacto.mallas(m);
  }
  function setPerson(p) {
    if (person) { scene.remove(person.root); soltar(person.root); }
    conducta.base = null; // los giros guardados eran de la persona anterior
    person = p; scene.add(p.root); compilarDespues();
    const name = targets ? targets._name : 'supine';
    targets = poseTargets(name); targets._name = name;
    applyPoseInstant(); cambio = null; contactos = midiendo = null;
    if (p.blink) setLids(p, p.eyeOpen);
    if (p.glb) medirSombra();
    contactoHasta = state.t + 1;
  }

  // Poses: rotaciones (rad) por articulación + raíz
  // Boca arriba, la cabeza va casi neutra y los hombros bajan 9° (clavículas; el brazo gira lo mismo al revés). Con la
  // barbilla sobre el pecho (22°) el cuello tenía que doblarse hasta 46° hacia atrás y la cabeza se hundía en los hombros.
  const POSES = {
    supine: {
      root: { p: [0, 0.135, 0], r: [-90, 0, 0] },
      chest: [0, 0, 0], neck: [0, 0, 0], head: [4, 0, 0], clavicle_l: [0, 0, -9], clavicle_r: [0, 0, 9], shR: [0, 0, -23], shL: [0, 0, 23], elR: [-10, 0, 0], elL: [-10, 0, 0],
      hipR: [0, 0, -5], hipL: [0, 0, 5], kneeR: [4, 0, 0], kneeL: [4, 0, 0], ankleR: [20, 0, 0], ankleL: [20, 0, 0],
    },
    open: {
      root: { p: [0, 0.135, 0], r: [-90, 0, 0] },
      chest: [0, 0, 0], neck: [-14, 0, 0], head: [-22, 0, 0], clavicle_l: [0, 0, -9], clavicle_r: [0, 0, 9], shR: [0, 0, -23], shL: [0, 0, 23], elR: [-10, 0, 0], elL: [-10, 0, 0],
      hipR: [0, 0, -5], hipL: [0, 0, 5], kneeR: [4, 0, 0], kneeL: [4, 0, 0], ankleR: [20, 0, 0], ankleL: [20, 0, 0],
    },
    side: {
      root: { p: [0, 0.205, 0], r: 'side' },
      chest: [0, 0, 0], neck: [-8, 0, -14], head: [-14, 0, -8], clavicle_l: [0, 0, 0], clavicle_r: [0, 0, 0],
      shR: [-62, 0, 34], elR: [-112, 0, 0],   // mano de arriba bajo la mejilla
      shL: [-80, 0, -30], elL: [-20, 0, 0],   // brazo de abajo hacia el frente, apoyado en el piso
      hipR: [-78, 0, 24], kneeR: [96, 0, 0], ankleR: [10, 0, 0],
      hipL: [-12, 0, 0], kneeL: [22, 0, 0], ankleL: [10, 0, 0],
    },
    sitting: {
      root: { p: [0, 0.13, -0.16], r: [-12, 0, 0] },
      chest: [0, 0, 0], neck: [18, 0, 0], head: [16, 0, 0], clavicle_l: [0, 0, 0], clavicle_r: [0, 0, 0], shR: [-38, 0, -8], shL: [-38, 0, 8], elR: [-62, 0, 0], elL: [-62, 0, 0],
      // rodillas arriba y pies en el piso (en la v2 las piernas atravesaban el piso)
      hipR: [-130, 0, -10], hipL: [-130, 0, 10], kneeR: [112, 0, 0], kneeL: [112, 0, 0], ankleR: [0, 0, 0], ankleL: [0, 0, 0],
    },
  };
  const qSide = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -108 * D))
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-90 * D, 0, 0)));
  // ajuste: giros en grados para que el cuerpo descanse en el piso (groundPoses los calcula por modelo; ver arriba).
  const SIN_AJUSTE = { inclina: 0, cadera: 0, brazoL: 0, brazoR: 0, nuca: 0 };
  const AJUSTE_DE = { hipR: 'cadera', hipL: 'cadera', shR: 'brazoR', shL: 'brazoL', neck: 'nuca', chest: 'dorso' };
  function poseTargets(name, p = person, ajuste = p.ground?.[name]?.ajuste ?? SIN_AJUSTE) {
    const P = POSES[name], out = { ...p.dedos };
    for (const k of Object.keys(P)) {
      if (k === 'root') continue;
      const x = P[k][0] + ((AJUSTE_DE[k] && ajuste[AJUSTE_DE[k]]) || 0) - (k === 'head' ? ajuste.nuca + (ajuste.dorso ?? 0) - (ajuste.alza ?? 0) : 0)
        - (name === 'sitting' && (k === 'ankleR' || k === 'ankleL') ? ajuste.cadera : 0);
      const zz = P[k][2] + (k === 'shL' ? ajuste.brazoAbajo ?? 0 : k === 'hipL' ? ajuste.piernaAbajo ?? 0 : k === 'neck' || k === 'head' ? (ajuste.ladea ?? 0) / 2 : 0);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x * D, P[k][1] * D, zz * D));
      out[k] = p.toLocal ? p.toLocal(k, q) : q;
    }
    for (const k in ajuste.fijos) out[k] = ajuste.fijos[k].clone();
    out._rootQ = P.root.r === 'side' ? new THREE.Quaternion().setFromEuler(new THREE.Euler(-(ajuste.lado ?? 0) * D, 0, 0)).multiply(qSide) : new THREE.Quaternion().setFromEuler(new THREE.Euler((P.root.r[0] - ajuste.inclina) * D, P.root.r[1] * D, P.root.r[2] * D));
    out._rootP = new THREE.Vector3(...P.root.p);
    if (p.ground) out._rootP.y = p.ground[name].y;
    return out;
  }
  let targets = null;
  let fase = 0, rcpDesde = null, brazos = 0; // fase de la respiración (0 a 1), cuándo empezó la RCP y cuánto han bajado los brazos (0 a 1)

  // ---------- Cambio de posición ----------
  // Cada parte del cuerpo se mueve en su momento (movimiento.js), con la curva de un movimiento humano. Antes todas
  // salían a la vez y a la velocidad máxima, como un muñeco. Mientras dura, el cuerpo se mantiene sobre el piso: se
  // mide lo más bajo de una muestra de vértices y se sube o se baja la raíz, así no flota ni atraviesa el piso al girar.
  let cambio = null; // { t0, dur, desde: { hueso: giro }, rootQ, rootP }
  const MUESTRA = 7; // uno de cada tantos vértices
  // Posiciones de paso, en grados como POSES. `rodar` y `volver` pasan por la misma, con el cuerpo boca arriba: el brazo de
  // este lado estirado sobre el piso, y la otra rodilla doblada con el pie apoyado (la rodilla dobla el doble que la cadera).
  // `sentarse`: las dos rodillas dobladas y los brazos hacia atrás, apoyando las manos.
  const RODILLA = { hip: [-47, 0, 0], knee: [94, 0, 0], ankle: [2, 0, 0] };
  const PASO_LADO = { shL: [0, 14, 80], elL: [-14, 0, 0], hipR: [-47, 0, -4], kneeR: RODILLA.knee, ankleR: RODILLA.ankle };
  const PASOS = {
    rodar: PASO_LADO, volver: PASO_LADO,
    sentarse: { hipL: [-47, 0, 5], hipR: [-47, 0, -5], kneeL: RODILLA.knee, kneeR: RODILLA.knee, ankleL: RODILLA.ankle, ankleR: RODILLA.ankle,
      shL: [40, 0, 20], shR: [40, 0, -20], elL: [-14, 0, 0], elR: [-14, 0, 0] },
  };
  function empezarCambio(de) {
    const desde = {}, paso = {}, nuevo = tipoDeCambio(de, targets._name), J = person.J;
    // Si todavía venía de lado, sigue siendo ese giro: abrirle las vías aéreas no lo convierte en solo acomodar la cabeza.
    const tipo = nuevo === 'acomodar' && cambio?.tipo === 'volver' ? 'volver' : nuevo;
    for (const k of Object.keys(targets)) if (J[k]) desde[k] = J[k].quaternion.clone();
    for (const [k, r] of Object.entries(PASOS[tipo] ?? {})) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D));
      paso[k] = person.toLocal ? person.toLocal(k, q) : q;
    }
    cambio = { tipo, t0: state.t, dur: duracionCambio(tipo), desde, paso, rootQ: person.root.quaternion.clone(), rootP: person.root.position.clone() };
    if (person.ground?.sitting.pies && tipo !== 'acomodar') cambio.pies = [en(J.ankleL).y, en(J.ankleR).y];
    // Al sentarse, el tronco sube mientras las piernas se quedan donde están: la cadera se dobla lo mismo que gira el tronco.
    // Por eso los muslos se llevan con su giro en el mundo; con el giro de la articulación, los pies volaban.
    if (tipo === 'sentarse' && person.glb) {
      const muslo = (k, raiz, q) => { person.root.quaternion.copy(raiz); J[k].quaternion.copy(q); person.root.updateMatrixWorld(true); return J[k].getWorldQuaternion(new THREE.Quaternion()); };
      const acostada = poseTargets('supine')._rootQ;
      cambio.muslos = {};
      for (const k of ['hipL', 'hipR']) {
        cambio.muslos[k] = [muslo(k, cambio.rootQ, desde[k]), muslo(k, acostada, paso[k]), muslo(k, targets._rootQ, targets[k])];
        J[k].quaternion.copy(desde[k]);
      }
      person.root.quaternion.copy(cambio.rootQ); person.root.updateMatrixWorld(true);
      // De lado, el brazo de abajo empuja el piso por el costado y el de arriba se apoya sobre el muslo.
      if (de === 'side') for (const [k, r] of [['shL', [12, 0, 58]], ['elL', [-22, 0, 0]], ['shR', [-34, 0, -12]], ['elR', [-46, 0, 0]]]) paso[k] = person.toLocal(k, new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D)));
    }
  }
  const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), ARRIBA = new THREE.Vector3(0, 1, 0);
  // Giro de una parte: del comienzo al paso y de ahí al final. Los dos tramos se solapan y el movimiento no se detiene.
  function enCamino(out, de, paso, a, [x, y]) { return paso ? out.slerpQuaternions(_qb.slerpQuaternions(de, paso, x), a, y) : out.slerpQuaternions(de, a, y); }
  const _vert = new THREE.Vector3();
  function loMasBajo() {
    let min = Infinity;
    person.root.updateMatrixWorld(true);
    if (!person.apoyos) {
      person.apoyos = [];
      person.root.traverse((o) => { if (o.isSkinnedMesh && !SIN_VOLUMEN.has(o.material.name)) person.apoyos.push([o, zonasDe(o, MUESTRA)]); });
    }
    for (const [o, lista] of person.apoyos) {
      o.skeleton.update();
      for (const [i, zona] of lista) {
        if (zona === 'brazoL' || zona === 'brazoR') continue; // las manos se apoyan solas (manosSobrePiso)
        if (cambio?.pies && (zona === 'piernaL' || zona === 'piernaR')) continue; // y los pies también (piesEnPiso)
        const y = o.getVertexPosition(i, _vert).applyMatrix4(o.matrixWorld).y;
        if (y < min) min = y;
      }
    }
    return min;
  }
  // Si al moverse una mano o un codo queda bajo el piso, el hombro sube lo justo: la mano se apoya en vez de atravesarlo.
  // Antes se levantaba el cuerpo entero y las nalgas quedaban en el aire. Los dedos se levantan desde la muñeca: la palma queda
  // plana sobre el piso.
  const _giro = new THREE.Quaternion(), _h = new THREE.Vector3(), _m = new THREE.Vector3(), _ejeBrazo = new THREE.Vector3();
  function subirDesde(gira, k, alto, peso, minimo) {
    const J = person.J;
    J[gira].getWorldPosition(_h); J[k].getWorldPosition(_m);
    const falta = alto - _m.y;
    if (falta <= 0) return;
    _m.sub(_h); const largo = Math.hypot(_m.x, _m.z); if (largo < minimo) return;
    const giro = Math.asin(Math.min(1, (_m.y + falta) / _m.length())) - Math.atan2(_m.y, largo);
    _ejeBrazo.set(-_m.z, 0, _m.x).normalize(); // sube la punta sin moverla hacia los lados
    _giro.setFromAxisAngle(_ejeBrazo, giro * peso);
    J[gira].parent.getWorldQuaternion(_qa); _qb.copy(_qa).invert().multiply(_giro).multiply(_qa);
    J[gira].quaternion.premultiply(_qb); J[gira].updateMatrixWorld(true);
  }
  const YEMAS = ['l', 'r'].map((l) => ['middle', 'index', 'pinky', 'thumb'].map((d) => `${d}_03_${l}`));
  function manosSobrePiso(peso) {
    person.root.updateMatrixWorld(true);
    for (const [i, [sh, el, mano, dedos]] of [['shL', 'elL', 'hand_l', 'middle_01_l'], ['shR', 'elR', 'hand_r', 'middle_01_r']].entries()) {
      if (!person.J[dedos]) continue;
      for (let v = 0; v < 2; v++) {
        for (const [k, alto] of [[mano, 0.034], [el, 0.045]]) subirDesde(sh, k, alto, peso, 0.05);
        for (const k of YEMAS[i]) subirDesde(mano, k, 0.009, peso, 0.004);
      }
    }
  }
  // Al sentarse se empuja el piso con las manos: la palma plana, los dedos hacia afuera y el codo doblado lo que haga falta.
  function apoyarManos(peso) {
    if (peso <= 0 || !person.J.middle_01_l) return;
    person.root.updateMatrixWorld(true);
    for (const [lado, x] of [['L', 1], ['R', -1]]) {
      const ks = ['sh' + lado, 'el' + lado, 'hand_' + lado.toLowerCase()], J = person.J, antes = ks.map((k) => J[k].quaternion.clone());
      J[ks[2]].getWorldPosition(_m);
      const w = peso * Math.min(1, Math.max(0, (0.15 - _m.y) / 0.09));
      if (w <= 0) continue;
      const T = _m.clone(); T.y = Math.max(0.042, T.y);
      const q = doblarBrazo(person, lado, T, new THREE.Vector3(0.7 * x, 0.1, -0.8), new THREE.Vector3(0.75 * x, -0.06, -0.55), new THREE.Vector3(0, -1, 0));
      ks.forEach((k, i) => J[k].quaternion.slerpQuaternions(antes[i], q[k], w * w * (3 - 2 * w)));
      J[ks[0]].updateMatrixWorld(true);
    }
  }
  // Los pies van por el piso mientras el cuerpo cambia de posición: el tobillo pasa de la altura que tenía a la de la planta
  // apoyada (si la rodilla se dobla) y de ahí a la del final, y la rodilla se dobla lo que haga falta. Antes, al sentarse desde
  // la posición de rescate, las piernas quedaban un momento en el aire. Al girar, el pie de arriba cruza por encima de la otra
  // pierna: ahí sube lo que ella mide (GRUESO) y vuelve a bajar.
  const GRUESO = 0.15; // metros entre el eje de una pierna y el tobillo de la que pasa por encima
  const _seg = new THREE.Vector3(), _w = new THREE.Vector3();
  function porEncimaDe(T, a, b) { // cuánto tiene que subir T para no chocar con la pierna que va de a a b
    _seg.copy(b).sub(a); _w.copy(T).sub(a);
    const f = Math.min(1, Math.max(0, (_w.x * _seg.x + _w.z * _seg.z) / Math.max(1e-6, _seg.x * _seg.x + _seg.z * _seg.z)));
    const d = Math.hypot(_w.x - f * _seg.x, _w.z - f * _seg.z);
    return Math.max(0, a.y + f * _seg.y + GRUESO - T.y) * minimoTiron(1 - d / (1.9 * GRUESO));
  }
  function piesEnPiso(tipo, u) {
    const J = person.J, fin = person.ground[targets._name].pies;
    person.root.updateMatrixWorld(true);
    for (const [i, l] of ['L', 'R'].entries()) {
      const hip = J['hip' + l], knee = J['knee' + l], ankle = J['ankle' + l], planta = person.ground.sitting.pies[i];
      const [x, y] = avanceParte(tipo, 'hip' + l, u), T = en(ankle), polo = en(knee).sub(en(hip).add(T).multiplyScalar(0.5));
      const h = cambio.pies[i] + (planta.y - cambio.pies[i]) * x;
      T.y = h + (fin[i].y - h) * y;
      // Entra y sale poco a poco: al empezar y al terminar, la pose ya tiene las piernas en su lugar.
      if (l === 'R') T.y += porEncimaDe(T, en(J.kneeL), en(J.ankleL)) * Math.min(1, 6 * u, 6 * (1 - u));
      dosHuesos(hip, knee, ankle, T, polo);
      _giro.setFromUnitVectors(planta.arriba.clone().applyQuaternion(ankle.getWorldQuaternion(_qa)), ARRIBA);
      girarEnMundo(ankle, _qb.identity().slerp(_giro, tipo === 'sentarse' ? x : x * (1 - y)).clone());
    }
  }
  function moverCuerpo() {
    if (!cambio) { applyPoseInstant(); return; }
    const { tipo, desde, paso, muslos } = cambio, u = Math.max(0, (ahora() - cambio.t0) / cambio.dur); // antes de 0 espera a las manos
    if (u >= 1) {
      cambio = null; applyPoseInstant();
      // La cara y el pecho ya están en su lugar. La vista general sube si la persona se sentó, salvo que quien usa el
      // simulador haya movido la cámara.
      if ((['face', 'chest', 'legs'].includes(turnos.vista) || !turnos.movida) && (!turnos.turno || turnos.turno === 'revisar')) setView(turnos.vista);
      return;
    }
    for (const k of Object.keys(desde)) enCamino(person.J[k].quaternion, desde[k], paso[k], targets[k], avanceParte(tipo, k, u));
    const a = avanceParte(tipo, 'raiz', u)[1];
    person.root.quaternion.slerpQuaternions(cambio.rootQ, targets._rootQ, a);
    person.root.position.lerpVectors(cambio.rootP, targets._rootP, a); pesarPelo(person);
    if (muslos) {
      person.root.updateMatrixWorld(true);
      for (const k of ['hipL', 'hipR']) {
        const [w0, w1, w2] = muslos[k];
        enCamino(_qa, w0, w1, w2, avanceParte(tipo, k, u));
        person.J[k].quaternion.copy(person.J[k].parent.getWorldQuaternion(_qb).invert().multiply(_qa));
      }
    }
    if (person.glb) {
      const min = loMasBajo();
      if (Number.isFinite(min)) person.root.position.y += (-0.006 - min) * Math.min(1, 8 * u, 8 * (1 - u));
      if (cambio.pies) piesEnPiso(tipo, u);
      if (tipo === 'sentarse') apoyarManos(Math.min(1, Math.max(0, (u - 0.12) / 0.2)) * Math.min(1, Math.max(0, (0.92 - u) / 0.2)));
      manosSobrePiso(Math.min(1, 8 * u, 8 * (1 - u)));
    }
  }
  // Giro pequeño (grados, en los ejes del cuerpo) sobre la pose de una articulación, solo por este cuadro.
  const _eul = new THREE.Euler();
  function sumarGiro(k, x, y = 0, z = 0) {
    const j = person.J[k]; if (!j) return;
    _giro.setFromEuler(_eul.set(x * D, y * D, z * D));
    j.quaternion.premultiply(person.toLocal ? person.toLocal(k, _giro).multiply(person.toLocal(k, _uno).invert()) : _giro);
  }

  // ---------- Conducta al despertar ----------
  // Equivalente web del Random Behavior System de Unity: cada emoción (state.emocion, la pone la
  // conversación al despertar) es un contenedor de bloques de conducta con su porcentaje. Cada pocos segundos se escoge un bloque al
  // azar según esos porcentajes. La agitación (state.agit, 0 a 1) acorta la espera, agranda los gestos y suma un
  // temblor fino, que es parte de la abstinencia.
  // Los giros se escriben como en POSES (grados, sin rotación de reposo) y se convierten con toLocal, así que
  // sirven igual para el GLB y para el maniquí. Se suman a la pose después del slerp y se quitan antes del
  // siguiente, para no acumularse.
  const EMOCIONES = {
    enojo:     { negar: 30, mirar: 30, mecer: 20, quieta: 20 },
    miedo:     { mirar: 35, manoCara: 25, mecer: 20, cabizbaja: 20 },
    confusion: { mirar: 50, quieta: 25, cabizbaja: 25 },
    asco:      { apartar: 35, manoBoca: 30, cabizbaja: 20, quieta: 15 },
    gratitud:  { asentir: 40, quieta: 35, cabizbaja: 25 },
    verguenza: { cabizbaja: 45, manoCara: 30, mirar: 10, quieta: 15 },
    _:         { quieta: 50, mirar: 30, cabizbaja: 20 },
  };
  // Maniquí: giro extra de hombro (z lleva el brazo hacia el centro del cuerpo) y codo sobre la pose sentada, medidos a ojo.
  // Los personajes usan los de gestosDeMano.
  const MANO = { cara: { shR: [0, 0, 38], elR: [-85, 0, 0] }, boca: { shR: [-15, 0, 42], elR: [-88, 0, 0] }, nariz: { shR: [-17, 0, 62], elR: [-100, 0, 0] } };
  // Árbol v2 (state.efectos): al despertar por la naloxona se frota la nariz (reseca o congestionada por el spray),
  // y suda (abstinencia de golpe). Sin temblor: el equipo de prevención pidió quitarlo (23 de diciembre de 2026). Se suma a los bloques de la emoción. Solo cambia lo que se ve.
  const NARIZ = 25, SUDOR = 0.45;
  const MANO_IDS = { manoCara: 'cara', manoBoca: 'boca', manoNariz: 'nariz' };
  // haciaY, haciaP: cuánto se voltea la cabeza para mirar a quien ayuda. Los ojos llegan primero y ponen el resto (animarCara).
  const conducta = { id: 'quieta', hasta: 0, yaw: 0, pitch: 0, mecer: 0, mano: 0, gy: 0, gp: 0, haciaY: 0, haciaP: 0, base: null };
  const HACIA = { lado: 0.6, alto: 0.4, max: 32, deja: 85 }; // parte del giro que hace la cabeza, tope, y desde dónde ya no voltea (grados)
  function nuevaConducta(a) {
    const tabla = { ...(EMOCIONES[state.emocion] || EMOCIONES._) };
    if (state.efectos) tabla.manoNariz = NARIZ;
    const bloques = Object.entries(tabla);
    let r = Math.random() * bloques.reduce((x, b) => x + b[1], 0), i = 0;
    while (r > bloques[i][1] && i < bloques.length - 1) r -= bloques[i++][1];
    conducta.id = bloques[i][0];
    conducta.hasta = state.t + 1.8 + Math.random() * (2.8 - 1.4 * a);
    const lado = Math.random() < 0.5 ? -1 : 1, amp = 0.6 + 0.6 * a;
    conducta.gy = conducta.id === 'mirar' ? lado * (20 + 20 * Math.random()) * amp
      : conducta.id === 'apartar' ? lado * 38 : 0;
    conducta.gp = conducta.id === 'cabizbaja' ? 15 : conducta.id === 'mirar' ? -4 : conducta.id === 'apartar' ? -10
      : GESTOS[MANO_IDS[conducta.id]]?.baja ?? 0;
  }
  const JC = ['chest', 'neck', 'head', ...HUESOS_GESTO];
  function quitarConducta() {
    if (!conducta.base) return;
    for (const k of JC) if (person.J[k] && conducta.base[k]) person.J[k].quaternion.copy(conducta.base[k]);
    conducta.base = null;
  }
  function ponerConducta(dt) {
    if (targets._name !== 'sitting' || state.cons < 3) { conducta.yaw = conducta.pitch = conducta.mecer = conducta.mano = conducta.haciaY = conducta.haciaP = 0; return; }
    const a = state.agit, quieto = movimientoReducido(), { usted, mirada } = person;
    // Con movimiento reducido no hay gestos: mira a quien ayuda y la emoción se ve en la cara.
    if (quieto) { conducta.id = 'quieta'; conducta.gy = conducta.gp = 0; } else if (state.t > conducta.hasta) nuevaConducta(a);
    const s = 1 - Math.exp(-dt * 4), tranquila = conducta.id !== 'mirar' && conducta.id !== 'apartar' && conducta.id !== 'cabizbaja' && !(conducta.id in MANO_IDS);
    conducta.yaw += (conducta.gy - conducta.yaw) * s;
    conducta.pitch += (conducta.gp - conducta.pitch) * s;
    const total = usted ? usted.lado + conducta.yaw + conducta.haciaY : 0, voltea = usted && tranquila && (quieto || mirada.hacia === 'usted') && Math.abs(total) < HACIA.deja;
    const lleva = quieto ? 1 : 1 - Math.exp(-dt * 2.6), tope = (x) => Math.max(-HACIA.max, Math.min(HACIA.max, x));
    conducta.haciaY += ((voltea ? tope(total * HACIA.lado) : tranquila ? conducta.haciaY * 0.75 : 0) - conducta.haciaY) * lleva;
    conducta.haciaP += ((voltea ? -tope((usted.alto - conducta.pitch - conducta.haciaP) * HACIA.alto) : 0) - conducta.haciaP) * lleva;
    conducta.mecer += ((conducta.id === 'mecer' ? 1 : 0) - conducta.mecer) * s;
    const quiereMano = conducta.id in MANO_IDS;
    conducta.mano += ((quiereMano ? 1 : 0) - conducta.mano) * (1 - Math.exp(-dt * 3));
    if (quiereMano) conducta.cualMano = MANO_IDS[conducta.id];
    const negar = conducta.id === 'negar' ? (10 + 10 * a) * Math.sin(state.t * 7) : 0;
    const asentir = conducta.id === 'asentir' ? 9 * Math.max(0, Math.sin(state.t * 4.5)) : 0;
    // Al limpiarse la boca, la mano va y viene un poco.
    // Al frotarse la nariz, más rápido y más corto.
    const limpiar = conducta.cualMano === 'boca' ? 6 * Math.sin(state.t * 5) * conducta.mano
      : conducta.cualMano === 'nariz' ? 4 * Math.sin(state.t * 9) * conducta.mano : 0;
    const cual = conducta.cualMano || 'cara', M = MANO[cual], m = conducta.mano, gesto = person.ground?.sitting.ajuste.gestos?.[cual];
    const off = {
      chest: [3 * conducta.mecer * Math.sin(state.t * 2.6), 0, 0], // poco: los antebrazos están sobre las rodillas
      neck: [(conducta.pitch + conducta.haciaP) * 0.4 + asentir * 0.4, (conducta.yaw + conducta.haciaY + negar) * 0.35, 0],
      head: [(conducta.pitch + conducta.haciaP) * 0.6 + asentir * 0.6, (conducta.yaw + conducta.haciaY + negar) * 0.65, 0],
      shR: [M.shR[0] * m, limpiar, M.shR[2] * m],
      elR: [M.elR[0] * m, 0, 0],
    };
    conducta.base = {};
    for (const k of JC) {
      const j = person.J[k]; if (!j) continue;
      conducta.base[k] = j.quaternion.clone();
      if (person.glb && HUESOS_GESTO.includes(k)) {
        // La mano sale de donde esté el brazo (sobre la rodilla) y llega siempre al mismo lugar de la cara.
        if (gesto && m > 0.001) j.quaternion.slerp(gesto[k], Math.min(1, m));
      } else if (off[k]) j.quaternion.premultiply(giroExtra(person, POSES.sitting, k, off[k]));
    }
    // Al frotarse, la mano va y viene alrededor de un centímetro: el hombro gira apenas sobre la vertical.
    if (person.glb && gesto && limpiar) {
      _giro.setFromAxisAngle(ARRIBA, limpiar * 0.3 * D);
      person.J.shR.parent.getWorldQuaternion(_qa); _qb.copy(_qa).invert().multiply(_giro).multiply(_qa);
      person.J.shR.quaternion.premultiply(_qb);
    }
  }

  // Cara y mirada (cara.js). Sin responder, la cara queda floja y los ojos quietos: lo que hay que mirar entonces son los labios,
  // las pupilas y la respiración. Al despertar, la expresión sigue la emoción de la conversación y los ojos buscan a quien ayuda.
  const _hacia = new THREE.Vector3(), _ladoCara = new THREE.Vector3(), _gestoCabeza = { id: '', quiere: 0, va: 0 };
  function animarCara(dt, abiertos) {
    const p = person; if (!p.entreOjos) return;
    const despierta = state.cons === 3 && !state.arrest, quieto = movimientoReducido(), { expresion, pesos, usted } = p;
    p.viva += ((despierta ? 1 : 0) - p.viva) * (1 - Math.exp(-dt * 1.6));
    // Dónde queda la cámara para esta cabeza, en grados: a su izquierda y hacia arriba.
    p.J.head.updateWorldMatrix(true, false); p.J.head.worldToLocal(_hacia.copy(cam.position)).sub(p.entreOjos);
    const frente = _hacia.dot(p.headFwd), alto = _hacia.dot(p.headUp), lado = _hacia.dot(_ladoCara.crossVectors(p.headUp, p.headFwd));
    usted.lado = Math.atan2(lado, frente) / D; usted.alto = Math.atan2(alto, Math.hypot(lado, frente)) / D;
    let ve = null; // sin responder, o mientras se le revisan las pupilas, los ojos quedan de frente
    if (despierta && state.t >= p.pupilCheck) {
      _gestoCabeza.id = conducta.id; _gestoCabeza.quiere = conducta.gy; _gestoCabeza.va = conducta.yaw;
      ve = quieto ? p.mirada.fija(usted) : p.mirada.paso(dt, state.t, { emocion: state.emocion ?? '_', usted, gesto: _gestoCabeza });
    }
    p.uMirada.value.set((ve?.lado ?? 0) * D * p.viva, (ve?.alto ?? 0) * D * p.viva);
    if (!p.cara.length) return;
    if (despierta) pesosDe(state.emocion, state.agit, quieto ? 0 : state.t, pesos);
    const k = 1 - Math.exp(-dt * 2.4), boca = 1 - Math.min(1, (p.bocaAbierta ?? 0) / ARCADA.boca); // con la boca abierta no aprieta los labios
    for (const c of CONTROLES) expresion[c] = (expresion[c] ?? 0) + ((despierta ? pesos[c] : 0) - (expresion[c] ?? 0)) * k;
    // El párpado de arriba baja con la mirada, pero no más de lo que ya lo cierra el parpadeo.
    const baja = Math.max(0, Math.min(1, -(ve?.alto ?? 0) / 22)) * p.viva * abiertos;
    for (const c of CONTROLES) pesos[c] = expresion[c] * (c.startsWith('boca') ? boca : 1);
    pesos.miraAbajo = baja;
    moverCara(p.cara, pesos);
  }

  // ---------- Utilería ----------
  // Dispositivo de naloxona nasal con la forma del spray de 4 mg: boquilla, cuerpo blanco con dos hombros para los
  // dedos y dos patas, y el émbolo de color en el medio. Es genérico: sin marca ni logotipo. Queda con la punta de
  // la boquilla en el origen apuntando a +z, el ancho en x y el grosor en y. Devuelve el émbolo (para animarlo).
  const ROSA = '#c2185b';
  // El kit del piso va un poco más grande que en la realidad para que se distinga en la vista general; el
  // dispositivo en la mano va a tamaño real.
  const ESCALA_KIT = 1.45;
  let geoNaloxona = null;
  function cuerpoNaloxona(g) {
    const blanco = mat('#f6f6f4', 0.4), rosa = mat(ROSA, 0.45);
    if (!geoNaloxona) {
      const s = new THREE.Shape();
      s.moveTo(-0.006, -0.028);
      s.quadraticCurveTo(-0.022, -0.028, -0.022, -0.041);
      s.lineTo(-0.022, -0.062); s.quadraticCurveTo(-0.022, -0.065, -0.019, -0.065);
      s.lineTo(-0.014, -0.065); s.quadraticCurveTo(-0.011, -0.065, -0.011, -0.062);
      s.lineTo(-0.011, -0.055); s.quadraticCurveTo(-0.011, -0.05, -0.006, -0.05);
      s.lineTo(0.006, -0.05); s.quadraticCurveTo(0.011, -0.05, 0.011, -0.055);
      s.lineTo(0.011, -0.062); s.quadraticCurveTo(0.011, -0.065, 0.014, -0.065);
      s.lineTo(0.019, -0.065); s.quadraticCurveTo(0.022, -0.065, 0.022, -0.062);
      s.lineTo(0.022, -0.041); s.quadraticCurveTo(0.022, -0.028, 0.006, -0.028);
      s.closePath();
      geoNaloxona = new THREE.ExtrudeGeometry(s, { depth: 0.011, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 3, curveSegments: 10 });
      geoNaloxona.translate(0, 0, -0.0055); // centra el grosor
      geoNaloxona.rotateX(Math.PI / 2);     // la silueta queda en el plano xz y el grosor en y
    }
    mesh(geoNaloxona, blanco, g);
    mesh(new THREE.CapsuleGeometry(0.0052, 0.026, 6, 14), blanco, g, [0, 0, -0.0182], null, [Math.PI / 2, 0, 0]); // boquilla
    mesh(new THREE.BoxGeometry(0.034, 0.0156, 0.006), rosa, g, [0, 0, -0.039]);                                    // franja de la etiqueta
    const embolo = mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.026, 16), rosa, g, [0, 0, -0.062], null, [Math.PI / 2, 0, 0]);
    embolo.userData.z0 = -0.062;
    return embolo;
  }
  // Un dispositivo en su empaque individual (blíster), en el piso.
  function narcan(x, z) {
    const g = new THREE.Group(), dentro = new THREE.Group();
    dentro.position.set(0, 0.0115, 0.0375); g.add(dentro);
    cuerpoNaloxona(dentro);
    mesh(new THREE.BoxGeometry(0.066, 0.004, 0.098), mat('#dfe4ea', 0.35, { metalness: 0.45 }), g, [0, 0.002, 0]);
    const burbuja = mesh(new THREE.BoxGeometry(0.054, 0.019, 0.086), mat('#ffffff', 0.08, { transparent: true, opacity: 0.22, depthWrite: false }), g, [0, 0.0135, 0]);
    burbuja.castShadow = false;
    g.position.set(x, 0, z); g.rotation.y = 0.5; g.scale.setScalar(ESCALA_KIT);
    scene.add(g); return g;
  }
  // Caja del kit, con dos dosis. La etiqueta se dibuja en un lienzo: nombre genérico, sin marca.
  function cajaNaloxona(x, z) {
    const c = document.createElement('canvas'); c.width = 280; c.height = 360;
    const k = c.getContext('2d');
    k.fillStyle = '#fbfbf9'; k.fillRect(0, 0, 280, 360);
    k.fillStyle = ROSA; k.fillRect(236, 0, 44, 360);
    k.textAlign = 'left'; k.textBaseline = 'alphabetic';
    k.font = '700 36px Poppins, Arial, sans-serif'; k.fillText('NALOXONA', 14, 150, 214); // a 40 px la última A caía sobre la franja del mismo color
    k.fillStyle = '#17203f'; k.font = '700 26px Poppins, Arial, sans-serif'; k.fillText('SPRAY NASAL', 14, 186); k.fillText('4 mg', 14, 218);
    k.font = '600 20px Poppins, Arial, sans-serif'; k.fillText('2 dosis', 14, 300);
    k.fillStyle = ROSA; k.beginPath(); k.arc(34, 70, 20, 0, Math.PI * 2); k.fill();
    k.fillStyle = '#fbfbf9'; k.fillRect(30, 56, 8, 28); k.fillRect(20, 66, 28, 8);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const blanco = mat('#fbfbf9', 0.6), rosa = mat(ROSA, 0.6), frente = mat('#ffffff', 0.6, { map: tex });
    const caja = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.04), [rosa, blanco, blanco, blanco, frente, blanco]);
    caja.castShadow = true; caja.receiveShadow = true;
    caja.scale.setScalar(ESCALA_KIT); caja.position.set(x, 0.045 * ESCALA_KIT, z); caja.rotation.y = 0.54; // el frente mira a la vista general
    scene.add(caja); return caja;
  }
  // Teléfono: modelos/telefono.glb (blender/generar_telefono.py), un teléfono genérico sin marca. En la pantalla se
  // dibuja la llamada al 9-1-1 en altavoz con un lienzo. Mientras carga, o si no carga, queda el de cajas, con la
  // misma pantalla.
  const TELEFONO_GLB = Object.values(import.meta.glob('../modelos/telefono.glb', { query: '?url', import: 'default', eager: true }))[0];
  let pantallaTelefono = null;
  function materialPantalla() {
    if (pantallaTelefono) return pantallaTelefono;
    const W = 256, H = 548, c = document.createElement('canvas'); c.width = W; c.height = H;
    const k = c.getContext('2d');
    const dibujar = () => {
      const fondo = k.createLinearGradient(0, 0, 0, H); fondo.addColorStop(0, '#1c2854'); fondo.addColorStop(1, '#0c1128');
      k.fillStyle = fondo; k.fillRect(0, 0, W, H);
      k.textAlign = 'center'; k.textBaseline = 'alphabetic';
      // Contacto: un círculo con una persona y el número.
      k.fillStyle = '#3a4776'; k.beginPath(); k.arc(W / 2, 120, 44, 0, Math.PI * 2); k.fill();
      k.fillStyle = '#c9d3f2'; k.beginPath(); k.arc(W / 2, 106, 15, 0, Math.PI * 2); k.fill();
      k.beginPath(); k.ellipse(W / 2, 146, 26, 16, 0, Math.PI, 0); k.fill();
      k.fillStyle = '#ffffff'; k.font = '700 52px Poppins, Arial, sans-serif'; k.fillText('9-1-1', W / 2, 222);
      k.fillStyle = '#8acff3'; k.font = '500 22px Poppins, Arial, sans-serif'; k.fillText('Llamada · altavoz', W / 2, 256);
      // Botones: silencio, teclado y altavoz (encendido), y colgar en rojo.
      const boton = (x, y, encendido) => { k.fillStyle = encendido ? '#ffffff' : 'rgba(255,255,255,0.16)'; k.beginPath(); k.arc(x, y, 30, 0, Math.PI * 2); k.fill(); };
      const fila = 360, xs = [W / 2 - 78, W / 2, W / 2 + 78];
      boton(xs[0], fila, false); boton(xs[1], fila, false); boton(xs[2], fila, true);
      k.fillStyle = '#ffffff'; // micrófono
      k.fillRect(xs[0] - 6, fila - 16, 12, 20); k.fillRect(xs[0] - 1.5, fila + 6, 3, 9); k.fillRect(xs[0] - 8, fila + 14, 16, 3);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { k.beginPath(); k.arc(xs[1] - 12 + i * 12, fila - 12 + j * 12, 3.2, 0, Math.PI * 2); k.fill(); } // teclado
      k.fillStyle = '#1c2854'; // altavoz
      k.beginPath(); k.moveTo(xs[2] - 14, fila - 6); k.lineTo(xs[2] - 6, fila - 6); k.lineTo(xs[2] + 4, fila - 15); k.lineTo(xs[2] + 4, fila + 15);
      k.lineTo(xs[2] - 6, fila + 6); k.lineTo(xs[2] - 14, fila + 6); k.closePath(); k.fill();
      k.strokeStyle = '#1c2854'; k.lineWidth = 3;
      for (const r of [9, 15]) { k.beginPath(); k.arc(xs[2] + 4, fila, r, -0.7, 0.7); k.stroke(); }
      k.fillStyle = '#e0453a'; k.beginPath(); k.arc(W / 2, 462, 34, 0, Math.PI * 2); k.fill();
      k.strokeStyle = '#ffffff'; k.lineWidth = 9; k.lineCap = 'round';
      k.beginPath(); k.moveTo(W / 2 - 16, 466); k.quadraticCurveTo(W / 2, 452, W / 2 + 16, 466); k.stroke();
    };
    dibujar();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    tex.flipY = false; // la UV del GLB (glTF) tiene v = 0 arriba, como el lienzo
    // El lienzo no espera por la letra: se dibuja otra vez cuando llega Poppins. Si no llega, queda Arial.
    Promise.all(['700 52px Poppins', '500 22px Poppins'].map((l) => document.fonts.load(l))).then(() => { dibujar(); tex.needsUpdate = true; }, () => {});
    pantallaTelefono = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.12, metalness: 0, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.05, name: 'Pantalla' });
    return pantallaTelefono;
  }
  const prepararTelefono = (model) => {
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (o.material?.name === 'Pantalla') { o.material = materialPantalla(); o.castShadow = false; }
    });
    return model;
  };
  function phone([x, z] = TELEFONO_LUGAR) {
    const g = new THREE.Group(), simple = new THREE.Group();
    g.add(simple);
    mesh(new THREE.BoxGeometry(0.075, 0.01, 0.15), mat('#15171c', 0.4), simple, [0, 0.005, 0]);
    const plano = new THREE.PlaneGeometry(0.066, 0.135); plano.rotateX(-Math.PI / 2);
    // La UV del plano tiene v = 1 arriba; se invierte para usar el mismo lienzo que el GLB.
    const uv = plano.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    mesh(plano, materialPantalla(), simple, [0, 0.0102, 0]);
    if (TELEFONO_GLB) {
      const sceneNow = scene;
      const poner = (m) => { if (scene !== sceneNow) return; g.add(m.clone()); simple.visible = false; compilarDespues(); };
      if (listos[TELEFONO_GLB]) poner(listos[TELEFONO_GLB]);
      else cargar(TELEFONO_GLB, prepararTelefono).then(poner, (e) => console.warn('No se pudo cargar el teléfono.', e));
    }
    g.position.set(x, 0, z); g.rotation.y = -0.4; g.visible = false;
    scene.add(g); return g;
  }
  // Del lado de la cámara, a la altura del codo. Más cerca de la cabeza, en la posición de rescate la mano de la persona le
  // quedaba encima en la vista general y parecía que lo agarraba. Un caso puede pedir otro lugar (SET[id].telefono) si un
  // mueble lo tapa.
  const TELEFONO_LUGAR = [0.76, -0.42];
  // Kit de naloxona (dos dispositivos en su empaque y la caja). Ya no se ve en el piso: el equipo de prevención pidió
  // quitarlo de la escena (diciembre de 2026). Solo lo usa la película (utileria).
  const KIT_LUGAR = [0.44, -0.27];
  function kit([x, z] = KIT_LUGAR) {
    const k = { n1: narcan(x, z), n2: narcan(x + 0.08, z + 0.13), caja: cajaNaloxona(x + 0.21, z - 0.01) };
    apoyarEnPiso(k.n1, 0.048, 0.071); apoyarEnPiso(k.n2, 0.048, 0.071); apoyarEnPiso(k.caja, 0.051, 0.029);
    for (const o of Object.values(k)) o.removeFromParent();
    return k;
  }
  // Utilería del piso (teléfono): se apoya sobre lo más alto bajo su huella (la alfombra, si la hay), no a la
  // altura del piso. Antes, en la sala, el borde de la alfombra (1.2 cm) atravesaba el teléfono y tapaba el kit.
  // ancho y largo son la mitad de la huella en metros; se guardan para volver a apoyarla al cambiar el escenario.
  function apoyarEnPiso(o, ancho, largo) {
    if (!o) return;
    o.userData.y0 ??= o.position.y;
    if (ancho) o.userData.huella = [ancho, largo];
    const [a, l] = o.userData.huella || [0, 0], c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y);
    let y = 0;
    for (const [u, v] of [[0, 0], [-a, -l], [a, -l], [-a, l], [a, l]]) {
      y = Math.max(y, alturaApoyo(o.position.x + u * c + v * s, o.position.z - u * s + v * c));
    }
    o.position.y = o.userData.y0 + y;
  }

  // ---------- Naloxona a la vista ----------
  // Dispositivo de spray nasal en la mano enguantada del rescatista. La boquilla apunta a +z para poder usar
  // lookAt hacia la nariz.
  // La mano es modelos/mano_naloxona.glb (blender/generar_mano.py): una mano real con guante, posada en el agarre
  // del protocolo, en el mismo sistema que el dispositivo y con el antebrazo hacia +y. Mientras carga, o si no
  // carga, se usa una mano simple hecha con cápsulas (el antebrazo hacia -y).
  const MANO_GLB = Object.values(import.meta.glob('../modelos/mano_naloxona.glb', { query: '?url', import: 'default', eager: true }))[0];
  // Manos de la RCP (rescuerHands), del mismo modo.
  const MANOS_RCP_GLB = Object.values(import.meta.glob('../modelos/mano_rcp.glb', { query: '?url', import: 'default', eager: true }))[0];
  // Las mangas terminan a media altura del antebrazo: se desvanecen hacia el codo para que no se vea el corte. codo: hacia
  // dónde queda en cada modelo.
  const prepararMano = (codo) => (model) => {
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false;
      const metros = o.isSkinnedMesh ? metrosPorUnidad(o) : o.matrixWorld.getMaxScaleOnAxis();
      if (CALIDAD.malla) { if (o.material.name === 'Guante') redondear(o, 0.0012 / metros, 0.055 / metros); suavizarMalla(o); }
      if (o.material.name === 'Manga') { o.material.color.multiplyScalar(0.62); if (CALIDAD.detalle) detalleFino(o.material, 'manga', metros, codo); model.userData.rango = desvanecer(o, aLoLargo(o.geometry, codo)); }
      else if (o.material.name === 'Guante') {
        o.material.color.multiplyScalar(0.55); o.material.roughness = 0.46;
        if (CALIDAD.detalle) detalleFino(o.material, 'guante', metros);
      }
    });
    return model;
  };
  const prepararNalox = prepararMano(new THREE.Vector3(0, 0.63, -0.78)), prepararRCP = prepararMano(new THREE.Vector3(0, 0, 1));
  function dispositivoEnMano() {
    const raiz = new THREE.Group(), g = new THREE.Group();
    raiz.add(g);
    const guante = mat('#6fb4de', 0.55);
    raiz.userData.embolo = cuerpoNaloxona(raiz);
    raiz.userData.simple = g;
    if (MANO_GLB) {
      const sceneNow = scene;
      cargar(MANO_GLB, prepararNalox).then((m) => {
        if (scene !== sceneNow) return;
        const mano = m.clone(); raiz.add(mano); g.visible = false;
        raiz.userData.pulgar = []; mano.traverse((o) => { if (o.morphTargetInfluences) raiz.userData.pulgar.push(o); });
        raiz.userData.real = true; compilarDespues();
      }, (e) => console.warn('No se pudo cargar la mano; se usa la mano simple.', e));
    }
    // Mano simple: pulgar en el émbolo, índice y dedo del corazón a cada lado de la boquilla (protocolo DSPR, paso 5).
    const sph = new THREE.SphereGeometry(1, 20, 14);
    const dedo = (largo, r, pos, rot) => mesh(new THREE.CapsuleGeometry(r, largo, 6, 12), guante, g, pos, null, rot);
    dedo(0.036, 0.0075, [0.016, -0.012, -0.022], [0.25, 0, 0.1]);    // índice, sobre un hombro del cuerpo
    dedo(0.036, 0.0075, [-0.016, -0.012, -0.022], [0.25, 0, -0.1]);  // dedo del corazón, sobre el otro
    dedo(0.03, 0.0085, [0.003, -0.012, -0.086], [-0.5, 0, 0.15]);    // pulgar, debajo del émbolo
    dedo(0.03, 0.0075, [0.012, -0.044, -0.04], [0, 0, Math.PI / 2]); // anular y meñique recogidos
    dedo(0.026, 0.007, [0.012, -0.054, -0.054], [0, 0, Math.PI / 2]);
    mesh(sph, guante, g, [0, -0.045, -0.068], [0.03, 0.02, 0.04]);   // palma
    dedo(0.09, 0.021, [0, -0.084, -0.126], [0.95, 0, 0]);            // muñeca y antebrazo
    raiz.visible = false;
    scene.add(raiz); return raiz;
  }
  // Punto de una fosa nasal en el mundo (lado: -1 derecha de la persona, 1 izquierda) y hacia dónde mira la cara.
  function nariz(lado) {
    const hq = new THREE.Quaternion(); person.J.head.getWorldQuaternion(hq);
    const fwd = (person.headFwd || new THREE.Vector3(0, 0, 1)).clone().applyQuaternion(hq);
    const up = (person.headUp || new THREE.Vector3(0, 1, 0)).clone().applyQuaternion(hq);
    const lat = new THREE.Vector3().crossVectors(up, fwd);
    const fosa = person.fosas?.[lado];
    const p = fosa ? person.J.head.localToWorld(fosa.clone()) : headWorld().addScaledVector(up, person.faceUp - 0.022).addScaledVector(fwd, 0.1).addScaledVector(lat, 0.012 * lado);
    return { p, fwd, up, lat };
  }
  // Cómo llega la mano a cada fosa (1 izquierda de la persona, -1 derecha), en grados desde el frente de la cara: `al`,
  // hacia la barbilla; `be`, hacia la izquierda de la persona; `ph`, giro alrededor de la boquilla. Se buscaron con
  // números en las siete caras: la boquilla entra 7 mm por la fosa sin cortar la punta de la nariz ni el labio, y los
  // dedos llegan a rozar la nariz sin atravesar la piel. Antes entraban hasta 5 mm.
  // De lado (posición de rescate) solo se llega bien a la fosa de arriba, la derecha.
  // `ve`: desde dónde mira la cámara, en ejes de la cara (izquierda de la persona, arriba, frente), para que ni la mano ni
  // el dispositivo tapen la boquilla.
  const AGARRE = {
    arriba: { [1]: { al: 26, be: 30, ph: 26, ve: [1, -0.4, 0.05] }, [-1]: { al: 31, be: -24, ph: 126, ve: [0.75, -0.33, 0.54] } },
    lado: { [-1]: { al: 22, be: -60, ph: 80, ve: [-0.5, -0.8, 0.2] } },
  };
  const ENTRA = { fondo: 0.007, fuera: 0.002, frente: 0.001 }; // m: cuánto entra la punta y ajuste del centro de la fosa
  // "Le das la naloxona": la mano lleva el dispositivo a una fosa nasal y presiona el émbolo. La primera dosis va en la
  // fosa que queda del lado de la cámara y la segunda en la otra. Dura unos 4.5 s (la cámara tarda cerca de 1 s en
  // llegar a la cara); con movimiento reducido no se llama.
  // fijo (0 a 1) deja la animación quieta en ese punto, para capturas y pruebas.
  function darNaloxona(fijo) {
    if (!ready || !person) return;
    // Si la persona todavía está cambiando de posición, la mano espera: iría a donde estaba la nariz. También espera a que se
    // retiren las que estaban ayudando.
    if (cambio || tareas.length) { naloxEspera = { fijo }; return; }
    naloxEspera = null;
    // Fosa nasal según las dosis que entraron (dosisAplicadas): una dosis perdida en el aire no se anima ni cuenta.
    const deLado = targets._name === 'side', lado = deLado || (state.dosisAplicadas ?? state.dosesUsed) >= 2 ? -1 : 1;
    nalox = { t0: state.t, dur: 4.5, lado, agarre: AGARRE[deLado ? 'lado' : 'arriba'][lado], fijo };
    prestar('dosis'); // si acaba de vomitar y la cámara sigue junto a la boca, pasa a la mano
    // Cámara de cerca y de perfil, mirando la nariz. La vista 'face' no sirve aquí: en la posición de rescate la mano de la
    // persona queda entre la cámara y la cara.
    const n = nariz(nalox.lado), [vx, vy, vz] = nalox.agarre.ve;
    const d = n.lat.clone().multiplyScalar(vx).addScaledVector(n.up, vy).addScaledVector(n.fwd, vz).normalize();
    const pos = n.p.clone().addScaledVector(d, deLado ? 0.55 : 0.5);
    if (pos.y < 0.15) pos.y = 0.15;
    camGoal = { pos, target: n.p.clone() };
  }
  function terminarNaloxona() {
    nalox = null; props.mano.visible = false;
    if (devolver('dosis') && state.anim === 'cpr' && !cambio) mirarAyuda('rcp'); // la dosis se dio durante las compresiones, que siguen
  }
  function animarNaloxona() {
    const m = props.mano, u = nalox.fijo ?? (state.t - nalox.t0) / nalox.dur;
    if (u >= 1) { terminarNaloxona(); return; }
    const n = nariz(nalox.lado), { al, be, ph } = nalox.agarre, G = Math.PI / 180;
    // dir: de la fosa hacia la mano. fuera: hacia dónde queda el antebrazo antes del giro `ph`.
    const dir = n.lat.clone().multiplyScalar(Math.sin(be * G)).addScaledVector(n.up, -Math.sin(al * G) * Math.cos(be * G)).addScaledVector(n.fwd, Math.cos(al * G) * Math.cos(be * G));
    const fuera = n.fwd.clone().addScaledVector(dir, -n.fwd.dot(dir)).normalize().applyAxisAngle(dir, ph * G);
    m.up.copy(fuera).multiplyScalar(m.userData.real ? 1 : -1); // en la mano real el antebrazo va hacia +y; en la simple, hacia -y
    // 0.2-0.5 llega a la nariz · 0.55-0.6 presiona el émbolo · se queda hasta 0.88 · se retira.
    const a = Math.max(0, Math.min(1, (u - 0.2) / 0.3)), suave = a * a * (3 - 2 * a);
    const sale = u > 0.88 ? (u - 0.88) / 0.12 : 0;
    m.position.copy(n.p).addScaledVector(n.lat, ENTRA.fuera * nalox.lado).addScaledVector(n.fwd, ENTRA.frente).addScaledVector(dir, 0.22 * (1 - suave) - ENTRA.fondo + 0.12 * sale);
    m.lookAt(_a.copy(m.position).sub(dir));
    m.visible = true;
    const presion = Math.max(0, Math.min(1, (u - 0.55) / 0.05));
    m.userData.embolo.position.z = m.userData.embolo.userData.z0 + 0.008 * presion;
    for (const o of m.userData.pulgar || []) o.morphTargetInfluences[0] = presion; // el pulgar baja con el émbolo
  }

  // ---------- Manos de quien ayuda ----------
  // Las que toman el pulso, abren las vías aéreas, dan las respiraciones de rescate (con la mascarilla de mascarilla.js) y ponen
  // a la persona de lado (manos.js). Cada una tiene su tarea, en segundos desde que empieza la acción: cuándo llega, qué toca,
  // dónde queda el codo y cuándo se va. El cuerpo espera a que lleguen (`espera`) y después se mueve como siempre. Si el archivo
  // no carga, si todavía no se ha medido a la persona o con movimiento reducido, todo sigue igual, sin manos. Nunca coinciden con
  // la mano de la naloxona ni con las de la RCP.
  const MANO_AYUDA_GLB = Object.values(import.meta.glob('../modelos/mano_ayuda.glb', { query: '?url', import: 'default', eager: true }))[0];
  const prepararAyuda = prepararMano(new THREE.Vector3(0, -1, 0));
  const AYUDA = {
    // Boca arriba, la carótida de este lado; de lado, la que queda arriba.
    pulso: { espera: 0, manos: [{ mano: 'izq', que: 'pulso', llega: [0.3, 1.2], sale: 7.5, codo: [0.8, 0.45, -0.55], codoLado: [0.9, 0.6, -0.15] }] },
    // La mano de la frente empieza a inclinar la cabeza. Bajo la barbilla los dedos solo caben cuando ya se separó del pecho.
    via: { espera: 0.75, manos: [
      { mano: 'der', que: 'frente', llega: [0.1, 0.85], sale: 3.9, codo: [0.62, 0.3, -1.05] },
      { mano: 'izq', que: 'barbilla', llega: [1, 2.15], sale: 3.9, codo: [0.66, 0.5, -0.12] }] },
    // La izquierda hala la rodilla de allá. La derecha llega al hombro cuando el brazo de la persona ya cruzó.
    lado: { espera: 0.6, manos: [
      { mano: 'izq', que: 'rodilla', llega: [0, 0.7], sale: 2.65, codo: [0.75, 0.65, -0.05] },
      { mano: 'der', que: 'hombro', llega: [1.2, 1.95], sale: 3.5, codo: [0.7, 1.05, -0.85] }] },
    // La derecha trae la mascarilla y la izquierda la cierra por debajo y sube la barbilla. La primera respiración empieza cuando
    // ya está puesta. Se quedan mientras dura la acción.
    aire: { espera: 1.5, manos: [
      { mano: 'der', que: 'mascara', llega: [0.05, 1.1], sale: Infinity, codo: [0.62, 0.3, -1.05] },
      { mano: 'izq', que: 'menton', llega: [0.45, 1.45], sale: Infinity, codo: [0.72, 0.45, -0.5] }] },
  };
  const RETIRAR = 0.45; // segundos que tarda en irse una mano
  // `?manos=1.4` en la dirección deja la acción quieta en ese segundo (capturas y talleres), como `?arcada=`.
  const MANOS_FIJAS = (() => { try { const v = new URLSearchParams(location.search).get('manos'); return v === null ? null : Number(v); } catch { return null; } })();
  let manos = null, manosHechas = null; // { der, izq, mascarilla }; se hacen una vez y pasan de un caso al otro
  let contactos = null, midiendo = null; // dónde tocan a esta persona (medirContactos) y la medida en curso
  const contactosPorModelo = new WeakMap(), tareas = [];
  let ayudaDesde = 0; // cuándo empezó la última acción
  let aireDesde = null; // cuándo empieza la primera respiración de rescate, con la mascarilla puesta (null: sin manos)
  const ahora = () => (MANOS_FIJAS === null || !tareas.length ? state.t : Math.min(state.t, ayudaDesde + MANOS_FIJAS));
  function ponerManos() {
    manos = null; tareas.length = 0; aireDesde = null;
    if (!MANO_AYUDA_GLB) return;
    const sceneNow = scene;
    cargar(MANO_AYUDA_GLB, prepararAyuda).then((m) => {
      if (scene !== sceneNow) return;
      if (!manosHechas) {
        manosHechas = { der: crearMano(m, 1), izq: crearMano(m, -1), mascarilla: crearMascarilla() };
        m.userData.rango.set(0.74, 1); // las mangas se desvanecen de 22 a 29 cm sobre la muñeca: más cortas, de lejos se veían guantes sueltos
        for (const x of [manosHechas.der, manosHechas.izq]) for (const o of x.mallas) o.customDepthMaterial = profundidadPersona(o, o.material);
      }
      manos = manosHechas; for (const x of [manos.der, manos.izq]) scene.add(x.ver(0).raiz);
      manos.mascarilla.ver(0); scene.add(manos.mascarilla.raiz);
      compilarDespues();
    }, (e) => console.warn('No se pudieron cargar las manos de quien ayuda; el caso sigue sin ellas.', e));
  }
  // Deja a la persona en una posición, o en un momento del giro de lado (0 a 1), para medir dónde la tocan las manos. 'aire': con
  // las vías aéreas abiertas y el pecho lleno, que al subir se acerca a la mano de la barbilla. En el mismo cuadro, moverCuerpo()
  // la devuelve a la suya.
  function posarPara(x) {
    const antes = targets, a = (n) => { targets = poseTargets(n); targets._name = n; };
    a(x === 'aire' ? 'open' : typeof x === 'string' ? x : 'supine'); applyPoseInstant();
    if (typeof x === 'number') { a('side'); empezarCambio('supine'); cambio.t0 = state.t - Math.min(x, 0.9999) * cambio.dur; moverCuerpo(); cambio = null; }
    targets = antes; inflar(person, x === 'aire' ? AIRE : 0, ABDOMEN_RESCATE);
    person.root.updateMatrixWorld(true); person.root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.update(); });
  }
  // Se mide una vez por modelo, por partes, mientras "Preparando la escena…" tapa el lienzo y los shaders se compilan en otros hilos.
  const porMedir = () => Boolean(manos && person?.glb && !contactos);
  function medirManos() {
    const listo = (c) => { contactos = c; if (c.mascarilla) manos.mascarilla.poner(c.mascarilla); };
    if (contactosPorModelo.has(person.modelo)) { listo(contactosPorModelo.get(person.modelo)); return; }
    if (cambio) return;
    midiendo ??= medirContactos(person, manos, posarPara);
    let r;
    try { const t = performance.now(); do r = midiendo.next(); while (!r.done && performance.now() - t < 12); }
    catch (e) { console.warn('No se pudo medir dónde van las manos de quien ayuda; el caso sigue sin ellas.', e); r = { done: true, value: {} }; }
    if (r.done) { contactosPorModelo.set(person.modelo, r.value); listo(r.value); midiendo = null; }
  }
  // Cuánto ha llegado una mano: 0, lejos y sin verse; 1, en su lugar.
  const llegada = (x, t = ahora()) => Math.min((t - x.llega[0]) / (x.llega[1] - x.llega[0]), 1 - (t - x.sale) / RETIRAR, 1);
  // Las manos se retiran (todas, o las de una acción), desde donde estén: ya, o en el momento t.
  function soltarManos(tipo, t = ahora()) {
    for (const x of tareas) if (!tipo || x.tipo === tipo) x.sale = Math.min(x.sale, t - (1 - Math.max(0, llegada(x, t))) * RETIRAR);
  }
  // Empieza una acción. Devuelve cuántos segundos espera el cuerpo antes de moverse.
  function pedirAyuda(tipo, cuando = state.t) {
    soltarManos(null, cuando);
    if (!contactos?.frente || movimientoReducido()) return 0;
    const { espera, manos: cuales } = AYUDA[tipo];
    // Si una mano todavía se está retirando, empieza cuando quede libre.
    let t0 = cuando;
    for (const x of cuales) for (const y of tareas) if (y.M === manos[x.mano]) t0 = Math.max(t0, y.sale + RETIRAR - x.llega[0]);
    for (const x of cuales) {
      const c = contactos[x.que];
      tareas.push({ tipo, M: manos[x.mano], c: x.que === 'pulso' ? c[targets._name] : c, codo: new THREE.Vector3(...(x.codoLado && targets._name === 'side' ? x.codoLado : x.codo)), llega: x.llega.map((s) => t0 + s), sale: t0 + x.sale });
    }
    ayudaDesde = t0;
    return t0 - state.t + espera;
  }
  function animarManos() {
    if (!tareas.length) { if (!naloxEspera && state.anim !== 'cpr') devolver('ayuda'); return; } // ya se fueron
    const t = ahora(), u = cambio ? (t - cambio.t0) / cambio.dur : 1;
    for (let i = tareas.length - 1; i >= 0; i--) {
      const x = tareas[i], s = llegada(x, t);
      const v = Math.max(0, Math.min(1, s / 0.2)), trae = x.c === contactos.mascara;
      if (s > 0) colocar(x.M, Array.isArray(x.c) ? enMomento(x.c, u) : x.c, person.J, s, x.codo).ver(v);
      else if (t > x.llega[0]) { x.M.ver(0); tareas.splice(i, 1); }
      if (trae) manos.mascarilla.con(x.M.raiz, contactos.mascarilla.enMano).ver(v); // va en la mano que la trae y se la lleva
    }
  }
  // Mientras se ven las manos la cámara se acerca, y al irse ellas vuelve a donde estaba. tipo: 'via', 'lado', 'aire' o 'rcp' (camara.js).
  // El giro y las compresiones se entienden de lejos: si quien usa el simulador movió la cámara, se ven desde donde la dejó.
  function mirarAyuda(tipo) {
    const lejos = tipo === 'lado' || tipo === 'rcp';
    if (lejos && turnos.vista === 'wide' && turnos.movida) return;
    prestar('ayuda'); irA(...(lejos ? enMetros(vistaFija(tipo, casoActual)) : desdeCabeza(DESDE_LA_CABEZA[tipo])));
  }
  // Respiraciones de rescate: si la cabeza todavía se está inclinando, la mascarilla llega al terminar.
  function darAire() {
    const espera = pedirAyuda('aire', cambio ? cambio.t0 + cambio.dur : state.t);
    aireDesde = espera ? state.t + espera : null;
    if (espera) mirarAyuda('aire');
  }
  // Verificar el pulso: la mano llega al cuello. La cámara, que va a la cara, se corre hacia el cuello para que se vean también
  // los dedos. De lado además sube: a ras del piso la mano los tapaba.
  function tomarPulso() {
    if (!ready || !person || !targets) return;
    pedirAyuda('pulso', cambio ? cambio.t0 + cambio.dur : state.t);
    if (turnos.vista !== 'face' || turnos.movida || cambio || !contactos?.pulso) return;
    const { pos, target } = camaraDeCara(), c = contactos.pulso[targets._name], va = person.J[c.hueso].localToWorld(c.t.clone()).sub(target).multiplyScalar(0.45);
    if (targets._name === 'side') pos.y += 0.24;
    irA(pos.add(va), target.add(va));
  }

  function init(container, id) {
    if (!R) {
      R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, CALIDAD.pixeles));
      R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
      R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = ponerRevelado(THREE); ponerSol();
      // El posproceso dibuja en texturas de 16 bits. Donde la tarjeta gráfica no las admite, la escena va directo a la pantalla.
      const dieciseis = R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float');
      if (CALIDAD.posproceso && dieciseis) post = crearPosproceso(R, { muestras: Math.min(CALIDAD.muestras, R.capabilities.maxSamples) });
      cam = new THREE.PerspectiveCamera(36, 16 / 10, 0.05, 30);
      // Los controles mueven `libre`; `cam`, la que dibuja, la sigue sin salirse del cuarto (seguirCamara). Si los
      // controles movieran cam, cada choque con una pared le acortaría la distancia para siempre.
      libre = cam.clone();
      controls = new OrbitControls(libre, R.domElement);
      controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.3; controls.maxDistance = 3.6;
      controls.maxPolarAngle = 1.48; controls.enablePan = false;
      escucharArrastre(R.domElement);
      // En el teléfono, deslizar hacia arriba o abajo sobre la escena mueve la página y hacia los lados gira la
      // cámara; con dos dedos se acerca y se inclina. Antes la escena atrapaba el dedo y la página no bajaba.
      R.domElement.style.touchAction = 'pan-y';
      controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      clock = new THREE.Timer(); clock.connect(document);
      // Luces: se crean una vez y pasan de una escena a la siguiente (add las quita de la anterior). Si cada caso
      // creara las suyas, cada luz principal traería su propio mapa de sombras de 2048 px (unos 32 MB en la GPU) y
      // los de los casos anteriores no se liberarían nunca.
      luces = crearLuces(CALIDAD);
      sinNitidez.splice(0).forEach(nitida);
      contacto = crearSombraContacto(R, { lado: CALIDAD.contacto });
    }
    // El lienzo se muda si el contenedor cambió (el simulador por pasos lo crea de nuevo en cada partida).
    if (contenedor !== container) {
      container.prepend(R.domElement);
      if (observador) observador.disconnect();
      observador = new ResizeObserver(() => resize(container));
      observador.observe(container);
      contenedor = container;
    }
    R.setAnimationLoop(loop); // vuelve a dibujar (pausar() lo detiene al salir del caso)
    nalox = null; naloxEspera = null; arcada = null; brazos = 0; seVe = null; siguientes = [];
    scene = new THREE.Scene(); contactos = midiendo = null;
    const E = ESCENARIOS[id];
    R.toneMappingExposure = iluminar(luces, id).exposicion; // luz del caso (iluminacion.js)
    scene.add(luces.hemi, luces.key, luces.fill, luces.rim);
    vigia.reiniciar();
    scene.background = new THREE.Color(E.bg);
    casoActual = id;
    setGroup = null; ponerEscenario(id);
    props.phone = phone(SET[id].telefono);
    apoyarEnPiso(props.phone, 0.037, 0.076);
    props.mano = dispositivoEnMano(); ponerManos();
    props.vomit = vomitPuddle(); scene.add(props.vomit);
    props.shadow = contactShadow(); scene.add(props.shadow);
    state.pose = 'supine';
    person = null; targets = null;
    const url = elegida && elegida.caseId === id ? elegida.url : elegir(id);
    elegida = null; // la próxima corrida escoge otra variante
    const sceneNow = scene;
    // Si el personaje ya se precargó (prepare), entra de una vez. Si no, el maniquí ocupa su lugar mientras carga
    // (la interfaz lo tapa con "Preparando la escena…") y se queda solo si el GLB no carga.
    const yaListo = (!CARA_GLB || listos[CARA_GLB]) && listos[url];
    const opciones = { reloj: Boolean(SET[id].reloj), ulceras: Boolean(SET[id].ulceras), mayor: SET[id].persona === 'v' };
    const ponerGLB = (m) => { setPerson(buildPersonGLB(m, opciones)); ponerReloj(person); ponerSaliva(person); };
    if (yaListo) ponerGLB(yaListo); else setPerson(buildPerson(SET[id]));
    const persona = yaListo ? Promise.resolve() : cargarPersona(url).then((m) => { if (scene === sceneNow) ponerGLB(m); });
    persona.catch((e) => console.warn('No se pudo cargar el personaje GLB; se usa el maniquí.', e));
    turnos.reiniciar(); setView('wide', true);
    resize(container);
    ready = true;
    // Se cumple cuando el personaje y el escenario horneado están en la escena ('glb'), o cuando alguno no cargó y
    // queda el respaldo ('respaldo'). ponerEscenario ya se suscribió antes a la carga del escenario, así que al
    // cumplirse esta promesa el escenario horneado ya reemplazó al procedural.
    const urlEscena = escenaURL(id);
    const escenario = urlEscena ? cargar(urlEscena, prepararEscenario) : Promise.resolve();
    // Antes de cumplirse, espera a que los shaders de lo que se puso estén compilados (ver compilando()).
    return Promise.allSettled([persona, escenario])
      .then((r) => compilado().then(() => (r.every((x) => x.status === 'fulfilled') ? 'glb' : 'respaldo')));
  }

  function applyPoseInstant(p = person, T = targets) {
    for (const k of Object.keys(T)) if (p.J[k]) p.J[k].quaternion.copy(T[k]);
    p.root.quaternion.copy(T._rootQ); p.root.position.copy(T._rootP); pesarPelo(p);
  }
  // De lado, el pelo largo cae detrás de la espalda a medida que el cuerpo gira (pelo.js).
  function pesarPelo(p) { for (const o of p.pelos ?? []) o.morphTargetInfluences[o.geometry.userData.cae] = pesoDelPelo(p.root.quaternion); }
  function resize(container) {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    R.setSize(w, h, false); cam.aspect = w / h;
    // En un cuadro más angosto que el de siempre (pantalla completa en un teléfono) se abre el lente, para que la
    // persona siga entera a lo ancho.
    cam.fov = cam.aspect >= ASPECTO ? FOV : Math.min(75, 2 * Math.atan(Math.tan(FOV * D / 2) * ASPECTO / cam.aspect) / D);
    cam.updateProjectionMatrix();
  }

  // ---------- Cámara dentro del cuarto ----------
  // Los cuartos tienen pared al fondo y a la izquierda (blender/generar_escenarios.py: x = -1.45, z = -1.75); los otros
  // dos lados están abiertos y el piso llega a x = 3.4, z = 3.2. Girando se atravesaba la pared y se veía negro.
  const FOV = 36, ASPECTO = 16 / 11;
  const CUARTO = { x: [-1.32, 3.2], y: [0.1, 2.5], z: [-1.62, 3.0] };
  // Muebles grandes que taparían a la persona, como cajas [x0, x1, alto, z0, z1] en metros. Medidas de generar_escenarios.py.
  const MUEBLES = {
    fentanilo: [[-1.45, -0.68, 0.6, -1.75, -0.12], [-0.32, 0.42, 1.05, -1.75, -1.27], [0.7, 1.2, 0.85, -1.75, -1.0]],
    pastillas: [[-1.18, 0.98, 0.85, -1.75, -0.98], [-1.42, -0.95, 1.65, -1.1, -0.6], [0.48, 1.42, 0.55, -0.47, 0.07], [1.14, 1.46, 0.9, -1.1, -0.8], [1.65, 2.65, 1.0, -1.6, -0.65]],
    xilazina: [[0.42, 1.94, 1.05, -1.75, -0.84], [-1.4, -0.82, 0.7, -1.62, -1.08], [-0.45, 0.11, 0.65, -1.74, -1.17], [2.15, 2.75, 0.9, -1.7, -1.1]],
    tardio: [[-1.45, -0.28, 0.75, -1.75, 0.24], [-0.18, 0.28, 0.95, -1.75, -1.28], [0.82, 1.88, 1.15, -1.75, -1.24], [-1.45, -0.9, 1.75, 0.2, 1.5]],
  };
  const _dir = new THREE.Vector3(), _rayo = new THREE.Vector3(), _vista = new THREE.Spherical();
  // Hasta dónde (m) se puede alejar la cámara de t en la dirección d sin salir del cuarto ni meterse en un mueble.
  function despejado(t, d, largo, soloMuebles = false) {
    let k = largo;
    if (!soloMuebles) for (const e of ['x', 'y', 'z']) {
      const [min, max] = CUARTO[e];
      if (d[e] < 0 && t[e] > min) k = Math.min(k, (min - t[e]) / d[e]);
      else if (d[e] > 0 && t[e] < max) k = Math.min(k, (max - t[e]) / d[e]);
    }
    for (const [x0, x1, alto, z0, z1] of MUEBLES[casoActual] ?? []) {
      let entra = 0, sale = k;
      for (const [o, v, min, max] of [[t.x, d.x, x0, x1], [t.y, d.y, -1, alto], [t.z, d.z, z0, z1]]) {
        const p = (min - o) / (v || 1e-9), q = (max - o) / (v || 1e-9);
        entra = Math.max(entra, Math.min(p, q)); sale = Math.min(sale, Math.max(p, q));
      }
      if (entra > 0 && entra < sale) k = entra; // entra = 0: la persona está dentro de la caja, no la tapa
    }
    return k;
  }
  // Copia la cámara libre. Si hay una pared o un mueble en medio, sube por encima (hasta casi vertical) y, si ni así
  // cabe, se acerca. El cambio es gradual; con movimiento reducido o en un corte de cámara (dt nulo), de una vez.
  // Un mueble tampoco debe tapar la cabeza cuando la cámara mira el cuerpo completo.
  const _cab = new THREE.Vector3();
  function cabezaTapada(t, d, k) {
    person.J.head.getWorldPosition(_cab);
    _rayo.copy(t).addScaledVector(d, k).sub(_cab);
    const l = _rayo.length();
    return despejado(_cab, _rayo.divideScalar(l), l, true) < l - 0.01;
  }
  const PASO = 2 * D, TOPE = 10 * D;
  let casoActual = null, subida = 0, largo = 0;
  function seguirCamara(dt) {
    const t = controls.target;
    _vista.setFromVector3(_dir.copy(libre.position).sub(t));
    const { radius: quiere, phi } = _vista;
    let mejor = -1, largoMejor = quiere, phiMejor = phi;
    for (let f = phi; ; f = Math.max(TOPE, f - PASO)) {
      const k = despejado(t, _dir.setFromSphericalCoords(1, f, _vista.theta), quiere);
      const tapa = quiere > 1.2 && person && cabezaTapada(t, _dir, k);
      const nota = tapa ? k * 0.5 : k;
      if (nota > mejor + 0.02) { mejor = nota; largoMejor = k; phiMejor = f; }
      if ((k >= quiere - 1e-6 && !tapa) || f <= TOPE) break;
    }
    const a = dt == null || movimientoReducido() ? 1 : 1 - Math.exp(-dt * 8);
    subida += (phi - phiMejor - subida) * a;
    largo += (largoMejor / quiere - largo) * a; // como fracción, para no frenar el acercamiento de la persona
    cam.position.setFromSphericalCoords(quiere * largo, Math.max(TOPE / 2, phi - subida), _vista.theta).add(t);
    cam.lookAt(t);
    cam.updateMatrixWorld();
  }
  // Botones de la interfaz: girar (grados) y acercar (factor de distancia), para quien no puede arrastrar ni usar la
  // rueda (teclado, WCAG 2.5.7).
  const _esf = new THREE.Spherical();
  function moverCamara({ girar = 0, acercar = 1 }) {
    if (!ready) return;
    turnos.mover();
    const target = (camGoal?.target ?? controls.target).clone();
    _esf.setFromVector3((camGoal?.pos ?? libre.position).clone().sub(target));
    _esf.theta += girar * D;
    _esf.radius = Math.max(controls.minDistance, Math.min(controls.maxDistance, _esf.radius * acercar));
    irA(new THREE.Vector3().setFromSpherical(_esf).add(target), target, undefined, controls.minDistance);
  }
  const OJO_CERCA = 0.2; // metros de la cámara al ojo al revisar las pupilas
  // Al revisar las pupilas, o los labios y las uñas, la cámara pasa de una cosa a otra y termina en la cara: lo que falta por ver, cada
  // cosa a su hora ({ t, va }). Se corta si la persona la mueve o si pasa a otra cosa.
  let siguientes = [];
  function seguirMirando() {
    if (!siguientes.length) return;
    if (turnos.vista !== 'face' || turnos.movida) { siguientes = []; return; }
    const [x, ...resto] = siguientes;
    if (state.t >= x.t) { x.va(); siguientes = resto; }
  }
  // cerca: hasta dónde deja acercarse (OrbitControls no pasa de ahí).
  function irA(pos, target, instant = movimientoReducido(), cerca = 0.3) {
    controls.minDistance = cerca; siguientes = [];
    if (!instant) { camGoal = { pos, target }; return; }
    libre.position.copy(pos); controls.target.copy(target); controls.update(); seguirCamara(); camGoal = null;
  }
  // Arrastrar o usar la rueda: la cámara pasa a la persona. Tocar la escena no (arrastro, camara.js).
  function escucharArrastre(el) {
    const dedos = new Map(), suya = () => { camGoal = null; turnos.mover(); };
    el.addEventListener('pointerdown', (e) => dedos.set(e.pointerId, [e.clientX, e.clientY]));
    for (const fin of ['pointerup', 'pointercancel']) el.addEventListener(fin, (e) => dedos.delete(e.pointerId));
    el.addEventListener('pointermove', (e) => {
      const d = dedos.get(e.pointerId);
      if (d && arrastro(e.clientX - d[0], e.clientY - d[1], { tactil: e.pointerType === 'touch', dedos: dedos.size })) suya();
    });
    el.addEventListener('wheel', suya, { passive: true });
  }
  // La cámara prestada (camara.js): quien la toma la devuelve a donde la persona la tenía, no a la vista de fábrica.
  function prestar(quien) { turnos.tomar(quien, { pos: (camGoal?.pos ?? libre.position).clone(), target: (camGoal?.target ?? controls.target).clone() }); }
  function devolver(quien) {
    const a = turnos.soltar(quien);
    if (!a || !person) return false;
    if (a.movida && (a.vista === 'wide' || a.vista === 'talk')) irA(a.pos, a.target); else setView(a.vista);
    return true;
  }
  // Revisar algo (la respiración, las pupilas) la acerca hasta la próxima decisión.
  function mirar(v) { soltarManos('pulso'); prestar('revisar'); setView(v); }
  function dejarDeMirar() { soltarManos('pulso'); devolver('revisar'); }
  /** Los botones de las vistas. */
  function verVista(v, instant) { turnos.escoger(v); setView(v, instant); }

  // Toma de entrada, como la primera de la película: al destaparse la escena se ve el lugar desde abajo y de lejos, y la
  // cámara llega a la vista general en unos cuatro segundos. Es en vivo; mover la cámara la corta, y las decisiones siguen
  // disponibles. Con movimiento reducido no hay.
  function entrada() {
    if (!ready || !person || movimientoReducido() || turnos.vista !== 'wide' || turnos.movida || camGoal) return;
    const meta = { pos: libre.position.clone(), target: controls.target.clone(), tiempo: ENTRADA.tiempo };
    irA(...enMetros(ENTRADA.desde), true);
    camGoal = meta;
  }

  function headWorld() { const v = new THREE.Vector3(); person.J.head.getWorldPosition(v); return v; }
  const enMetros = (v) => v.map((x) => new THREE.Vector3(...x)), desdeCabeza = (v) => enMetros(v).map((x) => x.add(headWorld()));
  function camaraDeCara() {
    const h = headWorld(), hq = new THREE.Quaternion(); person.J.head.getWorldQuaternion(hq);
    const fwd = (person.headFwd || new THREE.Vector3(0, 0, 1)).clone().applyQuaternion(hq);
    const up = (person.headUp || new THREE.Vector3(0, 1, 0)).clone().applyQuaternion(hq);
    const side = new THREE.Vector3().crossVectors(up, fwd).multiplyScalar(0.12);
    const target = h.clone().addScaledVector(up, person.faceUp).addScaledVector(fwd, 0.04); // centro de la cara
    const pos = target.clone().addScaledVector(fwd, 0.5).addScaledVector(up, -0.16).add(side);
    if (pos.y < 0.12) pos.y = 0.12;
    return { pos, target };
  }
  // Va a una vista con nombre. 'talk' (la conversación al despertar) se acerca cuando la persona ya está sentada: mientras se sienta se
  // ve el cuerpo entero.
  function setView(v, instant) {
    turnos.ver(v);
    let pos, target;
    if (v === 'face' && targets?._name === 'sitting') [pos, target] = desdeCabeza(DESDE_LA_CABEZA.caraSentada);
    else if (v === 'face') ({ pos, target } = camaraDeCara());
    else if (v === 'talk' && targets?._name === 'sitting' && !cambio) [pos, target] = desdeCabeza(DESDE_LA_CABEZA.conversa);
    else if (v === 'chest') {
      // De lado y casi al nivel del cuerpo: es donde mejor se ve subir y bajar el pecho y el abdomen.
      target = person.J.chest.getWorldPosition(new THREE.Vector3());
      if (person.J.spine_01) target.lerp(person.J.spine_01.getWorldPosition(new THREE.Vector3()), 0.6);
      pos = target.clone().add(new THREE.Vector3(0.95, 0.27, 0.22));
    } else if (v === 'legs') {
      // De la rodilla al tobillo, desde arriba y del lado de la cámara: las úlceras del caso 3.
      target = ['kneeL', 'kneeR', 'ankleL', 'ankleR'].reduce((s, h) => s.add(person.J[h].getWorldPosition(new THREE.Vector3())), new THREE.Vector3()).multiplyScalar(0.25);
      pos = target.clone().add(new THREE.Vector3(0.72, 0.62, 0.2));
    } else [pos, target] = enMetros(vistaFija(targets?._name, casoActual));
    irA(pos, target, instant || movimientoReducido());
  }

  // Se cumple en cuanto se dibuja un cuadro: Escena3D no quita "Preparando la escena…" antes.
  const alDibujar = [];
  const dibujado = () => new Promise((listo) => { alDibujar.push(listo); });
  function loop(timestamp) {
    if (!ready) return;
    clock.update(timestamp);
    const dt = Math.min(0.1, clock.getDelta()); // velocidad real hasta 10 cuadros por segundo; un tropiezo no da un salto
    state.t += dt;
    if (porMedir()) medirManos();
    seguirMirando();
    // Pose
    quitarConducta();
    moverCuerpo();
    // Respiración
    let amp = 0, sq = 0;
    // Las manos bajan hasta el pecho, comprimen y al terminar se levantan: aparecían y desaparecían de golpe. Si se decide antes
    // de que termine de girar, esperan: nunca se comprime a una persona que no está boca arriba.
    const rcp = state.anim === 'cpr' && (!cambio || cambio.tipo === 'acomodar');
    brazos = movimientoReducido() ? Number(rcp) : Math.max(0, Math.min(1, brazos + dt / (rcp ? 0.55 : -0.35)));
    person.hands.visible = brazos > 0;
    if (rcp && brazos === 1) {
      rcpDesde ??= state.t; // empieza con el pecho arriba
      sq = compresion(state.t - rcpDesde);
    } else rcpDesde = null;
    // En paro el pecho no se mueve. Jadea quien casi no respira pero tiene pulso (obs.respiracion.casi_nada).
    const jadea = !state.arrest && (state.jadea || state.rr < 1.5) && state.cons < 3;
    if (state.anim === 'breaths') amp = AIRE * (aireDesde === null ? respiracionDeRescate(state.t) : respiracionDeRescate(Math.max(0, ahora() - aireDesde)));
    else if (jadea) amp = 0.45 * jadeo(state.t);
    else if (!state.arrest && state.rr >= 0.8) {
      // La fase se acumula: si se calculara con el tiempo total, el pecho saltaría cada vez que cambia la frecuencia.
      fase = (fase + dt * state.rr / 60) % 1;
      amp = respiracion(fase * 60 / state.rr, state.rr) * Math.min(1, 0.35 + state.rr / 14);
    }
    // La compresión aplana el pecho y las manos bajan con su superficie: quedan apoyadas, sin hundirse. El resto del
    // cuerpo responde: la barriga sale, los hombros ceden y la cabeza se mece un poco.
    const sz = inflar(person, amp, state.anim === 'breaths' ? ABDOMEN_RESCATE : ABDOMEN, sq);
    if (sq) { sumarGiro('neck', 1.3 * sq); sumarGiro('head', -1.5 * sq); sumarGiro('shL', 0, 0, 1.6 * sq); sumarGiro('shR', 0, 0, -1.6 * sq); }
    else if (amp && jadea) sumarGiro('head', -5 * amp); // el jadeo levanta un poco el mentón
    else if (amp) { sumarGiro('shL', 0, 0, 0.8 * amp); sumarGiro('shR', 0, 0, -0.8 * amp); }
    ponerConducta(dt);
    if (person.hands.visible) { const c = person.pecho; person.hands.position.set(0, c.y, c.hueso + (c.sup - c.hueso) * sz + 0.45 * (1 - minimoTiron(brazos))); }
    // Ojos: cerrados si no responde; entreabiertos si está somnolienta; abiertos si despertó
    // Al revisar las pupilas, el rescatista le abre el párpado derecho unos segundos.
    if (person.blink) {
      const want = state.arrest ? EYE_REST * 0.6 : ([EYE_REST, EYE_REST, 0.5, 1][state.cons] ?? EYE_REST);
      person.eyeOpen += (want - person.eyeOpen) * (1 - Math.exp(-dt * 3));
      const der = state.t < person.pupilCheck ? 1 : person.eyeOpen;
      person.eyeRight += (der - person.eyeRight) * (1 - Math.exp(-dt * 6));
      const cierra = state.cons === 3 && !state.arrest ? 1 - parpadeo(state.t) : 1;
      setLids(person, person.eyeOpen * cierra, person.eyeRight * (state.t < person.pupilCheck ? 1 : cierra));
      animarCara(dt, person.eyeOpen * cierra);
    }
    if (person.pupil) person.pupil.value += (pupilRadius(state.pupil) - person.pupil.value) * (1 - Math.exp(-dt * 4));
    // Color (cianosis). Cambia poco a poco: con cada decisión pasan muchos segundos de golpe, y los labios saltaban de un color a otro.
    seVe = seVe === null || movimientoReducido() ? state.cyan : seVe + (state.cyan - seVe) * (1 - Math.exp(-dt / 2.2));
    if (person.glb) {
      person.M.skin.color.copy(person.tint).lerp(person.tintCy, seVe * 0.55);
      person.lips.value = seVe;
      // Sudor (efectos de la naloxona): la piel brilla más. La aspereza vuelve a la original al quitarse.
      const piel = person.M.skin;
      piel.userData.aspereza ??= piel.roughness;
      person.sudor = (person.sudor ?? 0) + ((state.efectos ? 1 : 0) - (person.sudor ?? 0)) * (1 - Math.exp(-dt * 0.6));
      piel.roughness = piel.userData.aspereza * (1 - SUDOR * person.sudor);
    } else {
      person.M.skin.color.copy(SKIN).lerp(SKIN_CY, seVe * 0.55);
      person.M.lips.color.copy(LIPS).lerp(LIPS_CY, seVe);
    }
    // Utilería
    props.phone.visible = state.phone;
    // Mientras se ve la mano dando la naloxona, el vómito espera: primero la administración, después el vómito.
    // Antes del charco la persona abre la boca y se ven los dientes y la saliva unos segundos (ARCADA).
    // Árbol v2 (state.arcadas): las señales llegan antes del vómito y la persona usuaria decide mientras tanto. La
    // boca se queda abierta con la saliva, sin charco; cuando vomita, la secuencia sigue desde justo antes del charco.
    // Ponerla de lado y el vómito pueden llegar con la misma decisión: primero termina de girar. Si no, la cámara iba a donde
    // estaba la boca y el brazo le pasaba por delante.
    if (!state.vomit && !state.arcadas) { arcada = null; devolver('boca'); }
    else if (!nalox && !naloxEspera && !arcada && !cambio) arcada = { t0: state.t, sostenida: !state.vomit };
    if (arcada?.sostenida && state.vomit && !cambio) { arcada.sostenida = false; arcada.t0 = state.t - (ARCADA.charco - 0.3); }
    if (arcada) arcada.tReal = state.t - arcada.t0;
    const ta = !arcada ? -1 : ARCADA_FIJA ?? (arcada.sostenida ? Math.min(arcada.tReal, ARCADA.charco - 0.3) : arcada.tReal);
    animarArcada(ta, dt);
    // Con cada arcada la cabeza y el cuello se sacuden (así el sonido no sale de una persona quieta).
    const arqueo = ta >= 0 && ta < ARCADA.charco && ARCADA_FIJA === null ? sacudida(arcada.tReal) : 0;
    if (arqueo && !movimientoReducido()) { sumarGiro('neck', 4 * arqueo); sumarGiro('head', 5 * arqueo); }
    const vomito = ta >= ARCADA.charco;
    if (vomito && !props.vomit.visible) placeVomit();
    props.vomit.visible = vomito;
    if (props.vomit.visible && props.vomit.scale.x < 1) props.vomit.scale.setScalar(Math.min(1, props.vomit.scale.x + dt * 0.7));
    const espera = compilando();
    if (!espera) updateShadow();
    if (tareas.length && (state.anim === 'cpr' || (naloxEspera && !cambio))) soltarManos();
    animarManos();
    if (naloxEspera && !cambio) darNaloxona(naloxEspera.fijo);
    if (nalox) animarNaloxona();
    // Lo que se acaba de poner en este cuadro, para el sonido (sonido.js). Sin sonido no cuesta nada.
    oyente?.({ dt, amp, sq, sonido: state.sonido, sacudida: arqueo, charco: vomito, boca: ta >= 0 && ta < ARCADA.cierra,
      modo: state.anim === 'breaths' ? 'rescate' : jadea ? 'jadeo' : !state.arrest && state.rr >= 0.8 ? 'propia' : 'nada',
      despierta: state.cons === 3, agit: state.agit, telefono: state.phone, dosis: state.dosisAplicadas, reducido: movimientoReducido(),
      nalox: nalox && nalox.fijo == null ? (state.t - nalox.t0) / nalox.dur : null, gesto: targets._name === 'sitting' ? conducta.id : null,
      cerca: 1 - THREE.MathUtils.smoothstep(cam.position.distanceTo(controls.target), 0.5, 1.8) });
    // Cámara
    if (camGoal) {
      const T = camGoal.tiempo ?? 0.42;
      for (const [p, v, meta] of [[libre.position, velCam[0], camGoal.pos], [controls.target, velCam[1], camGoal.target]]) {
        for (const e of ['x', 'y', 'z']) [p[e], v[e]] = resorte(p[e], v[e], meta[e], T, dt);
      }
      if (libre.position.distanceTo(camGoal.pos) < 0.003 && velCam[0].length() < 0.01) camGoal = null;
    } else if (velCam[0].x || velCam[1].x) velCam.forEach((v) => v.set(0, 0, 0));
    controls.update();
    seguirCamara(dt);
    if (espera) return;
    const foco = cam.position.distanceTo(controls.target);
    R.toneMappingExposure = acercarLuz(luces, cam, controls.target);
    if (post && CALIDAD.posproceso) post.dibujar(scene, cam, { nivel: CALIDAD, foco, haz: rayoDeLuz(foco) });
    else R.render(scene, cam);
    alDibujar.splice(0).forEach((f) => f());
    vigilar(timestamp);
  }

  // Rayo de luz de la ventana: entero en la vista general y nada de cerca (cara, abdomen, naloxona).
  const _haz = { sol: null, color: new THREE.Vector3() };
  function rayoDeLuz(foco) {
    const E = LUZ[casoActual], k = THREE.MathUtils.smoothstep(foco, 1.1, 2.2) * E.bruma * E.sol.fuerza;
    if (k <= 0) return null;
    _haz.sol = luces.key.position; _haz.color.fromArray(E.sol.color).multiplyScalar(k);
    return _haz;
  }

  // Si el equipo no llega, baja un nivel de calidad (calidad.js). Solo cambia cómo se dibuja.
  let cuadroAnterior = 0;
  function vigilar(ms) {
    const tardo = ms - cuadroAnterior; cuadroAnterior = ms;
    const baja = siguiente(nivel);
    if (!PEDIDO && baja && !document.hidden && vigia.cuadro(tardo, baja.lento)) ponerNivel(baja.nivel);
  }
  function ponerNivel(n) {
    nivel = n; CALIDAD = NIVELES[n];
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, CALIDAD.pixeles));
    cambiarSombra(luces.key, CALIDAD.sombra);
    resize(contenedor); compilarDespues(); vigia.reiniciar();
  }

  // ---------- Shaders compilados sin congelar la página ----------
  // La primera vez que se dibuja un material, three compila su shader y espera el resultado. Al empezar un caso eran
  // unos 3.5 s con la página congelada, aun con los modelos ya descargados (perfil de CPU, noviembre de 2026). Con
  // KHR_parallel_shader_compile, compileAsync los compila en otros hilos. Mientras tanto no se dibuja (la cortina
  // "Preparando la escena…" tapa el lienzo) y la página sigue respondiendo. Compila también lo que está oculto
  // (la mano de la naloxona, la saliva, el charco), así no se traba la primera vez que aparece.
  // Sin la extensión, compileAsync bloquearía igual: se dibuja como antes.
  let porCompilar = false, compilacion = null;
  function compilarDespues() { porCompilar = true; }
  function compilando() {
    if (compilacion) return true;
    if (!porCompilar || !R.extensions.has('KHR_parallel_shader_compile')) { porCompilar = false; return false; }
    porCompilar = false;
    const tope = new Promise((listo) => setTimeout(listo, 15000)); // si nunca termina (contexto perdido), se dibuja igual
    const conPost = post && CALIDAD.posproceso, rt = R.getRenderTarget();
    // Con posproceso la escena se dibuja en una textura: el programa de cada material es otro (sin la curva de color).
    if (conPost) R.setRenderTarget(post.destino);
    const todo = [R.compileAsync(scene, cam)];
    R.setRenderTarget(rt);
    if (conPost) todo.push(post.compilar());
    if (person?.glb && escenarioGLB) todo.push(contacto.compilar());
    compilacion = Promise.race([Promise.all(todo), tope])
      .catch((e) => console.warn('No se pudieron compilar los shaders por adelantado.', e))
      .finally(() => { compilacion = null; });
    return true;
  }
  // Se cumple cuando no queda nada por compilar ni por medir (o a los 15 s).
  function compilado() {
    const t0 = performance.now();
    return new Promise((listo) => {
      const mirar = () => (!porCompilar && !compilacion && !porMedir()) || performance.now() - t0 > 15000 ? listo() : setTimeout(mirar, 30);
      mirar();
    });
  }

  function update(o) {
    if (!ready) return;
    const hace = o.anim && o.anim !== state.anim ? o.anim : null; // empieza o termina una acción que se ve
    Object.assign(state, o);
    const want = o.pose || state.pose;
    if (targets && want !== targets._name) {
      const de = targets._name;
      targets = poseTargets(want); targets._name = want; contactoHasta = state.t + 4;
      const ayuda = want === 'open' && de === 'supine' && state.anim !== 'cpr' ? 'via' : want === 'side' && de !== 'sitting' ? 'lado' : null;
      let espera = 0;
      if (person) {
        empezarCambio(de);
        if (ayuda) cambio.t0 += espera = pedirAyuda(ayuda); else soltarManos();
      }
      // Si la persona cambia de posición (se pone de lado, despierta) antes de que termine la animación de la
      // naloxona, se corta: la mano quedaba en el aire y la cámara, demasiado cerca.
      const fijo = (nalox ?? naloxEspera)?.fijo;
      if (nalox) terminarNaloxona();
      if (want === 'sitting') naloxEspera = null;
      else if (fijo != null) naloxEspera = { fijo }; // en las capturas, la mano vuelve en la posición nueva
      devolver('boca'); // lo mismo si la cámara todavía está junto a la boca
      if (espera) mirarAyuda(ayuda); // la última: la naloxona y la arcada ya devolvieron la cámara
    }
    if (hace && person) { if (hace === 'breaths') darAire(); else soltarManos('aire'); }
    if (hace === 'cpr' && person && !movimientoReducido()) mirarAyuda('rcp');
  }

  // Al escoger un caso: elige la variante y empieza a cargarla antes de "Comenzar".
  function prepare(id) {
    cargarPersona(elegir(id)).catch(() => {});
    if (SET[id].reloj && RELOJ_GLB) cargar(RELOJ_GLB, prepararReloj).catch(() => {});
    if (SALIVA_GLB) cargar(SALIVA_GLB, prepararSaliva).catch(() => {});
    if (TELEFONO_GLB) cargar(TELEFONO_GLB, prepararTelefono).catch(() => {});
    if (MANO_AYUDA_GLB) cargar(MANO_AYUDA_GLB, prepararAyuda).catch(() => {});
    if (MANO_GLB) cargar(MANO_GLB, prepararNalox).catch(() => {});
    if (MANOS_RCP_GLB) cargar(MANOS_RCP_GLB, prepararRCP).catch(() => {});
    const url = escenaURL(id);
    if (url) cargar(url, prepararEscenario).catch(() => {});
  }

  // "Le abres un párpado con el pulgar": abre el ojo derecho unos segundos para ver la pupila.
  // Revisar las pupilas: el ojo derecho se abre cinco segundos y la cámara se le acerca, para que el tamaño de la pupila se vea
  // también en un teléfono. Al cerrarse, vuelve a la cara (loop), salvo que la persona haya movido la cámara.
  function checkPupils() {
    if (!ready || !person) return;
    person.pupilCheck = state.t + 5;
    if (turnos.vista !== 'face' || turnos.movida || !person.ojoDer) return;
    const { pos, target } = camaraDeCara(), ojo = person.J.head.localToWorld(person.ojoDer.clone());
    pos.sub(target).setLength(OJO_CERCA).add(ojo);
    if (pos.y < 0.12) pos.y = 0.12;
    irA(pos, ojo, undefined, OJO_CERCA * 0.8); siguientes = [{ t: person.pupilCheck, va: () => setView('face') }];
  }
  /** Los labios y las uñas: primero la cara y después, de cerca, la mano de este lado. En la vista de la cara las uñas no se ven. */
  function mirarUnas() {
    if (!ready || !person?.J.index_03_l || turnos.vista !== 'face' || turnos.movida) return;
    const mano = () => {
      const en = (h) => person.J[h].getWorldPosition(new THREE.Vector3()), m = en('thumb_03_l').lerp(en('index_03_l'), 0.5);
      irA(m.clone().add(new THREE.Vector3(0.15, 0.2, 0.1)), m, undefined, 0.2);
    };
    siguientes = [{ t: state.t + 3, va: mano }, { t: state.t + 6.5, va: () => setView('face') }];
  }

  /** Cada cuadro de la escena se le pasa a `f` (ver crearSeguidor en sonido.js). Con null, deja de pasarse. */
  function escuchar(f) { oyente = f; }

  // Al salir del caso el lienzo ya no está en la página: sin esto el renderer seguía dibujando (con sombras) en el
  // menú y en el informe. También suelta la memoria de video: con los cuatro casos seguidos se juntaban 520 MB de texturas.
  // init() lo vuelve a encender, y three sube otra vez lo que se use. La luz de entorno (textura dibujada) se conserva.
  function pausar() {
    if (!R) return;
    R.setAnimationLoop(null); oyente = null;
    soltar(scene);
  }
  /** Libera la memoria de la tarjeta gráfica que ocupa un objeto con todo lo que cuelga de él. Si se vuelve a mostrar, three la pide otra vez. */
  function soltar(raiz) {
    raiz?.traverse((o) => {
      o.geometry?.dispose(); o.skeleton?.dispose();
      for (const m of [o.material ?? []].flat()) for (const t of Object.values(m)) if (t?.isTexture && !t.isRenderTargetTexture) t.dispose();
    });
  }

  // Solo lectura, para pruebas y diagnóstico: boca abierta (0 a 1) y saliva (si está, si se ve, dónde y cuánto mide).
  function boca() {
    if (!person) return null;
    const s = person.saliva, r = person.salivaRaiz;
    const caja = s && r.visible ? new THREE.Box3().setFromObject(r) : null;
    return { medida: Boolean(person.boca), abierta: person.bocaAbierta ?? 0, saliva: Boolean(s), visible: Boolean(r?.visible),
      opacidad: s?.material.opacity ?? 0, claves: s ? [...s.morphTargetInfluences] : [],
      centro: caja ? caja.getCenter(new THREE.Vector3()).toArray() : null, tamano: caja ? caja.getSize(new THREE.Vector3()).toArray() : null };
  }

  // Solo lectura, para pruebas y diagnóstico: si ya se sabe dónde tocan las manos de quien ayuda y cuáles se ven.
  const ayuda = () => ({ medida: Boolean(contactos?.frente), acciones: [...new Set(tareas.map((x) => x.tipo))], visibles: ['der', 'izq', 'mascarilla'].filter((k) => manos?.[k].raiz.visible) });

  // Solo lectura: matriz del mundo de cada hueso y de lo que se mueve en este cuadro, párpados y boca. Con esto
  // scripts/grabar.js pasa el movimiento del simulador a Blender (blender/cine.py) y mide el contacto con el piso.
  function esqueleto() {
    if (!person) return null;
    scene.updateMatrixWorld(true);
    const m = (o) => [...o.matrixWorld.elements];
    return { t: state.t, huesos: Object.fromEntries(Object.entries(person.J).map(([k, b]) => [k, m(b)])), raiz: m(person.root),
      manos: person.hands.visible ? m(person.hands) : null, mano: props.mano.visible ? m(props.mano) : null,
      embolo: props.mano.userData.embolo.position.z, parpados: [person.eyeOpen, person.eyeRight], boca: person.bocaAbierta ?? 0,
      fosas: person.fosas ? [-1, 1].map((l) => Object.values(nariz(l)).map((v) => v.toArray())) : null, // punto, al frente y arriba
      piso: person.glb ? loMasBajo() : null, ajuste: person.ground?.[targets._name] ?? null };
  }

  // Para scripts/grabar.js: los huesos en reposo y la utilería (dispositivos, caja, teléfono, reloj y manos), que se
  // exporta a Blender tal como se ve aquí.
  const reposo = () => Object.fromEntries(Object.entries(person?.reposo ?? {}).map(([k, m]) => [k, [...m.elements]]));
  const utileria = () => ({ mano: props.mano, ...kit(), telefono: props.phone, manosRCP: person?.hands });

  return { init, update, dibujado, esqueleto, reposo, utileria, setView: verVista, mirar, dejarDeMirar, moverCamara, entrada, prepare, checkPupils, mirarUnas, tomarPulso, darNaloxona, charco, boca, ayuda, pausar, escuchar, get view() { return turnos.vista; } };
})();
