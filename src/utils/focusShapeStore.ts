/** Focus 17/68 : le solide en cours et la pensée gardée, dans ce navigateur (les séances sont dans useFocusStore). */
import type { PolyhedronId } from '@/data/focusPolyhedra';
import type { KeptThought } from '@/utils/focus/focusSession';

export interface FocusShapeData {
    /** Solide choisi */
    selected: PolyhedronId;
    /** shapeId -> faces gravées, dans l'ordre */
    shapes: Record<string, number[]>;
    /** shapeId -> paliers de 17 s déjà tenus sur la face en cours (0 à 3) */
    quarters: Record<string, number>;
    /** shapeId -> nombre de fois où il a été terminé */
    completions: Record<string, number>;
    /** shapeId -> désir dont le symbole apparaît quand il est terminé */
    hearts: Record<string, number>;
    /** Pensée choisie pour plusieurs jours */
    kept: KeptThought | null;
}

const STORAGE_KEY = 'vibes-arc-focus-shapes-v1';

export function loadFocusShapeData(): FocusShapeData {
    let parsed: Record<string, unknown> = {};
    try {
        parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
    } catch {
        // Données illisibles : on repart d'un solide vide
    }
    const shapes = (parsed.shapes ?? {}) as Record<string, number[]>;
    // Avant décembre 2026, seule la date du dernier solide terminé était gardée.
    const finishedAt = (parsed.shapeCompletedAt ?? {}) as Record<string, string | null>;
    const completions = (parsed.completions ??
        Object.fromEntries(Object.entries(finishedAt).filter(([, date]) => date).map(([id]) => [id, 1]))) as Record<string, number>;
    const started = Object.keys(shapes).find((id) => shapes[id]?.length > 0);
    return {
        selected: (parsed.selected ?? started ?? 'tetrahedron') as PolyhedronId,
        shapes,
        quarters: (parsed.quarters ?? {}) as Record<string, number>,
        completions,
        hearts: (parsed.hearts ?? {}) as Record<string, number>,
        kept: (parsed.kept ?? null) as KeptThought | null,
    };
}

export function saveFocusShapeData(data: FocusShapeData): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
        // Stockage plein ou indisponible
    }
}
