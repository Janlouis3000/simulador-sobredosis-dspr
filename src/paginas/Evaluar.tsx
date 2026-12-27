// Hoja de evaluación del equipo (evaluar.html). Nada sale del navegador: no hay servidor, cookies ni almacenamiento. Las respuestas van en el
// estado del historial de la pestaña (history.state), para que no se pierdan si el teléfono la recarga mientras se prueba el simulador; se
// borran al cerrarla. Cada persona envía su resultado como prefiera.
import { useEffect, useState } from 'react';
import { ESCALA, LISTO, SECCIONES } from '../content/evaluacion';
import type { Punto } from '../content/evaluacion';
import { HOJA_VACIA, TOTAL, aCsv, aTexto, conUnDecimal, estaVacia, promedioDe, resumen } from './evaluacion';
import type { Hoja, Nota } from './evaluacion';

// Como archivo aparte, también los pequeños: la política de seguridad no deja oír un sonido metido en la página.
const SONIDOS = import.meta.glob<string>('../assets/sonido_*.mp3', { query: '?url&no-inline', import: 'default', eager: true });
const VERSION: string = import.meta.env.VITE_VERSION ?? 'desarrollo';
const hoy = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD, con la fecha del equipo
const guardada = (): Hoja => ({ ...HOJA_VACIA, ...(history.state as { hoja?: Hoja } | null)?.hoja });

function Fila({ punto, nota, onCambio }: { punto: Punto; nota: Nota; onCambio: (n: Nota) => void }) {
  const url = punto.sonido && SONIDOS[`../assets/sonido_${punto.sonido}.mp3`];
  return (
    <fieldset className="punto" aria-describedby={punto.pregunta ? `p-${punto.id}` : undefined}>
      <legend>{punto.titulo}</legend>
      {punto.pregunta && <p id={`p-${punto.id}`} className="pregunta">{punto.pregunta}</p>}
      {url && <audio controls preload="none" src={url} aria-label={`Escuchar: ${punto.titulo}`} />}
      <div className="escala">
        {ESCALA.map((que, i) => (
          <label key={que} title={que}>
            <input type="radio" name={punto.id} aria-label={`${i + 1}: ${que}`} checked={nota.n === i + 1} onChange={() => onCambio({ ...nota, n: i + 1 })} />
            <span>{i + 1}</span>
          </label>
        ))}
        {nota.n > 0 && (
          <button type="button" className="quitar" aria-label={`Quitar la puntuación: ${punto.titulo}`} onClick={(e) => {
            e.currentTarget.closest('fieldset')?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus(); // el botón desaparece
            onCambio({ ...nota, n: 0 });
          }}>Quitar</button>
        )}
      </div>
      {nota.n > 0 && (
        <label className="campo">
          {nota.n <= 2 ? '¿Qué hay que cambiar?' : 'Comentario (opcional)'}
          <textarea rows={2} value={nota.texto} onChange={(e) => onCambio({ ...nota, texto: e.target.value })} />
        </label>
      )}
    </fieldset>
  );
}

