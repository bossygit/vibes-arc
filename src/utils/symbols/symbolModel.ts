/**
 * Symbole & émotion — modèle pur (sans DOM ni réseau) : catalogue, déroulé d'une
 * séance, force du lien, fusion local/cloud et conversion des lignes Supabase.
 * Tests : npm run test:symbols
 */
import type {
    DesireSymbol,
    SymbolColor,
    SymbolGlyphData,
    SymbolSession,
    SymbolSessionMode,
    SymbolShape,
} from '@/types/desireSymbol';

// ── Catalogue ─────────────────────────────────────────────────────────────────

/** Formes en traits, dans un carré de 100 × 100. */
export const SYMBOL_SHAPES: { key: SymbolShape; label: string; path: string }[] = [
    { key: 'cercle', label: 'Cercle', path: 'M50 14A36 36 0 1 1 49.9 14Z' },
    { key: 'triangle', label: 'Triangle', path: 'M50 14L88 82H12Z' },
    { key: 'etoile', label: 'Étoile', path: 'M50 10L60 38L90 38.5L66 56.5L75 85L50 68L25 85L34 56.5L10 38.5L40 38Z' },
    { key: 'spirale', label: 'Spirale', path: 'M50 50C50 45 58 45 58 52C58 61 42 62 41 50C40 36 62 33 67 48C73 68 45 80 31 64C16 45 32 18 56 19C80 20 92 46 82 68' },
    { key: 'infini', label: 'Infini', path: 'M50 50C40 34 30 28 22 31C8 36 8 64 22 69C30 72 40 66 50 50C60 34 70 28 78 31C92 36 92 64 78 69C70 72 60 66 50 50Z' },
    { key: 'coeur', label: 'Cœur', path: 'M50 86C20 64 10 48 12 34C15 14 42 12 50 32C58 12 85 14 88 34C90 48 80 64 50 86Z' },
    { key: 'soleil', label: 'Soleil', path: 'M50 32A18 18 0 1 1 49.9 32ZM50 8V20M50 80V92M8 50H20M80 50H92M20.3 20.3L28.8 28.8M71.2 71.2L79.7 79.7M79.7 20.3L71.2 28.8M28.8 71.2L20.3 79.7' },
    { key: 'montagne', label: 'Montagne', path: 'M8 82L38 28L56 58L66 42L92 82ZM29 44L38 50L47 43' },
    { key: 'arbre', label: 'Arbre', path: 'M50 90V46M50 66L34 52M50 58L66 46M50 10C24 10 14 32 24 46C30 58 42 54 50 46C58 54 70 58 76 46C86 32 76 10 50 10Z' },
    { key: 'maison', label: 'Maison', path: 'M12 48L50 14L88 48M22 40V84H78V40M42 84V60H58V84' },
    { key: 'eclair', label: 'Éclair', path: 'M58 8L22 56H46L40 92L78 42H53Z' },
    { key: 'fleche', label: 'Élan', path: 'M50 90V14M24 40L50 14L76 40' },
];

export const SYMBOL_COLORS: { key: SymbolColor; label: string; /** sur fond clair */ ink: string; /** sur fond sombre */ glow: string }[] = [
    { key: 'violet', label: 'Violet', ink: '#6d28d9', glow: '#c4b5fd' },
    { key: 'or', label: 'Or', ink: '#b45309', glow: '#fcd34d' },
    { key: 'emeraude', label: 'Émeraude', ink: '#047857', glow: '#6ee7b7' },
    { key: 'azur', label: 'Azur', ink: '#0369a1', glow: '#7dd3fc' },
    { key: 'rose', label: 'Rose', ink: '#be185d', glow: '#f9a8d4' },
];

export const ELEVATED_EMOTIONS = [
    'Gratitude', 'Joie', 'Liberté', 'Amour', 'Paix', 'Confiance',
    'Émerveillement', 'Inspiration', 'Puissance', 'Plénitude', 'Enthousiasme', 'Soulagement',
];

export const MAX_INTENTIONS = 5;
export const MAX_EMOTIONS = 3;
export const MAX_DRAWING_POINTS = 1500;

export function colorOf(key: SymbolColor) {
    return SYMBOL_COLORS.find((c) => c.key === key) ?? SYMBOL_COLORS[0];
}

const STOP_WORDS = new Set([
    'a', 'au', 'aux', 'avec', 'avoir', 'ce', 'ces', 'd', 'dans', 'de', 'des', 'du', 'en', 'et', 'etre', 'faire',
    'je', 'l', 'la', 'le', 'les', 'ma', 'mes', 'mon', 'par', 'pour', 'sa', 'ses', 'son', 'sur', 'un', 'une', 'veux',
]);

/** Première lettre du mot qui porte le désir : « Être en paix avec mon passé » → P. */
export function suggestLetter(title: string): string {
    const words = title
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .split(/[^\p{L}]+/u)
        .filter(Boolean);
    const main = words.find((w) => !STOP_WORDS.has(w.toLowerCase())) ?? words[0];
    return main ? main[0].toUpperCase() : 'A';
}

