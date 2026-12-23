// Graba el movimiento del simulador cuadro por cuadro, con el reloj controlado (no depende de lo rápido que dibuje la
// computadora), y lo guarda en JSON para blender/cine.py. Usa el Microsoft Edge instalado, como las pruebas.
//
// Uso: node scripts/grabar.js <salida.json> [--caso fentanilo] [--persona h1] [--fps 24] [--fotos carpeta] [--guion guion.json] [--utileria carpeta]
//
// El guion es una lista de [segundo, cambios]: lo que recibe Scene3D.update en ese segundo ("naloxona": true da una
// dosis). La última entrada marca el final. --fotos guarda además una captura cada medio segundo, para revisar.
// --utileria exporta a GLB el dispositivo con la mano, el kit y el teléfono, para la película.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const { values: v, positionals: [salida] } = parseArgs({ allowPositionals: true, options: {
  caso: { type: 'string', default: 'fentanilo' }, persona: { type: 'string', default: 'h1' }, fps: { type: 'string', default: '24' },
  fotos: { type: 'string' }, guion: { type: 'string' }, vista: { type: 'string', default: 'wide' }, utileria: { type: 'string' } } });
if (!salida) { console.error('Uso: node scripts/grabar.js <salida.json> [--caso …] [--persona …] [--guion guion.json]'); process.exit(1); }
const fps = Number(v.fps);
const guion = v.guion ? JSON.parse(readFileSync(v.guion, 'utf8')) : [
  [0, { pose: 'supine', rr: 4, cons: 0, cyan: 0.8, pupil: 1.2 }], [3, { pose: 'open' }], [5, { arrest: true, rr: 0, anim: 'cpr' }],
  [8, { arrest: false, anim: 'none', rr: 10, cyan: 0.2, pose: 'side' }], [12, { pose: 'sitting', cons: 3, rr: 14, cyan: 0 }], [17, {}]];

// Si el puerto está ocupado (otra grabación a la vez), Vite toma el siguiente.
const servidor = await createServer({ server: { port: 4310 }, logLevel: 'error' });
await servidor.listen();
const navegador = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const p = await navegador.newPage({ viewport: { width: 960, height: 600 } });
  p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  // Reloj propio: los cuadros avanzan solo cuando se llama a __cuadro.
  await p.addInitScript(() => {
    let cola = [], ms = 0;
    window.requestAnimationFrame = (f) => cola.push(f);
    window.cancelAnimationFrame = () => {};
    window.__cuadro = (paso) => { ms += paso; const c = cola; cola = []; for (const f of c) f(ms); };
  });
  await p.goto(`${servidor.resolvedUrls.local[0]}index.html?persona=${v.persona}`);
  await p.evaluate(async ([caso, vista]) => {
    const { Scene3D } = await import('/src/scene.js');
    const d = document.createElement('div');
    d.id = 'grabar'; d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#000';
    document.body.append(d);
    window.__e = Scene3D;
    const listo = Scene3D.init(d, caso);
    d.querySelector('canvas').style.cssText = 'width:100%;height:100%;display:block';
    const id = setInterval(() => window.__cuadro(1), 30);
    if (await listo !== 'glb') throw new Error('No cargó el personaje o el escenario');
    clearInterval(id);
    Scene3D.setView(vista, true);
  }, [v.caso, v.vista]);
  if (v.utileria) {
    mkdirSync(v.utileria, { recursive: true });
    const glbs = await p.evaluate(async () => {
      const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
      const out = {};
      for (const [k, o] of Object.entries(window.__e.utileria())) {
        if (!o) continue;
        const vis = o.visible; o.visible = true; o.updateMatrixWorld(true);
        const b = new Uint8Array(await new GLTFExporter().parseAsync(o, { binary: true, onlyVisible: true }));
        o.visible = vis;
        let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
        out[k] = btoa(s);
      }
      return out;
    });
    for (const [k, b] of Object.entries(glbs)) writeFileSync(join(v.utileria, k + '.glb'), Buffer.from(b, 'base64'));
  }
  const reposo = await p.evaluate(() => window.__e.reposo());
  const fin = guion.at(-1)[0], total = Math.round(fin * fps), cuadros = [];
  if (v.fotos) mkdirSync(v.fotos, { recursive: true });
  const pendientes = guion.slice(0, -1);
  for (let i = 0; i <= total;) {
    // Por tramos: hasta la próxima foto o el próximo cambio del guion.
    const hasta = Math.min(total, i + Math.round(fps / 2) - 1);
    const lote = await p.evaluate(({ i, hasta, fps, pendientes }) => {
      const out = [];
      for (let k = i; k <= hasta; k++) {
        for (const [s, c] of pendientes) if (Math.round(s * fps) === k) {
          const { naloxona, ...estado } = c;
          window.__e.update(estado);
          if (naloxona) { window.__e.update({ dosesUsed: 1, dosisAplicadas: 1 }); window.__e.darNaloxona(); }
        }
        // El simulador limita cada paso a 50 ms: a menos de 20 cuadros por segundo hacen falta varios.
        const n = Math.ceil(1000 / fps / 50);
        for (let j = 0; j < n; j++) window.__cuadro(1000 / fps / n);
        out.push(window.__e.esqueleto());
      }
      return out;
    }, { i, hasta, fps, pendientes });
    cuadros.push(...lote);
    if (v.fotos) await p.screenshot({ path: join(v.fotos, `f${String(hasta).padStart(4, '0')}.png`) });
    i = hasta + 1;
  }
  writeFileSync(salida, JSON.stringify({ caso: v.caso, persona: v.persona, fps, reposo, cuadros }));
  // Informe: contacto con el piso y saltos de un cuadro al siguiente.
  const pisos = cuadros.map((c) => c.piso);
  let salto = 0, donde = '';
  for (let k = 1; k < cuadros.length; k++) for (const [h, m] of Object.entries(cuadros[k].huesos)) {
    const a = cuadros[k - 1].huesos[h], d = Math.hypot(m[12] - a[12], m[13] - a[13], m[14] - a[14]);
    if (d > salto) { salto = d; donde = `${h} en ${(k / fps).toFixed(2)} s`; }
  }
  console.log(`${cuadros.length} cuadros a ${fps} por segundo · lo más bajo del cuerpo: de ${(Math.min(...pisos) * 100).toFixed(1)} a ${(Math.max(...pisos) * 100).toFixed(1)} cm del piso · mayor avance de un hueso en un cuadro: ${(salto * 100).toFixed(1)} cm (${donde})`);
} finally {
  await navegador.close();
  await servidor.close();
}
