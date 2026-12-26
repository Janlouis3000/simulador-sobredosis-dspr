// Pantalla de la simulación: muestra el nodo actual del árbol en HTML semántico. Toda la información crítica
// (signos, opciones, retroalimentación) está en texto, no en un canvas. El cuerpo de la
// persona solo cambia al decidir; aparte corre un temporizador real (Temporizador.tsx). No hay pistas ni explicaciones en
// medio de la emergencia: cada decisión se explica en el informe (equipo de prevención, diciembre de 2026).
import { useEffect, useRef, useState } from 'react';
import { CLINICA } from '../../sim/config/clinica';
import {
  avanzarInformacion, elegir, llamarEnDialogo, nodo, opcionesDisponibles, perfilDialogo, practicarNaloxona,
  quedanDispositivos, responderDialogo, seguirDialogo,
} from '../../sim/interprete';
import type { Contexto } from '../../sim/interprete';
import type { AccionMotor } from '../../engine';
import { faltaParaDosis } from '../../sim/observaciones';
import type { DecisionOption, Partida } from '../../sim/tipos';
import { estadoEscena, poseDe } from '../estadoEscena';
import { useT } from '../idioma';
import { MINUTOS, MINUTOS_EXTRA, VARS_TIEMPO } from '../temporizador';
import { Escena3D } from './Escena3D';
import type { Revisa } from './Escena3D';
import { Temporizador } from './Temporizador';

interface Props { ctx: Contexto; partida: Partida; setPartida: (p: Partida) => void; onSegundo: () => void; onReiniciar: () => void; onMenu: () => void }
type Ir = (p: Partida) => void;
interface PropsHijo { ctx: Contexto; partida: Partida; ir: Ir }

/** Segundos reales que se ve la RCP o las respiraciones en la escena después de escogerlas. */
const VER_ACCION_MS = 6000;

/** Teléfono acostado, como en arbol.css. */
const ACOSTADO = '(min-width: 560px) and (max-width: 1000px) and (max-height: 500px)';