export function Evaluar() {
  const [h, setH] = useState<Hoja>(guardada);
  const [aviso, setAviso] = useState('');
  const [enviada, setEnviada] = useState(true); // sin nada que perder
  const { puntuados, promedio } = resumen(h);
  const cambiar = (x: Partial<Hoja>) => { setH((a) => ({ ...a, ...x })); setEnviada(false); setAviso(''); };
  useEffect(() => { history.replaceState({ hoja: h }, ''); }, [h]);
  useEffect(() => {
    if (enviada || estaVacia(h)) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [enviada, h]);

  const datos = () => ({ fecha: hoy(), version: VERSION });
  const copiar = (texto: string, bien: string, cuenta = true) => {
    // Sin permiso del navegador (algunos iframes), se dice qué hacer en vez de fallar en silencio.
    Promise.resolve().then(() => navigator.clipboard.writeText(texto))
      .then(() => { setAviso(bien); if (cuenta) setEnviada(true); }, () => setAviso('El navegador no dejó copiar. Descargue el archivo o copie la dirección de la barra.'));
  };
  const descargar = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([aCsv(h, datos())], { type: 'text/csv;charset=utf-8' }));
    a.href = url; a.download = `evaluacion-simulador-${hoy()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setEnviada(true); setAviso('Se descargó el archivo. Se abre con Excel: envíelo a quien reúne las evaluaciones.');
  };
  const compartir = () => { navigator.share({ title: 'Evaluación del simulador', text: aTexto(h, datos()) }).then(() => { setEnviada(true); setAviso('Listo: se compartió el resultado.'); }, () => { /* canceló */ }); };

  return (
    <div className="evaluar">
      <p className="kicker">Para el equipo</p>
      <h1>Hoja de evaluación del simulador</h1>
      <section className="panel" aria-labelledby="como">
        <h2 id="como">Cómo se usa</h2>
        <ol>
          <li>Abra el simulador y pruebe uno o más casos, con el sonido activado.</li>
          <li>Vuelva a esta hoja y puntúe del 1 al 5 lo que haya probado. No hace falta puntuarlo todo.</li>
          <li>Al final, descargue, copie o comparta el resultado.</li>
        </ol>
        <p>Lo que usted escriba se queda en esta pestaña: no se envía a ningún servidor y se borra al cerrarla. No escriba datos de pacientes ni de otras personas.</p>
        <div className="acciones">
          <a className="btn primary" href="./" target="_blank" rel="noopener">Abrir el simulador</a>
          <button type="button" className="btn" onClick={() => copiar(location.href.split('#')[0] ?? '', 'Se copió el enlace de esta hoja. Péguelo en un correo o mensaje para su equipo.', false)}>Copiar el enlace para el equipo</button>
        </div>
      </section>
      <label className="campo funcion">
        Su función en el equipo (opcional)
        <input type="text" value={h.funcion} maxLength={80} autoComplete="off" placeholder="Por ejemplo: medicina, enfermería, educación" onChange={(e) => cambiar({ funcion: e.target.value })} />
      </label>
      <p className="leyenda">{ESCALA.map((que, i) => <span key={que}><b>{i + 1}</b> {que}</span>)}</p>

      {SECCIONES.map((s) => (
        <section key={s.id} className="panel" aria-labelledby={`s-${s.id}`}>
          <h2 id={`s-${s.id}`}>{s.titulo}</h2>
          <p>{s.nota}</p>
          {s.puntos.map((p) => <Fila key={p.id} punto={p} nota={h.puntos[p.id] ?? { n: 0, texto: '' }} onCambio={(n) => cambiar({ puntos: { ...h.puntos, [p.id]: n } })} />)}
        </section>
      ))}

      <section className="panel" aria-labelledby="fin">
        <h2 id="fin">Conclusión y resultado</h2>
        <fieldset className="punto">
          <legend>¿Está listo para usarse con el público?</legend>
          <div className="escala">
            {LISTO.map((x) => (
              <label key={x} className="sin"><input type="radio" name="listo" checked={h.listo === x} onChange={() => cambiar({ listo: x })} /><span>{x}</span></label>
            ))}
          </div>
        </fieldset>
        <label className="campo">
          Los cambios más importantes (opcional)
          <textarea rows={4} value={h.cambios} onChange={(e) => cambiar({ cambios: e.target.value })} />
        </label>
        <p className="promedio"><b>{conUnDecimal(promedio)}</b> de 5 · {puntuados} de {TOTAL} puntos evaluados</p>
        <table>
          <caption className="solo-lector">Promedio por sección</caption>
          <tbody>{SECCIONES.map((s) => <tr key={s.id}><th scope="row">{s.titulo}</th><td>{conUnDecimal(promedioDe(h, s))}</td></tr>)}</tbody>
        </table>
        <div className="acciones">
          <button type="button" className="btn primary" disabled={estaVacia(h)} onClick={descargar}>Descargar para Excel</button>
          <button type="button" className="btn" disabled={estaVacia(h)} onClick={() => copiar(aTexto(h, datos()), 'Se copió el resultado. Péguelo en un correo o mensaje.')}>Copiar el resultado</button>
          {typeof navigator.share === 'function' && <button type="button" className="btn" disabled={estaVacia(h)} onClick={compartir}>Compartir</button>}
          <button type="button" className="btn" onClick={() => window.print()}>Imprimir</button>
        </div>
        <p className="note">Versión evaluada: {VERSION}</p>
      </section>
      <p role="status" className={aviso ? 'aviso-hoja' : 'solo-lector'}>{aviso}</p>
    </div>
  );
}
