// Qué árbol usa cada caso. El v2 (prueba vertical de la fase 2) solo lo usa el caso 1 por ahora; los demás siguen
// con el v1 hasta que el equipo apruebe la prueba. El intérprete es el mismo para los dos.
import type { CaseDefinition, DecisionTree } from '../tipos';
import { ARBOL } from './arbol';
import { ARBOL_V2 } from './arbolV2';

export const ARBOLES: Record<'v1' | 'v2', DecisionTree> = { v1: ARBOL, v2: ARBOL_V2 };

export function arbolDe(caso: Pick<CaseDefinition, 'arbol'>): DecisionTree {
  return ARBOLES[caso.arbol ?? 'v1'];
}
