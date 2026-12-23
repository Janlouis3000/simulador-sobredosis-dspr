// "Cómo usar la naloxona": los 7 pasos del folleto de la División (imagen, texto, narración opcional y los controles
// Anterior, Siguiente y Repetir) y las demás secciones del folleto. Se ve en el menú y en el informe, nunca dentro de la
// simulación.
import { useEffect, useRef, useState } from 'react';
import { registrar } from '../../analitica';
import { FOLLETO, PASOS_NALOXONA } from '../../content/recursos';
import { useT } from '../idioma';
import { IlustracionNaloxona, MiniaturaSigno, TRIADA, precargarIlustracion } from './IlustracionNaloxona';

const CUIDADOS = [1, 2, 3];

function narrar(texto: string, idioma: string): void {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = idioma;
  window.speechSynthesis.speak(u);
}

export function DemoNaloxona() {
  const { t, idioma } = useT();
  const [i, setI] = useState(0);
  const [voz, setVoz] = useState(false);
  // Sube con "Repetir": vuelve a narrar el primer paso aunque ya se estuviera en él.
  const [repeticion, setRepeticion] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const paso = PASOS_NALOXONA[i] ?? PASOS_NALOXONA[0];
  const total = PASOS_NALOXONA.length;
  const ultimo = i === total - 1;

  // Al abrir la página el foco va a su título (App.tsx); al cambiar de paso, al del paso.
  const primero = useRef(true);
  useEffect(() => {
    if (primero.current) { primero.current = false; return; }
    titulo.current?.focus();
    if (i === total - 1) registrar('naloxone_demo_completed');
  }, [i, total]);
  useEffect(() => {
    const siguiente = PASOS_NALOXONA[i + 1];
    if (siguiente) precargarIlustracion(siguiente.ilustracion);
  }, [i]);
  // Narración: con la casilla marcada lee el paso; al desmarcarla calla lo que se estaba leyendo.
  useEffect(() => {
    if (voz && paso) narrar(t(paso.textKey), idioma);
    else if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, [voz, paso, t, idioma, repeticion]);
  useEffect(() => {
    registrar('naloxone_demo_started');
    return () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); };
  }, []);

  if (!paso) return null;
  return (
    <>
    <section className="panel demo" aria-labelledby="demo-titulo">
      <h2 id="demo-titulo">{t('demo.titulo')}</h2>
      <div className={paso.ilustracion === 'triada' ? 'demo-paso ancho' : 'demo-paso'}>
        <IlustracionNaloxona id={paso.ilustracion} alt={t(paso.altKey)} />
        <div>
          <h3 ref={titulo} tabIndex={-1} className="demo-num">{t('demo.paso', { n: i + 1, total })}</h3>
          <p className="demo-texto" aria-live="polite">{t(paso.textKey)}</p>
        </div>
      </div>
      <div className="demo-controles">
        <button type="button" className="btn" onClick={() => setI(i - 1)} disabled={i === 0}>{t('demo.anterior')}</button>
        <button type="button" className="btn primary" onClick={() => setI(i + 1)} disabled={ultimo}>{t('demo.siguiente')}</button>
        <button type="button" className="btn" onClick={() => { setI(0); setRepeticion((n) => n + 1); }}>{t('demo.repetir')}</button>
        <label className="toggle-inline">
          <input type="checkbox" checked={voz} onChange={(e) => {
            setVoz(e.target.checked);
            if (e.target.checked) registrar('accessibility_mode_enabled', { modo: 'narracion' });
          }} />
          {t('demo.narrar')}
        </label>
      </div>
    </section>
    <section className="panel cuidados" aria-labelledby="folleto-cuidados">
      <h2 id="folleto-cuidados">{t('folleto.cuidados.titulo')}</h2>
      <ul className="lessons">{CUIDADOS.map((k) => <li key={k}>{t(`folleto.cuidados.${k}`)}</li>)}</ul>
    </section>
    <div className="folleto">
      <section className="panel" aria-labelledby="folleto-triada">
        <h2 id="folleto-triada">{t('folleto.triada.titulo')}</h2>
        <ul className="folleto-triada">
          {TRIADA.map((k) => <li key={k}><MiniaturaSigno id={`triada_${k}`} /><span><b>{t(`folleto.triada.${k}`)}</b>{t(`folleto.triada.${k}.texto`)}</span></li>)}
        </ul>
        <h3>{t('folleto.otros.titulo')}</h3>
        <ul className="folleto-triada">
          <li><MiniaturaSigno id="cianosis" /><span><b>{t('folleto.otros.cianosis')}</b>{t('folleto.otros.cianosis.texto')}</span></li>
        </ul>
        <p><b>{t('folleto.otros.flojo')}</b></p>
      </section>
      {FOLLETO.map(({ id, parrafos }) => (
        <section key={id} className="panel" aria-labelledby={`folleto-${id}`}>
          <h2 id={`folleto-${id}`}>{t(`folleto.${id}.titulo`)}</h2>
          {Array.from({ length: parrafos }, (_, k) => <p key={k}>{t(`folleto.${id}.${k + 1}`)}</p>)}
        </section>
      ))}
    </div>
    </>
  );
}
