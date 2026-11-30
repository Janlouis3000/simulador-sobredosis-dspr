// Valores que pone el build (define de Vite).
interface ImportMetaEnv {
  /** Dirección del simulador clásico desde el árbol. Solo el build web la define (clasico.html); si no, ./index.html. */
  readonly VITE_CLASICO?: string;
}
