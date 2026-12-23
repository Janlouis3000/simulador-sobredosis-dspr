// Tiempo real para completar un caso, desde "Comenzar". Lo fijó la persona a cargo (de 10 a 15 minutos; se puede terminar
// antes). `?minutos=10` en la dirección lo cambia (talleres y pruebas).
const pedido = Number(new URLSearchParams(location.search).get('minutos'));
export const MINUTOS = pedido > 0 && pedido <= 60 ? pedido : 15;
/** Lo que se añade si el tiempo se acaba. */
export const MINUTOS_EXTRA = 5;
/** Segundos restantes en los que se avisa a los lectores de pantalla. */
export const AVISOS_S = [60, 300];
/** Los números del temporizador para los textos ({minutos}, {extra}). */
export const VARS_TIEMPO = { minutos: MINUTOS, extra: MINUTOS_EXTRA };
