// Aplicación del simulador por pasos. Flujo: menú → (tutorial) → escenarios → perfil → simulación → informe.
import { useEffect, useMemo, useRef, useState } from 'react';
import { registrar } from '../analitica';
import { IDIOMA } from '../i18n/i18n';
import { CASOS_ARBOL, FENTANILO } from '../sim/casos/casos';
import { crearPartida } from '../sim/interprete';
import { calcularResultado } from '../sim/retro';
import type { Partida, TrainingProfile } from '../sim/tipos';
import { Controles } from './componentes/Controles';
import { Avisos, Informe, Navegadores, Triada } from './componentes/Informe';
import { DemoNaloxona } from './componentes/DemoNaloxona';
import { Instrucciones } from './componentes/Instrucciones';
import { Rcp } from './componentes/Rcp';
import { Simulacion } from './componentes/Simulacion';
import { crearContexto, leccionesDe } from './contexto';
import { IdiomaContexto, TRADUCTOR } from './idioma';
import { MINIATURAS, precargarEscena } from './miniaturas';
import { textoDecision } from './registro';
import { VARS_TIEMPO } from './temporizador';
import { useUnSoloToque } from './toque';

type Pantalla = 'menu' | 'pregunta_tutorial' | 'tutorial' | 'instrucciones' | 'rcp' | 'escenarios' | 'perfil' | 'sim' | 'repaso';

// Dos opciones (equipo de prevención, diciembre de 2026). 'unsure' sigue en el árbol, pero daba los mismos pasos que
// 'basic_responder' y no se ofrece.
const PERFILES_A_ESCOGER: TrainingProfile[] = ['cpr_trained', 'basic_responder'];
const PASOS_TUTORIAL = [1, 2, 3, 4, 5];
const params = new URLSearchParams(location.search);

