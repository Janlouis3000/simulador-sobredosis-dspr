// Informe final: acciones críticas completadas, acciones a reforzar, perfil y habilidades practicadas, tiempos,
// mensaje central, recursos de ayuda, fecha de revisión clínica y aviso. No es una puntuación.
import { useEffect, useRef } from 'react';
import { CONTACTOS, FUENTES_DANO } from '../../content/recursos';
import type { SimulationResult } from '../../sim/tipos';
import { mmss, useT } from '../idioma';
import { FotoSigno } from './IlustracionNaloxona';

export interface DecisionInforme { opcion: string; explicacion: string; calidad: 'correcta' | 'aceptable' | 'incorrecta' }

interface Props {
  resultado: SimulationResult;
  /** Tiempo real que se usó, sin las pausas. */
  segundosReales: number;
  lecciones: string[];
  /** Cada decisión del registro, en orden, con su explicación (también las de la práctica de naloxona). */
  decisiones: DecisionInforme[];
  onRepetir: () => void;
  onOtro: () => void;
  onRepasar: () => void;
  onRcp: () => void;
}

/** Lo que el simulador no es, y a quién llamar en una emergencia (textos del equipo de prevención, diciembre de 2026). */
export function Avisos() {
  const { t } = useT();
  return (
    <div className="avisos">
      <p>{t('aviso.taller')}</p>
      <p>{t('aviso.diagnostico')}</p>
      <p><b>{t('aviso.emergencia')}</b></p>
    </div>
  );
}