/** Le symbole est-il le même ? (la couleur ne compte pas : la forme porte l'association) */
export function sameGlyph(a: SymbolGlyphData, b: SymbolGlyphData): boolean {
    if (a.kind === 'letter' && b.kind === 'letter') return a.letter === b.letter;
    if (a.kind === 'shape' && b.kind === 'shape') return a.shape === b.shape;
    if (a.kind === 'drawing' && b.kind === 'drawing') return JSON.stringify(a.strokes) === JSON.stringify(b.strokes);
    return false;
}

/** Cercle ondulé fermé : le « champ » dessiné autour du symbole. */
export function wavyRing(radius: number, amplitude: number, waves: number, center = 100): string {
    const steps = waves * 12;
    let d = '';
    for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const r = radius + amplitude * Math.sin(waves * angle);
        d += `${i === 0 ? 'M' : 'L'}${(center + r * Math.cos(angle)).toFixed(2)} ${(center + r * Math.sin(angle)).toFixed(2)}`;
    }
    return `${d}Z`;
}

/** Les deux lignes du champ, dans le carré de 200 × 200 du symbole. */
export const FIELD_RINGS = [
    { path: wavyRing(70, 3.5, 14), width: 1.6, opacity: 0.75 },
    { path: wavyRing(88, 4.5, 18), width: 1.2, opacity: 0.45 },
];

