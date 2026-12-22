// ============================================================
// Symbole & émotion — un symbole simple par désir, associé à un état émotionnel.
//
// Principe (Joe Dispenza, méditation « Tuning In to New Potentials ») : le symbole
// représente le désir ; on le présente au moment où l'émotion monte, jusqu'à ce que
// le symbole seul la rappelle.
// ============================================================

export type SymbolShape =
    | 'cercle' | 'triangle' | 'etoile' | 'spirale' | 'infini' | 'coeur'
    | 'soleil' | 'montagne' | 'arbre' | 'maison' | 'eclair' | 'fleche';

export type SymbolGlyphData =
    | { kind: 'letter'; letter: string }
    | { kind: 'shape'; shape: SymbolShape }
    /** Traits en coordonnées 0–100, à plat : [x1, y1, x2, y2, …] */
    | { kind: 'drawing'; strokes: number[][] };

export type SymbolColor = 'violet' | 'or' | 'emeraude' | 'azur' | 'rose';

export interface DesireSymbol {
    id: string;
    desireId: number;
    glyph: SymbolGlyphData;
    color: SymbolColor;
    /** Ce que je veux, précisément (une condition par ligne) */
    intentions: string[];
    /** Les émotions que je vivrai quand ce sera là */
    emotions: string[];
    /** Souvenir ou scène qui fait monter l'émotion */
    memory: string;
    /** ISO */
    createdAt: string;
    updatedAt: string;
    /** Suppression douce : sans elle, un autre appareil renverrait le symbole */
    deletedAt: string | null;
}

/** association : séance complète · recall : le symbole seul, quelques secondes */
export type SymbolSessionMode = 'association' | 'recall';

export interface SymbolSession {
    id: string;
    symbolId: string;
    desireId: number;
    mode: SymbolSessionMode;
    /** Nombre de couplages émotion → symbole (0 pour un rappel) */
    cycles: number;
    /** Émotion ressentie avant de commencer, 0–10 (association seulement) */
    before: number | null;
    /** Émotion venue à la vue du symbole seul, 0–10 */
    alone: number;
    note: string;
    /** ISO */
    endedAt: string;
}