export function Simulacion({ ctx, partida, setPartida, onSegundo, onReiniciar, onMenu }: Props) {
  const { t } = useT();
  const n = nodo(ctx, partida.nodo);
  const titulo = useRef<HTMLHeadingElement>(null);
  const s = partida.sim;
  // Desde qué observación mostrar: solo las de la última decisión.
  const [desde, setDesde] = useState(0);
  const [pausado, setPausado] = useState(false);
  // Al acabarse el tiempo se puede añadir más: `tiempo.vuelta` monta otra vez el temporizador.
  const [tiempo, setTiempo] = useState({ vuelta: 0, agotado: false });
  const [anim, setAnim] = useState<AccionMotor>('none');
  const [revisa, setRevisa] = useState<Revisa | null>(null);
  const revisiones = useRef(0);
  const reloj = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reloj.current), []);

  const ir: Ir = (p) => {
    setDesde(partida.observaciones.length);
    setPausado(false); // decidir también quita la pausa
    setRevisa(null); // y la cámara vuelve de lo que se estaba revisando
    setPartida(p);
  };
  const escoger = (o: DecisionOption) => {
    const accion = o.effects?.accionMotor;
    window.clearTimeout(reloj.current);
    if (accion && accion !== 'none') {
      setAnim(accion);
      reloj.current = window.setTimeout(() => setAnim('none'), VER_ACCION_MS);
    } else setAnim('none');
    ir(elegir(ctx, partida, o.id));
    // La cámara se acerca a lo que se revisa: el abdomen y el pecho (respiración) o la cara (labios, pupilas y pulso del cuello).
    const mira = o.effects?.observa ?? [], pupilas = o.effects?.flags?.includes('vio_pupilas') ?? false, pulso = mira.includes('pulso');
    const v = pupilas || pulso || mira.includes('color') ? 'face' : mira.includes('respiracion') ? 'chest' : null;
    if (v) setRevisa({ v, n: ++revisiones.current, pupilas, pulso });
  };
  const enfoque = `${partida.nodo}|${partida.registro.length}|${partida.dialogo?.turno ?? ''}|${partida.dialogo?.ultima ? 1 : 0}|${tiempo.agotado ? 1 : 0}`;
  const observado = useRef<HTMLDivElement>(null);
  const rejilla = useRef<HTMLDivElement>(null);
  const primera = useRef(true);
  useEffect(() => {
    // Teléfono acostado: la escena y las opciones van lado a lado y ocupan justo la pantalla; se sube hasta ahí. La primera vez
    // no, para que se vea el tiempo. Con el foco solo, el navegador centraba el título y cortaba la escena.
    if (!primera.current && window.matchMedia(ACOSTADO).matches) {
      titulo.current?.focus({ preventScroll: true });
      rejilla.current?.scrollIntoView({ block: 'start' });
      return;
    }
    primera.current = false;
    titulo.current?.focus();
    // En el teléfono, el foco en el título dejaba lo que se acaba de observar escondido detrás de la escena.
    if (observado.current?.childElementCount) observado.current.scrollIntoView({ block: 'nearest' });
  }, [enfoque]);

  const nuevas = partida.observaciones.slice(desde);
  // La primera línea es el título del paso; las demás, si las hay, una lista de instrucciones (personal del 9-1-1).
  const [encabezado, ...instrucciones] = t(n.promptKeyPorPerfil?.[partida.perfil] ?? n.promptKey).split('\n');
  const opciones = !(n.type === 'choice' || n.type === 'cpr_practice') ? [] : opcionesDisponibles(ctx, partida);
  const pose = poseDe(partida, anim);

  return (
    <div className="sim-arbol">
      <Temporizador
        key={tiempo.vuelta} inicial={(tiempo.vuelta ? MINUTOS_EXTRA : MINUTOS) * 60} pausado={pausado} onPausa={setPausado}
        onSegundo={onSegundo} onFin={() => setTiempo((x) => ({ ...x, agotado: true }))}
      />

      <div className="sim-grid" ref={rejilla}>
      <Escena3D
        motor={ctx.caso.motor}
        estado={estadoEscena(partida, anim, ctx.dialogos[ctx.caso.dialogo])}
        lugar={t(ctx.caso.lugarKey)}
        descripcion={t('escena.alt', { lugar: t(ctx.caso.lugarKey), posicion: t(`escena.pos.${pose}`) })}
        revisa={revisa}
        haciendo={anim === 'none' ? undefined : t(`escena.haciendo.${anim}`)}
      />
      <div className="sim-col">
      {/* Lo que se observa después de la última decisión. Se anuncia sin mover el foco. */}
      <div aria-live="polite" className="ultimo" ref={observado}>
        {nuevas.length > 0 && (
          <div className="panel observa">
            <h3>{t('obs.titulo')}</h3>
            <ul>{nuevas.map((o, k) => <li key={`${o.clave}-${k}`}>{t(o.clave, o.vars)}</li>)}</ul>
          </div>
        )}
      </div>

      {tiempo.agotado ? (
        <section className="panel paso" aria-labelledby="paso-titulo">
          <h2 id="paso-titulo" ref={titulo} tabIndex={-1}>{t('tiempo.fin.titulo')}</h2>
          <p>{t('tiempo.fin.texto', VARS_TIEMPO)}</p>
          <button type="button" className="btn primary" onClick={() => setTiempo((x) => ({ vuelta: x.vuelta + 1, agotado: false }))}>{t('tiempo.fin.anadir', VARS_TIEMPO)}</button>
        </section>
      ) : (
      <section className="panel paso" aria-labelledby="paso-titulo">
        <h2 id="paso-titulo" ref={titulo} tabIndex={-1}>{encabezado}</h2>
        {instrucciones.length > 0 && <ol className="instrucciones-911">{instrucciones.map((x) => <li key={x}>{x}</li>)}</ol>}

        {n.type === 'information' && (
          <>
            {n.id === 'encontrar' && <p className="lead">{t(ctx.caso.introKey)}</p>}
            {n.id === 'aviso' && (
              <>
                <p className="lead">{t('nodo.aviso.texto')}</p>
                <h3>{t('objetivo.titulo')}</h3>
                <ul className="lessons">{ctx.caso.objetivos.map((o) => <li key={o.id}>{t(o.textKey)}</li>)}</ul>
              </>
            )}
            <button type="button" className="btn primary" onClick={() => ir(avanzarInformacion(ctx, partida))}>{t('sim.continuar')}</button>
          </>
        )}

        {(n.type === 'choice' || n.type === 'cpr_practice') && (
          <>
            {n.id === 'decidir' && s.doses.length > 0 && quedanDispositivos(s) && faltaParaDosis(s) > 0 && (
              <p className="note">{t('sim.falta_dosis', { seg: Math.ceil(faltaParaDosis(s)) })}</p>
            )}
            {n.id === 'decidir' && !quedanDispositivos(s) && <p className="note">{t('sim.sin_dispositivos', { total: CLINICA.dispositivosEnKit })}</p>}
            <div className="opts" role="group" aria-label={t('sim.opciones')}>
              {opciones.map((o) => <button key={o.id} type="button" className="btn opcion" onClick={() => escoger(o)}>{t(o.labelKey)}</button>)}
            </div>
          </>
        )}

        {n.type === 'naloxone_practice' && <PracticaNaloxona ctx={ctx} partida={partida} ir={ir} />}
        {n.type === 'dialogue' && <Dialogo ctx={ctx} partida={partida} ir={ir} />}
      </section>
      )}
      </div>
      </div>

      <div className="row">
        <button type="button" className="btn ghost reiniciar" onClick={onReiniciar}>{t('sim.reiniciar')}</button>
        <button type="button" className="btn ghost" onClick={onMenu}>{t('menu.volver')}</button>
      </div>
    </div>
  );
}

