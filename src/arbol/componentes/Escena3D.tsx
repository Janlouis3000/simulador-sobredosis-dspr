// Escena 3D del simulador por pasos. Carga three.js y los modelos solo cuando hace falta (import diferido).
//
// Accesibilidad: la escena es un apoyo visual y solo se mira; las opciones van en la lista en HTML.
// Si no hay WebGL o la escena no carga, el componente no muestra nada y el simulador sigue igual con la lista.
import { useEffect, useRef, useState } from 'react';
import type { CaseId } from '../../engine';
import { encender, haySonido } from '../../sonido.js';
import type { EstadoEscena } from '../estadoEscena';
import { useT } from '../idioma';
import { MINIATURAS } from '../miniaturas';

type Vista = 'wide' | 'chest' | 'face' | 'legs';
// Las piernas, solo en el caso de las úlceras (xilazina): en la vista general casi no se leen.
const VISTAS: { v: Vista; clave: string; solo?: CaseId }[] = [
  { v: 'wide', clave: 'escena.vista_general' }, { v: 'chest', clave: 'escena.pecho' }, { v: 'face', clave: 'escena.cara' },
  { v: 'legs', clave: 'escena.piernas', solo: 'xilazina' },
];
// Botones de la cámara: lo mismo que arrastrar y pellizcar, para el teclado y para quien no puede arrastrar (WCAG 2.5.7).
const MOVER: { clave: string; m: { girar?: number; acercar?: number }; dibujo: string }[] = [
  { clave: 'escena.girar_izq', m: { girar: -30 }, dibujo: 'M4 9a8 8 0 1 1 0 6M4 4v5h5' },
  { clave: 'escena.girar_der', m: { girar: 30 }, dibujo: 'M20 9a8 8 0 1 0 0 6M20 4v5h-5' },
  { clave: 'escena.acercar', m: { acercar: 0.75 }, dibujo: 'M12 5v14M5 12h14' },
  { clave: 'escena.alejar', m: { acercar: 1 / 0.75 }, dibujo: 'M5 12h14' },
];
const Trazo = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
interface Escena {
  /** Se cumple cuando el personaje y el escenario están en la escena, o cuando alguno no cargó y queda el respaldo. */
  init(contenedor: HTMLElement, caso: string): Promise<'glb' | 'respaldo'>;
  update(estado: Partial<EstadoEscena>): void;
  setView(vista: Vista, alInstante?: boolean): void;
  /** Gira (grados) y acerca (factor de distancia) la cámara. */
  moverCamara(m: { girar?: number; acercar?: number }): void;
  /** Acerca la cámara a lo que se está revisando, sin perder la vista que tenía la persona usuaria. */
  mirar(vista: Revisa['v']): void;
  /** La cámara entra desde lejos hasta la vista general (con movimiento reducido no hace nada). */
  entrada(): void;
  /** Se cumple en cuanto se dibuja el próximo cuadro. */
  dibujado(): Promise<void>;
  /** Vuelve a esa vista, si la persona usuaria no movió la cámara mientras tanto. */
  dejarDeMirar(): void;
  checkPupils(): void;
  /** Después de los labios, enseña de cerca las uñas de la mano y vuelve a la cara. */
  mirarUnas(): void;
  /** Dos dedos en el cuello, hasta la próxima decisión (con movimiento reducido no hace nada). */
  tomarPulso(): void;
  darNaloxona(fijo?: number): void;
  /** Le pasa a `f` cada cuadro que se dibuja, para el sonido (sonido.js). */
  escuchar(f: ((cuadro: unknown) => void) | null): void;
  /** Deja de dibujar (al salir del caso); init() vuelve a empezar. */
  pausar(): void;
}
// `?nalox=0.62` en la dirección deja la animación de la naloxona quieta en ese punto (capturas y talleres).
const naloxFija = Number(new URLSearchParams(location.search).get('nalox')) || undefined;

/** A dónde se acerca la cámara sola. talk: plano medio mientras se conversa con la persona que despertó. */
export interface Revisa { v: 'chest' | 'face' | 'talk'; n: number; pupilas?: boolean; pulso?: boolean; unas?: boolean }

interface Props {
  motor: CaseId;
  estado: EstadoEscena;
  lugar: string;
  /** Descripción en texto de lo que se ve (para lectores de pantalla). */
  descripcion: string;
  /**
   * Lo que se está revisando en la última decisión: el pecho y el abdomen (respiración) o la cara (los labios y las `unas`,
   * el `pulso`, con dos dedos en el cuello, o las `pupilas`, con el párpado abierto). La cámara se acerca y, con la próxima decisión, vuelve
   * a donde estaba. `n` cambia cada vez.
   */
  revisa: Revisa | null;
  haciendo?: string;
  /** En pausa o sin tiempo: el sonido se calla. */
  callado: boolean;
}