/** Un trait du dessin au doigt, en chemin SVG. */
export function strokePath(points: number[]): string {
    let d = '';
    for (let i = 0; i < points.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${points[i]} ${points[i + 1]}`;
    // Un simple point reste visible grâce aux extrémités arrondies.
    return points.length === 2 ? `${d}L${points[0]} ${points[1]}` : d;
}

// ── Déroulé d'une séance ──────────────────────────────────────────────────────

/**
 * arrive : se poser · feel : faire monter l'émotion · see : le symbole apparaît au sommet ·
 * inner : yeux fermés, le revoir · reset : relâcher · alone : le symbole seul, sans aide.
 */
export type SymbolPhase = 'arrive' | 'feel' | 'see' | 'inner' | 'reset' | 'alone';

export interface TimelineStep {
    phase: SymbolPhase;
    /** 1..n pour feel / see / inner, 0 sinon */
    cycle: number;
    startMs: number;
    ms: number;
}

const PHASE_SECONDS: Record<SymbolPhase, number> = { arrive: 20, feel: 25, see: 15, inner: 20, reset: 15, alone: 15 };

export function buildTimeline(mode: SymbolSessionMode, cycles: number): TimelineStep[] {
    const order: [SymbolPhase, number][] = [];
    if (mode === 'association') {
        order.push(['arrive', 0]);
        for (let c = 1; c <= cycles; c++) order.push(['feel', c], ['see', c], ['inner', c]);
        // Sans cette coupure, la note finale mesurerait l'émotion encore présente, pas le symbole.
        order.push(['reset', 0]);
    }
    order.push(['alone', 0]);
    let startMs = 0;
    return order.map(([phase, cycle]) => {
        const step = { phase, cycle, startMs, ms: PHASE_SECONDS[phase] * 1000 };
        startMs += step.ms;
        return step;
    });
}

export function timelineDuration(steps: TimelineStep[]): number {
    const last = steps[steps.length - 1];
    return last ? last.startMs + last.ms : 0;
}

/** Index de l'étape en cours ; -1 quand la séance est finie. */
export function stepIndexAt(steps: TimelineStep[], elapsedMs: number): number {
    return steps.findIndex((s) => elapsedMs < s.startMs + s.ms);
}

// ── Force du lien ─────────────────────────────────────────────────────────────

export type LinkState = 'new' | 'building' | 'anchored';

export interface LinkStats {
    associations: number;
    recalls: number;
    /** Moyenne des 3 dernières notes « symbole seul » */
    strength: number | null;
    /** Écart avec les 3 premières notes (à partir de 6 séances) */
    change: number | null;
    /** Jours différents de pratique */
    days: number;
    state: LinkState;
}

export const ANCHORED_STRENGTH = 7;
export const ANCHORED_DAYS = 5;

const mean = (values: number[]) => Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10;

function localDay(iso: string): string {
    const d = new Date(iso);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function sessionsOf(symbolId: string, sessions: SymbolSession[]): SymbolSession[] {
    return sessions
        .filter((s) => s.symbolId === symbolId)
        .sort((a, b) => Date.parse(a.endedAt) - Date.parse(b.endedAt));
}

export function linkStats(symbolId: string, sessions: SymbolSession[]): LinkStats {
    const own = sessionsOf(symbolId, sessions);
    const notes = own.map((s) => s.alone);
    const strength = notes.length > 0 ? mean(notes.slice(-3)) : null;
    const days = new Set(own.map((s) => localDay(s.endedAt))).size;
    const anchored = strength !== null && strength >= ANCHORED_STRENGTH && days >= ANCHORED_DAYS;
    return {
        associations: own.filter((s) => s.mode === 'association').length,
        recalls: own.filter((s) => s.mode === 'recall').length,
        strength,
        change: notes.length >= 6 ? Math.round((mean(notes.slice(-3)) - mean(notes.slice(0, 3))) * 10) / 10 : null,
        days,
        state: own.length === 0 ? 'new' : anchored ? 'anchored' : 'building',
    };
}

/** Symbole en vigueur d'un désir (le plus récent non supprimé). */
export function symbolForDesire(desireId: number, symbols: DesireSymbol[]): DesireSymbol | null {
    return symbols
        .filter((s) => s.desireId === desireId && !s.deletedAt)
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] ?? null;
}

// ── Fusion local / cloud ──────────────────────────────────────────────────────

/** Par identifiant, la version la plus récente gagne. */
export function mergeSymbols(a: DesireSymbol[], b: DesireSymbol[]): DesireSymbol[] {
    const byId = new Map<string, DesireSymbol>();
    for (const s of [...a, ...b]) {
        const known = byId.get(s.id);
        if (!known || Date.parse(s.updatedAt) > Date.parse(known.updatedAt)) byId.set(s.id, s);
    }
    return [...byId.values()];
}

/** Une séance ne change jamais : même identifiant = même séance. */
export function mergeSymbolSessions(a: SymbolSession[], b: SymbolSession[]): SymbolSession[] {
    return [...new Map([...a, ...b].map((s) => [s.id, s])).values()]
        .sort((x, y) => Date.parse(x.endedAt) - Date.parse(y.endedAt));
}

// ── Lecture défensive + lignes Supabase ───────────────────────────────────────

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const isScore = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 10;

export function parseGlyph(value: unknown): SymbolGlyphData | null {
    if (!isRecord(value)) return null;
    if (value.kind === 'letter' && typeof value.letter === 'string' && value.letter) {
        return { kind: 'letter', letter: value.letter };
    }
    if (value.kind === 'shape' && SYMBOL_SHAPES.some((s) => s.key === value.shape)) {
        return { kind: 'shape', shape: value.shape as SymbolShape };
    }
    if (value.kind === 'drawing' && Array.isArray(value.strokes)) {
        const strokes = value.strokes.filter(
            (s): s is number[] => Array.isArray(s) && s.length >= 2 && s.length % 2 === 0 && s.every((n) => Number.isFinite(n)),
        );
        return strokes.length > 0 ? { kind: 'drawing', strokes } : null;
    }
    return null;
}

export function symbolToRow(s: DesireSymbol): Record<string, unknown> {
    return {
        id: s.id, desire_id: s.desireId, glyph: s.glyph, color: s.color, intentions: s.intentions,
        emotions: s.emotions, memory: s.memory, created_at: s.createdAt, updated_at: s.updatedAt, deleted_at: s.deletedAt,
    };
}

export function rowToSymbol(row: Record<string, unknown>): DesireSymbol | null {
    const glyph = parseGlyph(row.glyph);
    if (!glyph || typeof row.id !== 'string' || typeof row.desire_id !== 'number') return null;
    if (!isDate(row.created_at) || !isDate(row.updated_at)) return null;
    return {
        id: row.id,
        desireId: row.desire_id,
        glyph,
        color: colorOf(row.color as SymbolColor).key,
        intentions: texts(row.intentions),
        emotions: texts(row.emotions),
        memory: typeof row.memory === 'string' ? row.memory : '',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        deletedAt: isDate(row.deleted_at) ? row.deleted_at : null,
    };
}

export function sessionToRow(s: SymbolSession): Record<string, unknown> {
    return {
        id: s.id, symbol_id: s.symbolId, desire_id: s.desireId, mode: s.mode, cycles: s.cycles,
        before_score: s.before, alone_score: s.alone, note: s.note, ended_at: s.endedAt,
    };
}

export function rowToSession(row: Record<string, unknown>): SymbolSession | null {
    if (typeof row.id !== 'string' || typeof row.symbol_id !== 'string' || typeof row.desire_id !== 'number') return null;
    if (row.mode !== 'association' && row.mode !== 'recall') return null;
    if (!isScore(row.alone_score) || !isDate(row.ended_at)) return null;
    return {
        id: row.id,
        symbolId: row.symbol_id,
        desireId: row.desire_id,
        mode: row.mode,
        cycles: typeof row.cycles === 'number' ? row.cycles : 0,
        before: isScore(row.before_score) ? row.before_score : null,
        alone: row.alone_score,
        note: typeof row.note === 'string' ? row.note : '',
        endedAt: row.ended_at,
    };
}