// ---------- Práctica de naloxona ----------
// Se confirma lo escogido y se sigue; la explicación queda en el registro y sale en el informe. Sí se ve la consecuencia que
// hace falta para seguir (un dispositivo perdido). Los pasos de la naloxona y del CPR no se ven aquí: están en la página
// principal, antes de la simulación (equipo de prevención, 23 de diciembre de 2026).
function PracticaNaloxona({ ctx, partida, ir }: PropsHijo) {
  const { t } = useT();
  const [resp, setResp] = useState<number[]>([]);
  const [vista, setVista] = useState<number | null>(null);
  const foco = useRef<HTMLHeadingElement>(null);
  const seguir = useRef<HTMLButtonElement>(null);
  useEffect(() => { foco.current?.focus(); }, [resp.length]);
  // Al escoger, los botones de las opciones desaparecen: el foco pasa al botón para seguir, para no perderse con el teclado.
  useEffect(() => { if (vista !== null) seguir.current?.focus(); }, [vista]);

  // Si se pierde esta dosis, ¿queda otro dispositivo para intentarlo de nuevo?
  const quedaOtro = partida.sim.doses.length + 1 < CLINICA.dispositivosEnKit;
  const i = resp.length;
  const paso = ctx.practica[i];
  const elegida = vista !== null ? paso?.o[vista] : undefined;
  const perdio = elegida?.wasted === true;
  const termina = perdio || i === ctx.practica.length - 1;

  if (!paso) return null;
  return (
    <div className="practica">
      <h3 ref={foco} tabIndex={-1}>{t('practica.titulo')} · {t('practica.paso', { n: i + 1, total: ctx.practica.length })}</h3>
      <p>{paso.q}</p>
      {elegida ? (
        <>
          <div className="elegiste" aria-live="polite">
            <p>{t('practica.elegiste', { opcion: elegida.t })}</p>
            {perdio && <p className="consecuencia">{t('obs.naloxona.perdida')}</p>}
          </div>
          <button ref={seguir} type="button" className="btn primary" onClick={() => {
            const todas = [...resp, vista as number];
            setVista(null);
            if (termina) { setResp([]); ir(practicarNaloxona(ctx, partida, todas)); }
            else setResp(todas);
          }}>{termina ? (perdio && quedaOtro ? t('practica.nuevo') : t('practica.dar')) : t('practica.siguiente')}</button>
        </>
      ) : (
        <div className="opts" role="group" aria-label={t('sim.opciones')}>
          {paso.o.map((o, k) => <button key={k} type="button" className="btn opcion" onClick={() => setVista(k)}>{o.t}</button>)}
        </div>
      )}
    </div>
  );
}