/** Volumen con que empieza el sonido (0 a 100). No se guarda: el simulador no usa cookies ni almacenamiento. */
const VOLUMEN = 70;

/**
 * Si los modelos no terminan de cargar en este tiempo, se quita "Preparando la escena…" y se ve lo que haya
 * (el maniquí y el cuarto de respaldo). Con una conexión muy lenta es mejor eso que esperar sin fin.
 */
const ESPERA_MAXIMA_MS = 12_000;
/** Lo que dura el fundido de salida de "Preparando la escena…" (igual que la transición en arbol.css). */
const FUNDIDO_MS = 400;
const movimientoReducido = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function Escena3D({ motor, estado, lugar, descripcion, revisa, haciendo, callado }: Props) {
  const { t } = useT();
  const lienzo = useRef<HTMLDivElement>(null);
  const api = useRef<Escena | null>(null);
  const estadoRef = useRef(estado);
  const [lista, setLista] = useState(false);
  const [fallo, setFallo] = useState(false);
  // Mientras bajan los modelos se tapa la escena (en vez de mostrar el maniquí de cápsulas un momento).
  const [carga, setCarga] = useState<'cargando' | 'saliendo' | 'lista'>('cargando');
  // Cámara escogida con los botones; revisar la respiración, los labios, el pulso o las pupilas después de eso la acerca.
  const [camara, setCamara] = useState<{ v: Vista; n: number }>({ v: 'wide', n: 0 });
  const vista = revisa && revisa.n > camara.n ? revisa.v : camara.v;
  useEffect(() => { estadoRef.current = estado; });

  // Carga diferida de la escena (three.js + modelos del caso).
  useEffect(() => {
    let vivo = true;
    let fundido = 0;
    // Se destapa una sola vez: por la espera máxima o cuando terminan los modelos, lo que pase primero.
    let destapada = false, vencida = false;
    const destapar = () => {
      if (!vivo || destapada) return;
      destapada = true;
      clearTimeout(espera);
      setCarga((c) => (c === 'cargando' ? 'saliendo' : c));
      api.current?.entrada();
      fundido = window.setTimeout(() => { if (vivo) setCarga('lista'); }, movimientoReducido() ? 0 : FUNDIDO_MS);
    };
    // Nunca antes de que haya un cuadro dibujado: en un equipo lento, a los 12 segundos todavía se compilan los shaders y se veía negro.
    const alDibujarse = () => { void api.current?.dibujado().then(destapar); };
    const espera = window.setTimeout(() => { vencida = true; alDibujarse(); }, ESPERA_MAXIMA_MS);
    import('../../scene.js').then((m) => {
      if (!vivo || !lienzo.current) return;
      try {
        const escena = m.Scene3D as unknown as Escena;
        const modelos = escena.init(lienzo.current, motor);
        lienzo.current.querySelector('canvas')?.setAttribute('aria-hidden', 'true');
        escena.update(estadoRef.current);
        api.current = escena;
        setLista(true);
        if (vencida) alDibujarse();
        void modelos.finally(alDibujarse);
      } catch {
        clearTimeout(espera);
        setFallo(true); // sin WebGL: el simulador sigue con la lista de opciones
      }
    }).catch(() => { clearTimeout(espera); setFallo(true); });
    return () => { vivo = false; api.current?.pausar(); api.current = null; clearTimeout(espera); clearTimeout(fundido); };
  }, [motor]);

  // Estado del cuerpo. Una dosis nueva que entró se ve: la mano lleva el dispositivo a la nariz. La que se perdió en
  // el aire no se anima (antes se veía entrar en la nariz y la siguiente iba "a la otra fosa nasal").
  const dosisVistas = useRef(estado.dosisAplicadas);
  useEffect(() => {
    if (!lista) return;
    api.current?.update(estado);
    if (estado.dosisAplicadas > dosisVistas.current && !movimientoReducido()) api.current?.darNaloxona(naloxFija);
    dosisVistas.current = estado.dosisAplicadas;
  }, [estado, lista]);

  useEffect(() => {
    if (!lista) return;
    if (!revisa) { api.current?.dejarDeMirar(); return; }
    api.current?.mirar(revisa.v);
    if (revisa.pupilas) api.current?.checkPupils();
    if (revisa.pulso) api.current?.tomarPulso();
    if (revisa.unas) api.current?.mirarUnas();
  }, [revisa, lista]);

  // Sonido: apagado al entrar. El toque crea el audio y baja los archivos (sonido.js); antes no se crea ni se baja nada.
  const sonido = useRef<ReturnType<typeof encender> | null>(null);
  const [suena, setSuena] = useState(false);
  const [volumen, setVolumen] = useState(VOLUMEN);
  const alternarSonido = () => {
    if (sonido.current) { sonido.current.apagar(); sonido.current = null; setSuena(false); return; }
    try { sonido.current = encender(motor, volumen); setSuena(true); } catch { /* el navegador no da más audio: todo sigue igual */ }
  };
  useEffect(() => {
    if (!suena || !lista) return;
    api.current?.escuchar((c) => sonido.current?.cuadro(c));
    return () => api.current?.escuchar(null);
  }, [suena, lista]);
  useEffect(() => {
    const revisar = () => sonido.current?.callar(callado || document.hidden);
    revisar();
    document.addEventListener('visibilitychange', revisar);
    return () => document.removeEventListener('visibilitychange', revisar);
  }, [suena, callado]);
  useEffect(() => () => { sonido.current?.apagar(); sonido.current = null; }, [motor]);

  // Pantalla completa de toda la simulación (la escena y las opciones). El iPhone no la ofrece: ahí no sale el botón.
  const marco = useRef<HTMLDivElement>(null);
  const [completa, setCompleta] = useState(() => document.fullscreenElement !== null); // reiniciar el caso no la quita
  useEffect(() => {
    const mirar = () => setCompleta(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', mirar);
    return () => document.removeEventListener('fullscreenchange', mirar);
  }, []);
  const alternarCompleta = () => {
    const hecho = document.fullscreenElement ? document.exitFullscreen() : marco.current?.closest('.sim-arbol')?.requestFullscreen();
    hecho?.catch(() => { /* el navegador o el iframe no lo permiten: todo sigue igual */ });
  };

  if (fallo) return null;
  const ver = (v: Vista) => { api.current?.setView(v); setCamara({ v, n: revisa?.n ?? camara.n }); };
  return (
    <div className="escena-marco" ref={marco}>
    <div className={haciendo ? 'escena3d haciendo' : 'escena3d'}>
      <div className="lienzo" ref={lienzo} />
      {carga !== 'lista' && (
        <div className={carga === 'saliendo' ? 'cargando-escena saliendo' : 'cargando-escena'}>
          {MINIATURAS[motor] && <img src={MINIATURAS[motor]} alt="" />}
          <p role="status"><span className="girador" aria-hidden="true" />{t('escena.cargando')}</p>
        </div>
      )}
      <p className="solo-lector">{descripcion}</p>
      <span className="chip lugar">{lugar}</span>
      {haciendo && <span className="chip haciendo">{haciendo}</span>}
    </div>
    {/* Debajo de la escena, no encima: en el teléfono tapaba a la persona. */}
    <div className="camaras" role="group" aria-label={t('escena.camara')}>
      {VISTAS.filter(({ solo }) => !solo || solo === motor).map(({ v, clave }) => (
        <button key={v} type="button" aria-pressed={vista === v} onClick={() => ver(v)}>{t(clave)}</button>
      ))}
      <span className="mover">
        {MOVER.map(({ clave, m, dibujo }) => (
          <button key={clave} type="button" aria-label={t(clave)} title={t(clave)} onClick={() => api.current?.moverCamara(m)}><Trazo d={dibujo} /></button>
        ))}
        {document.fullscreenEnabled && (
          <button type="button" aria-label={t(completa ? 'escena.salir_completa' : 'escena.completa')} title={t(completa ? 'escena.salir_completa' : 'escena.completa')} onClick={alternarCompleta}>
            <Trazo d={completa ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
          </button>
        )}
      </span>
      {haySonido() && (
        <span className="sonido">
          <button type="button" aria-label={t(suena ? 'sonido.silenciar' : 'sonido.activar')} title={t(suena ? 'sonido.silenciar' : 'sonido.activar')} onClick={alternarSonido}>
            <Trazo d={suena ? 'M4 9v6h4l5 4V5L8 9H4M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11' : 'M4 9v6h4l5 4V5L8 9H4M17 9.5l5 5M22 9.5l-5 5'} />
          </button>
          {suena && (
            <input type="range" min={0} max={100} step={5} value={volumen} aria-label={t('sonido.volumen')} aria-valuetext={`${volumen} %`}
              onChange={(e) => { const v = Number(e.target.value); setVolumen(v); sonido.current?.volumen(v); }} />
          )}
        </span>
      )}
    </div>
    </div>
  );
}
