// Escena 3D del simulador por pasos. Carga three.js y los modelos solo cuando hace falta (import diferido) y
// dibuja encima los iconos de las opciones del paso, anclados a partes del cuerpo y objetos.
//
// Accesibilidad: la escena es un apoyo visual. Los iconos repiten las opciones de la lista en HTML, que es la que
// usan el teclado y los lectores de pantalla; por eso los iconos van con aria-hidden y fuera del orden de Tab.
// Si no hay WebGL o la escena no carga, el componente no muestra nada y el simulador sigue igual con la lista.
import { useEffect, useRef, useState } from 'react';
import type { CaseId } from '../../engine';
import type { Ancla, Icono as TipoIcono } from '../../sim/tipos';
import type { EstadoEscena } from '../estadoEscena';
import { useT } from '../idioma';
import { MINIATURAS } from '../miniaturas';
import { Icono } from './Iconos';

interface Punto { x: number; y: number; visible: boolean }
type Vista = 'wide' | 'chest' | 'face';
const VISTAS: { v: Vista; clave: string }[] = [
  { v: 'wide', clave: 'escena.vista_general' }, { v: 'chest', clave: 'escena.pecho' }, { v: 'face', clave: 'escena.cara' },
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
  checkPupils(): void;
  anclas(): Record<string, Punto> | null;
  darNaloxona(fijo?: number): void;
  /** Deja de dibujar (al salir del caso); init() vuelve a empezar. */
  pausar(): void;
}
// `?nalox=0.62` en la dirección deja la animación de la naloxona quieta en ese punto (capturas y talleres).
const naloxFija = Number(new URLSearchParams(location.search).get('nalox')) || undefined;

export interface Marca { id: string; ancla: Ancla; icono: TipoIcono; etiqueta: string; onClick: () => void }

interface Props {
  motor: CaseId;
  estado: EstadoEscena;
  marcas: Marca[];
  lugar: string;
  /** Descripción en texto de lo que se ve (para lectores de pantalla). */
  descripcion: string;
  /** Sube cada vez que se revisan las pupilas: acerca la cámara a la cara y abre un párpado. */
  pupilas: number;
  haciendo?: string;
}

/** Separación mínima entre dos iconos, en píxeles (44 px del icono + margen). */
const SEPARA = 52;
/**
 * Si los modelos no terminan de cargar en este tiempo, se quita "Preparando la escena…" y se ve lo que haya
 * (el maniquí y el cuarto de respaldo). Con una conexión muy lenta es mejor eso que esperar sin fin.
 */
const ESPERA_MAXIMA_MS = 12_000;
/** Lo que dura el fundido de salida de "Preparando la escena…" (igual que la transición en arbol.css). */
const FUNDIDO_MS = 400;
const movimientoReducido =() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function Escena3D({ motor, estado, marcas, lugar, descripcion, pupilas, haciendo }: Props) {
  const { t } = useT();
  const lienzo = useRef<HTMLDivElement>(null);
  const api = useRef<Escena | null>(null);
  const botones = useRef(new Map<string, HTMLButtonElement>());
  const marcasRef = useRef(marcas);
  const estadoRef = useRef(estado);
  const [lista, setLista] = useState(false);
  const [fallo, setFallo] = useState(false);
  // Mientras bajan los modelos se tapa la escena (en vez de mostrar el maniquí de cápsulas un momento).
  const [carga, setCarga] = useState<'cargando' | 'saliendo' | 'lista'>('cargando');
  // Cámara escogida con los botones; revisar las pupilas después de eso acerca la cámara a la cara.
  const [camara, setCamara] = useState<{ v: Vista; pupilas: number }>({ v: 'wide', pupilas: 0 });
  const vista = pupilas > camara.pupilas ? 'face' : camara.v;
  useEffect(() => { marcasRef.current = marcas; estadoRef.current = estado; });

  // Carga diferida de la escena (three.js + modelos del caso).
  useEffect(() => {
    let vivo = true;
    let fundido = 0;
    // Se destapa una sola vez: por la espera máxima o cuando terminan los modelos, lo que pase primero.
    let destapada = false;
    const destapar = () => {
      if (!vivo || destapada) return;
      destapada = true;
      clearTimeout(espera);
      setCarga((c) => (c === 'cargando' ? 'saliendo' : c));
      fundido = window.setTimeout(() => { if (vivo) setCarga('lista'); }, movimientoReducido() ? 0 : FUNDIDO_MS);
    };
    const espera = window.setTimeout(destapar, ESPERA_MAXIMA_MS);
    import('../../scene.js').then((m) => {
      if (!vivo || !lienzo.current) return;
      try {
        const escena = m.Scene3D as unknown as Escena;
        const modelos = escena.init(lienzo.current, motor);
        lienzo.current.querySelector('canvas')?.setAttribute('aria-hidden', 'true');
        escena.update(estadoRef.current);
        api.current = escena;
        setLista(true);
        // Un cuadro más, para que el personaje ya esté dibujado en su pose cuando se quite la cortina.
        void modelos.finally(() => requestAnimationFrame(destapar));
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
    if (!lista || pupilas === 0) return;
    api.current?.setView('face');
    api.current?.checkPupils();
  }, [pupilas, lista]);

  // Los iconos siguen a su parte del cuerpo en cada cuadro (sin volver a dibujar React).
  useEffect(() => {
    if (!lista) return;
    let id = 0;
    const paso = () => {
      const a = api.current?.anclas();
      if (a) {
        const ancho = lienzo.current?.clientWidth ?? 0, alto = lienzo.current?.clientHeight ?? 0;
        const puestas: { x: number; y: number }[] = [];
        for (const m of marcasRef.current) {
          const el = botones.current.get(m.id), p = a[m.ancla];
          if (!el || !p) continue;
          // Dos opciones en el mismo sitio (o en sitios que la cámara junta, como ojos y boca): una al lado de la otra.
          let x = p.x, y = p.y;
          for (let n = 0; n < 6 && puestas.some((q) => Math.abs(q.x - x) < SEPARA && Math.abs(q.y - y) < SEPARA); n++) x += SEPARA;
          if (ancho && x > ancho - 26) { x = p.x; y += SEPARA; }
          x = Math.min(Math.max(x, 26), Math.max(26, ancho - 26));
          y = Math.min(Math.max(y, 26), Math.max(26, alto - 26));
          puestas.push({ x, y });
          el.style.transform = `translate(${Math.round(x - 22)}px, ${Math.round(y - 22)}px)`;
          el.style.visibility = p.visible ? 'visible' : 'hidden';
        }
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [lista]);

  // Pantalla completa de toda la simulación (la escena y las opciones). El iPhone no la ofrece: ahí no sale el botón.
  const marco = useRef<HTMLDivElement>(null);
  const [completa, setCompleta] = useState(false);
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
  const ver = (v: Vista) => { api.current?.setView(v); setCamara({ v, pupilas }); };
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
      {lista && carga === 'lista' && marcas.map((m) => (
        <button
          key={m.id} type="button" className="marca" aria-hidden="true" tabIndex={-1} data-etiqueta={m.etiqueta}
          ref={(el) => { if (el) botones.current.set(m.id, el); else botones.current.delete(m.id); }}
          onClick={m.onClick}
        >
          <Icono tipo={m.icono} />
        </button>
      ))}
    </div>
    {/* Debajo de la escena, no encima: en el teléfono tapaban el kit de naloxona. */}
    <div className="camaras" role="group" aria-label={t('escena.camara')}>
      {VISTAS.map(({ v, clave }) => (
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
    </div>
    </div>
  );
}