// ---------- Conversación al despertar ----------
function Dialogo({ ctx, partida, ir }: PropsHijo) {
  const { t, tg } = useT();
  const d = partida.dialogo;
  const perfil = perfilDialogo(ctx);
  if (!d) return null;
  const v = perfil.variantes[d.variante];
  const turno = perfil.turnos[d.turno];
  if (!v || !turno) return null;
  const C = CLINICA.dialogo;
  const genero = perfil.lo === 'la' ? 'f' : 'm';
  const nivel = d.agitacion >= C.etiquetaMuyAlta ? 'dialogo.muy_alta' : d.agitacion >= C.etiquetaBaja ? 'dialogo.alta' : 'dialogo.baja';
  const linea = d.turno === 0 ? v.dice : (d.agitacion >= C.lineaAlta ? turno.alta : turno.baja) ?? v.dice;
  const elegida = d.ultima ? turno.o[d.ultima.opcion] : undefined;
  const texto = (o: { t: string; accion?: string }) =>
    o.accion === 'cancelar' && partida.sim.called911 === null ? t('dialogo.cancelar_sin_911') : o.t;

  return (
    <div className="dialogo">
      <p className="eyebrow">{t('dialogo.turno', { n: d.turno + 1, total: perfil.turnos.length })}</p>
      {d.turno === 0 && <p>{v.escena}</p>}
      <p className="dice">{linea}</p>
      {partida.flags.includes('efectos_naloxona') && <p className="note">{t('dialogo.efectos_nota')}</p>}
      <div className="agit" role="meter" aria-label={t('dialogo.agitacion')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(d.agitacion)} aria-valuetext={tg(nivel, genero)}>
        <span>{t('dialogo.agitacion')}</span>
        <span className="bar"><i className={nivel === 'dialogo.muy_alta' ? 'alta' : nivel === 'dialogo.baja' ? 'baja' : ''} style={{ width: `${d.agitacion}%` }} /></span>
        <b>{tg(nivel, genero)}</b>
      </div>
      {elegida ? (
        <>
          {/* Se ve cómo reacciona la persona (agitación); la explicación queda para el informe. */}
          {d.ultima?.seVa && <p className="dice">{perfil.fin.seVa}</p>}
          {d.fin === 'calma' && <p className="dice">{d.cancelo && perfil.fin.calmaSinAmbulancia ? perfil.fin.calmaSinAmbulancia : perfil.fin.calma}</p>}
          {d.fin === 'malaGana' && <p className="dice">{perfil.fin.malaGana}</p>}
          <button type="button" className="btn primary" onClick={() => ir(seguirDialogo(ctx, partida))}>{t('dialogo.seguir')}</button>
        </>
      ) : (
        <>
          <p className="note">{t('dialogo.que_dices')}</p>
          <div className="opts" role="group" aria-label={t('sim.opciones')}>
            {d.orden.map((k) => {
              const o = turno.o[k];
              return o ? <button key={k} type="button" className="btn opcion" onClick={() => ir(responderDialogo(ctx, partida, k))}>{texto(o)}</button> : null;
            })}
          </div>
          {partida.sim.called911 === null && (
            <button type="button" className="btn ghost" onClick={() => ir(llamarEnDialogo(ctx, partida))}>{t('dialogo.llamar')}</button>
          )}
        </>
      )}
    </div>
  );
}