export function App() {
  const { t } = TRADUCTOR;
  const [casoId, setCasoId] = useState('fentanilo');
  // Perfil predeterminado: con capacitación en CPR.
  const [perfil, setPerfil] = useState<TrainingProfile>('cpr_trained');
  const [pantalla, setPantalla] = useState<Pantalla>('menu');
  const [partida, setPartida] = useState<Partida | null>(null);
  const [intento, setIntento] = useState(0);
  // Tiempo real que se usó en el caso (para el informe).
  const [segundos, setSegundos] = useState(0);
  const [tutorialVisto, setTutorialVisto] = useState(false);
  const caso = CASOS_ARBOL[casoId] ?? FENTANILO;
  const ctx = useMemo(() => crearContexto(caso, { emocionFija: params.get('emocion') }), [caso]);
  const titulo = useRef<HTMLHeadingElement>(null);

  // Siempre español de Puerto Rico (también está en index.html; esto lo asegura si la página se incrusta distinto).
  useEffect(() => { document.documentElement.lang = IDIOMA; }, []);
  // Al cambiar de pantalla, el foco va a su título (teclado y lectores de pantalla). Al abrir la página no se mueve:
  // el lector empieza arriba, con "Saltar al contenido", y dentro de un iframe con sandbox el navegador bloquea un foco
  // sin acción de la persona (Edge 158: "focus-without-user-activation").
  const primeraPantalla = useRef(true);
  useEffect(() => {
    if (primeraPantalla.current) { primeraPantalla.current = false; return; }
    if (pantalla !== 'sim') titulo.current?.focus();
  }, [pantalla]);

  const comenzar = () => {
    registrar(partida ? 'scenario_repeated' : 'scenario_started', { caso: caso.id, perfil });
    setPartida(crearPartida(ctx, perfil));
    setIntento((x) => x + 1);
    setSegundos(0);
    setPantalla('sim');
  };
  const alMenu = () => { setPartida(null); setPantalla('menu'); };
  // Al terminar: desenlace y acciones críticas que faltaron (solo identificadores, nada que identifique a nadie).
  const terminada = partida?.terminada ?? false;
  useEffect(() => {
    if (!terminada || !partida) return;
    const r = calcularResultado(caso, partida);
    registrar('scenario_completed', { caso: caso.id, perfil: partida.perfil, desenlace: r.desenlace });
    for (const x of r.reforzar) if (x.textKey.startsWith('retro.falta.')) registrar('critical_action_missed', { caso: caso.id, accion: x.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminada]);

  // Atrás, recargar o cerrar con el caso empezado: el navegador pregunta antes, con su propio texto. Antes se perdía sin avisar.
  const aMedias = pantalla === 'sim' && partida !== null && !terminada && partida.registro.length > 0;
  useEffect(() => {
    if (!aMedias) return;
    const preguntar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', preguntar);
    return () => window.removeEventListener('beforeunload', preguntar);
  }, [aMedias]);
  const unSoloToque = useUnSoloToque();

  const botonMenu = <button type="button" className="btn" onClick={alMenu}>{t('menu.volver')}</button>;

  return (
    <IdiomaContexto.Provider value={TRADUCTOR}>
      <div className="arbol-app" onClickCapture={unSoloToque}>
        {pantalla === 'menu' && (
          <section className="pantalla menu" aria-labelledby="pantalla-titulo">
            <div className="hero">
              <div className="hero-text">
                <span className="eyebrow">{t('app.titulo')}</span>
                <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('inicio.titulo')}</h1>
                <p className="lead">{t('inicio.lead', VARS_TIEMPO)}</p>
                <div className="menu-botones">
                  <button type="button" className="btn primary" onClick={() => setPantalla(tutorialVisto ? 'escenarios' : 'pregunta_tutorial')}>{t('menu.jugar')}</button>
                  <button type="button" className="btn" onClick={() => setPantalla('instrucciones')}>{t('menu.instrucciones')}</button>
                  <button type="button" className="btn" onClick={() => setPantalla('tutorial')}>{t('menu.tutorial')}</button>
                  <button type="button" className="btn" onClick={() => setPantalla('repaso')}>{t('menu.naloxona')}</button>
                  <button type="button" className="btn" onClick={() => setPantalla('rcp')}>{t('menu.rcp')}</button>
                </div>
              </div>
              <Triada />
            </div>
            <Navegadores />
            <p className="note">{t('inicio.aviso')}</p>
            <Avisos />
          </section>
        )}

        {pantalla === 'pregunta_tutorial' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('tutorial.pregunta.titulo')}</h1>
            <p className="lead">{t('tutorial.pregunta.texto')}</p>
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={() => setPantalla('tutorial')}>{t('tutorial.ver')}</button>
              <button type="button" className="btn" onClick={() => { setTutorialVisto(true); setPantalla('escenarios'); }}>{t('tutorial.saltar')}</button>
              {botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'tutorial' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('tutorial.titulo')}</h1>
            <ol className="tutorial">{PASOS_TUTORIAL.map((k) => <li key={k}>{t(`tutorial.paso.${k}`, VARS_TIEMPO)}</li>)}</ol>
            <h2>{t('controles.titulo')}</h2>
            <Controles />
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={() => { setTutorialVisto(true); setPantalla('escenarios'); }}>{t('tutorial.saltar')}</button>
              <button type="button" className="btn" onClick={() => setPantalla('instrucciones')}>{t('menu.instrucciones')}</button>
              {botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'instrucciones' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('instrucciones.titulo')}</h1>
            <Instrucciones />
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={() => setPantalla(tutorialVisto ? 'escenarios' : 'pregunta_tutorial')}>{t('menu.jugar')}</button>
              {botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'rcp' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('rcp.titulo')}</h1>
            <Rcp />
            <div className="menu-botones">
              {partida ? <button type="button" className="btn primary" onClick={() => setPantalla('sim')}>{t('demo.volver')}</button> : botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'escenarios' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('escenarios.titulo')}</h1>
            <p className="lead">{t('escenarios.texto')}</p>
            <ul className="escenarios">
              {Object.values(CASOS_ARBOL).map((c) => (
                <li key={c.id}>
                  <button type="button" className="escenario" onClick={() => { setCasoId(c.id); precargarEscena(c.motor); setPantalla('perfil'); }}>
                    <img src={MINIATURAS[c.motor]} alt="" width={960} height={600} loading="lazy" decoding="async" />
                    <span className="escenario-texto">
                      <b>{t(c.tituloKey)}</b>
                      <span>{t(`caso.${c.id}.corto`)}</span>
                      <small>{t(c.lugarKey)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="menu-botones">{botonMenu}</div>
          </section>
        )}

        {pantalla === 'perfil' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <span className="eyebrow">{t(caso.tituloKey)} · {t(caso.lugarKey)}</span>
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('perfil.titulo')}</h1>
            <fieldset className="panel">
              <legend>{t('perfil.pregunta')}</legend>
              {PERFILES_A_ESCOGER.map((p) => (
                <label key={p} className="opcion-radio">
                  <input type="radio" name="perfil" value={p} checked={perfil === p} onChange={() => setPerfil(p)} aria-describedby={`ayuda-${p}`} />
                  <span><b>{t(`perfil.${p}`)}</b><small id={`ayuda-${p}`}>{t(`perfil.${p}.ayuda`)}</small></span>
                </label>
              ))}
            </fieldset>
            <p className="note">{t('perfil.tiempo', VARS_TIEMPO)}</p>
            <div className="menu-botones">
              <button type="button" className="btn primary" onClick={comenzar}>{t('inicio.comenzar')}</button>
              <button type="button" className="btn" onClick={() => setPantalla('escenarios')}>{t('escenarios.volver')}</button>
              {botonMenu}
            </div>
          </section>
        )}

        {pantalla === 'sim' && partida && !partida.terminada && (
          // Este marco es el que se ve en pantalla completa: al reiniciar el caso sigue siendo el mismo y no se sale de ella.
          <div className="sim-arbol">
            <Simulacion key={intento} ctx={ctx} partida={partida} setPartida={setPartida} onSegundo={() => setSegundos((x) => x + 1)} onReiniciar={comenzar} onMenu={alMenu} />
          </div>
        )}
        {pantalla === 'sim' && partida?.terminada && (
          <Informe
            resultado={calcularResultado(caso, partida)}
            segundosReales={segundos}
            lecciones={leccionesDe(caso.motor)}
            decisiones={partida.registro.map((e) => ({ ...textoDecision(ctx, e, t), calidad: e.calidad }))}
            onRepetir={comenzar}
            onOtro={() => { setPartida(null); setPantalla('escenarios'); }}
            onRepasar={() => setPantalla('repaso')}
            onRcp={() => setPantalla('rcp')}
          />
        )}
        {pantalla === 'repaso' && (
          <section className="pantalla" aria-labelledby="pantalla-titulo">
            <h1 id="pantalla-titulo" ref={titulo} tabIndex={-1}>{t('menu.naloxona')}</h1>
            <DemoNaloxona />
            <div className="menu-botones">
              {partida ? <button type="button" className="btn primary" onClick={() => setPantalla('sim')}>{t('demo.volver')}</button> : botonMenu}
            </div>
          </section>
        )}
      </div>
    </IdiomaContexto.Provider>
  );
}