export function Contactos() {
  const { t } = useT();
  return (
    <section className="panel contactos" aria-labelledby="contactos-titulo">
      <h3 id="contactos-titulo">{t('contacto.titulo')}</h3>
      <ul>
        {CONTACTOS.map((c) => (
          <li key={c.id}>
            <span>{t(c.labelKey)}{c.availabilityKey ? ` (${t(c.availabilityKey)})` : ''}</span>
            <a href={c.href} {...(c.type === 'url' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{c.value}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const GRUPOS_NAPRO = [1, 2, 3, 4];

/**
 * Bloque de la División en el inicio: el Programa de Navegadores (NaPro) en azul y los contactos al lado, con enlaces.
 */
export function Navegadores() {
  const { t } = useT();
  return (
    <section className="division" aria-labelledby="napro-titulo">
      <div className="a">
        <span className="eyebrow">{t('napro.etiqueta')}</span>
        <h2 id="napro-titulo">{t('napro.titulo')}</h2>
        <p>{t('napro.texto')}</p>
        <ul>{GRUPOS_NAPRO.map((k) => <li key={k}>{t(`napro.grupo.${k}`)}</li>)}</ul>
      </div>
      <ul className="b">
        {CONTACTOS.map((c) => (
          <li key={c.id} className="contact">
            <span>{t(c.labelKey)}{c.availabilityKey ? `, ${t(c.availabilityKey)}` : ''}</span>
            <a href={c.href} {...(c.type === 'url' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{c.value}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tríada de sobredosis por opioides. */
export function Triada() {
  const { t } = useT();
  return (
    <section className="panel" aria-labelledby="triada-titulo">
      <h2 id="triada-titulo" className="triada-titulo">{t('triada.titulo')}</h2>
      <div className="triad">
        <div>
          <FotoSigno id="pupilas" />
          <span>{t('triada.pupilas')}</span>
        </div>
        <div>
          <FotoSigno id="respiracion" />
          <span>{t('triada.respirar')}</span>
        </div>
        <div>
          <FotoSigno id="conciencia" />
          <span>{t('triada.no_responde')}</span>
        </div>
      </div>
      <p className="triad-cap">{t('triada.otros')}</p>
    </section>
  );
}

export function Informe({ resultado: r, segundosReales, lecciones, decisiones, onRepetir, onOtro, onRepasar, onRcp }: Props) {
  const { t } = useT();
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  const tiempo = (x: number | null) => (x === null ? t('resultado.no_ocurrio') : mmss(x));
  const tono = r.desenlace === 'sobrevive' ? '' : r.desenlace === 'muerte' ? 'muerte' : 'riesgo';
  return (
    <div className="informe">
      <h2 ref={titulo} tabIndex={-1}>{t('resultado.titulo')}</h2>
      <div className={`verdict ${tono}`}>
        <h3>{t(`resultado.desenlace.${r.desenlace}`)}</h3>
        <p><b>{t(r.mensajeCentralKey)}</b></p>
        {r.transporte === 'declined_transport_after_informed_persuasion' && <p>{t('resultado.transporte_declinado')}</p>}
      </div>

      {/* Por qué puede haber daño cerebral aunque se haya actuado bien (persona a cargo, 27 de diciembre de 2026). */}
      {r.dano && (
        <section className="panel" aria-labelledby="inf-dano">
          <h3 id="inf-dano">{t('resultado.dano.titulo')}</h3>
          <p><b>{t(r.dano.inicioKey)}</b></p>
          <ul className="lessons">{r.dano.causas.map((x) => <li key={x.id}>{t(x.textKey, x.vars)}</li>)}</ul>
          <p>{t('resultado.dano.cierre')} {t('resultado.dano.posible')}</p>
          <p className="fuentes-dano">
            {t('resultado.dano.fuentes')}{' '}
            {FUENTES_DANO.map((f, i) => <span key={f.id}>{i > 0 && ' · '}<a href={f.href} target="_blank" rel="noopener noreferrer">{t(`resultado.dano.fuente.${f.id}`)}</a></span>)}
          </p>
        </section>
      )}

      <div className="two">
        <section className="panel" aria-labelledby="inf-criticas">
          <h3 id="inf-criticas">{t('resultado.criticas')}</h3>
          {r.completadas.length
            ? <ul className="checklist">{r.completadas.map((x) => <li key={x.id}><span className="mark ok" aria-hidden="true">✓</span><span>{t(x.textKey, x.vars)}</span></li>)}</ul>
            : <p>{t('resultado.ninguna')}</p>}
        </section>
        <section className="panel" aria-labelledby="inf-reforzar">
          <h3 id="inf-reforzar">{t('resultado.reforzar')}</h3>
          {r.reforzar.length
            ? <ul className="checklist">{r.reforzar.map((x) => <li key={x.id}><span className="mark mid" aria-hidden="true">!</span><span>{t(x.textKey, x.vars)}</span></li>)}</ul>
            : <p>{t('resultado.ninguna')}</p>}
        </section>
      </div>

      <div className="two">
        <section className="panel" aria-labelledby="inf-practicado">
          <h3 id="inf-practicado">{t('resultado.practicado')}</h3>
          <p><b>{t('resultado.perfil')}:</b> {t(`retro.perfil.${r.perfil}`)}</p>
          <ul className="lessons">{r.practicadas.filter((x) => x.id !== 'perfil').map((x) => <li key={x.id}>{t(x.textKey)}</li>)}</ul>
        </section>
        <section className="panel" aria-labelledby="inf-tiempos">
          <h3 id="inf-tiempos">{t('resultado.tiempos')}</h3>
          <dl className="tiempos">
            <dt>{t('resultado.t_llamada')}</dt><dd>{tiempo(r.tiempos.llamada)}</dd>
            <dt>{t('resultado.t_apoyo')}</dt><dd>{tiempo(r.tiempos.primerApoyo)}</dd>
            <dt>{t('resultado.t_dosis')}</dt><dd>{tiempo(r.tiempos.primeraDosis)}</dd>
            <dt>{t('resultado.t_total')}</dt><dd>{mmss(r.tiempos.total)}</dd>
          </dl>
          <p><b>{t('resultado.t_real')}:</b> {mmss(segundosReales)}</p>
        </section>
      </div>

      {decisiones.length > 0 && (
        <details className="panel decisiones" open>
          <summary>{t('resultado.decisiones')}</summary>
          <ol className="checklist">
            {decisiones.map((d, i) => {
              const c = d.calidad === 'correcta' ? 'ok' : d.calidad === 'aceptable' ? 'mid' : 'no';
              return (
                <li key={i}>
                  <span className={`mark ${c}`} aria-hidden="true">{c === 'ok' ? '✓' : c === 'mid' ? '!' : '✕'}</span>
                  <span><b><span className="solo-lector">{t(`resumen.${d.calidad}`)}: </span>{d.opcion}</b>{d.explicacion && <small>{d.explicacion}</small>}</span>
                </li>
              );
            })}
          </ol>
        </details>
      )}

      {r.recordarKeys.length > 0 && (
        <section className="panel" aria-labelledby="inf-despues">
          <h3 id="inf-despues">{t('resultado.despues_naloxona')}</h3>
          <ul className="lessons">{r.recordarKeys.map((k) => <li key={k}>{t(k)}</li>)}</ul>
        </section>
      )}

      {lecciones.length > 0 && (
        <section className="panel" aria-labelledby="inf-lecciones">
          <h3 id="inf-lecciones">{t('resultado.lecciones')}</h3>
          <ul className="lessons">{lecciones.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </section>
      )}

      <div className="row acciones-fin">
        <button type="button" className="btn primary" onClick={onRepetir}>{t('resultado.repetir')}</button>
        <button type="button" className="btn" onClick={onOtro}>{t('resultado.otro')}</button>
        <button type="button" className="btn" onClick={onRepasar}>{t('resultado.repasar')}</button>
        <button type="button" className="btn" onClick={onRcp}>{t('menu.rcp')}</button>
      </div>

      <h3>{t('resultado.recursos')}</h3>
      <Contactos />
      <Avisos />
    </div>
  );
}
