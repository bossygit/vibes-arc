/**
 * Focus 17/68 — modèle pur (sans DOM ni réseau).
 *
 * La règle : écrire quelque chose de positif, 17 ou 68 secondes, sans s'arrêter.
 * S'arrêter termine l'élan : on garde les paliers tenus d'affilée, ou on repart de zéro. Le texte reste.
 */
import { todayLocalISO } from '@/utils/dateUtils';

export const TIERS = [17, 34, 51, 68] as const;
export const FULL_SECONDS = 68;

/** Les deux objectifs possibles, en secondes. */
export type FocusGoal = 17 | 68;

/** Sans nouvelle lettre : on prévient, puis l'élan est rompu. */
export const NUDGE_MS = 1500;
export const BREAK_MS = 3000;

export interface FocusSession {
    id: string;
    startedAt: string;
    thought: string;
    seconds: number;
    /** Paliers tenus, de 0 à 4 (nom historique, lu aussi par « Preuves complémentaires ») */
    milestoneReached: number;
    text: string;
    /** Échelle émotionnelle 1 (joie) à 22 (peur), comme dans « Fréquence » */
    before: number | null;
    after: number | null;
}

export function tierFor(seconds: number): number {
    return TIERS.filter((t) => seconds >= t).length;
}

/** Ce qui compte quand on s'arrête : le dernier palier tenu d'affilée. */
export function heldSeconds(seconds: number): number {
    const tier = tierFor(seconds);
    return tier === 0 ? 0 : TIERS[tier - 1];
}

// ── Échelle émotionnelle ────────────────────────────────────────────────

export interface FeelingLevel {
    score: number;
    label: string;
}

/** Dix repères de l'échelle à 22 niveaux, du plus lourd au plus léger. */
export const FEELINGS: FeelingLevel[] = [
    { score: 22, label: 'Peur' },
    { score: 17, label: 'Colère' },
    { score: 14, label: 'Inquiétude' },
    { score: 13, label: 'Doute' },
    { score: 10, label: 'Frustration' },
    { score: 7, label: 'Calme' },
    { score: 6, label: 'Espoir' },
    { score: 5, label: 'Optimisme' },
    { score: 3, label: 'Enthousiasme' },
    { score: 1, label: 'Joie' },
];

export function feelingLabel(score: number | null): string | null {
    if (score === null) return null;
    return FEELINGS.reduce((best, f) => (Math.abs(f.score - score) < Math.abs(best.score - score) ? f : best)).label;
}

function stepIndex(score: number): number {
    return FEELINGS.findIndex((f) => f.label === feelingLabel(score));
}

/** Nombre de crans gagnés (positif = plus léger) sur les dix repères, ou null si une note manque. */
export function stepsUp(session: Pick<FocusSession, 'before' | 'after'>): number | null {
    if (session.before === null || session.after === null) return null;
    return stepIndex(session.after) - stepIndex(session.before);
}

// ── Pensées proposées ───────────────────────────────────────────────────

/** Plus on est bas, plus la pensée proposée est large et douce : elle doit rester crédible. */
export function suggestedThoughts(score: number | null): string[] {
    if (score !== null && score >= 14) {
        return [
            'Là, maintenant, je respire et ça suffit.',
            'Ce que je ressens va passer, comme les autres fois.',
            'Je n’ai pas besoin de tout régler aujourd’hui.',
        ];
    }
    if (score === null || score >= 10) {
        return [
            'Je peux avancer d’un petit pas.',
            'Il y a déjà des choses qui marchent dans ma vie.',
            'J’apprends, et ça se voit un peu plus chaque semaine.',
        ];
    }
    return [
        'J’aime la personne que je deviens.',
        'De bonnes choses viennent vers moi, et je les laisse venir.',
        'Je peux réussir et rester bien.',
    ];
}

/**
 * Sujets neutres et agréables : Abraham conseille de s'entraîner sur ce qui n'a pas d'enjeu,
 * parce qu'aucune habitude de doute n'y est attachée.
 */
const EASY_SUBJECTS = [
    'Une plume', 'La mer', 'Un papillon', 'Le ciel du matin', 'Un verre bleu', 'Une mangue bien mûre',
    'Le bruit de la pluie', 'Un rire d’enfant', 'Une chanson que j’aime', 'L’ombre d’un grand arbre', 'Le lever du soleil', 'Des draps propres',
];

/** Trois sujets faciles par jour, à tour de rôle. */
export function easySubjects(now: Date = new Date()): string[] {
    const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
    return [0, 1, 2].map((i) => EASY_SUBJECTS[(day * 3 + i) % EASY_SUBJECTS.length]);
}

/** Débuts de phrase, pour relancer l'écriture quand les mots manquent. */
export const SENTENCE_STARTERS = [
    'J’aime que…',
    'Ça me fait du bien de penser que…',
    'Je me souviens d’un moment où…',
    'Ce serait agréable si…',
    'Je suis reconnaissant pour…',
];

// ── Contradictions ──────────────────────────────────────────────────────

const DOUBTS = [
    'mais', 'sauf que', 'pourtant', 'malheureusement', 'c\'est impossible', 'c\'est trop dur', 'c\'est trop difficile',
    'je n\'y arrive pas', 'j\'y arrive pas', 'je n\'arrive pas', 'j\'arrive pas', 'je n\'y arriverai pas', 'je n\'y arriverai jamais',
    'je ne peux pas', 'je peux pas', 'je ne mérite pas', 'je mérite pas', 'j\'ai peur',
];

// Mot entier et déjà suivi d'autre chose : « mais » ne doit pas réagir pendant qu'on écrit « maison ».
const DOUBT_PATTERN = new RegExp(`(?:^|[^\\p{L}])(${[...DOUBTS].sort((a, b) => b.length - a.length).join('|')})(?=[^\\p{L}])`, 'gu');

/** Les mots qui contredisent la pensée (« je veux ça, mais… »), dans l'ordre du texte. */
export function findDoubts(text: string): string[] {
    const plain = text.toLocaleLowerCase('fr').replace(/[’ʼ]/g, '\'').replace(/\s+/g, ' ');
    return [...plain.matchAll(DOUBT_PATTERN)].map((m) => m[1].replace(/'/g, '’'));
}

// ── Pensée gardée plusieurs jours ───────────────────────────────────────

export interface KeptThought {
    thought: string;
    /** Jour local où elle a été choisie, AAAA-MM-JJ */
    since: string;
}

const sameThought = (a: string, b: string) => a.trim().toLocaleLowerCase('fr') === b.trim().toLocaleLowerCase('fr');

/** Nombre de jours différents où la pensée gardée a été tenue, depuis qu'elle a été choisie. */
export function daysHeld(sessions: FocusSession[], kept: KeptThought): number {
    return new Set(
        sessions
            .filter((s) => s.milestoneReached > 0 && sameThought(s.thought, kept.thought) && localDay(s.startedAt) >= kept.since)
            .map((s) => localDay(s.startedAt)),
    ).size;
}

// ── Solide : quatre paliers de 17 s remplissent une face ────────────────

export interface EngraveResult {
    faces: number[];
    quarters: number;
    completed: boolean;
}

/**
 * Ajoute les paliers tenus au solide. Un solide déjà complet recommence à vide,
 * et les paliers en trop passent au solide suivant.
 */
export function engrave(faces: number[], quarters: number, tiers: number, faceCount: number): EngraveResult {
    let filled = faces.length >= faceCount ? [] : [...faces];
    let rest = quarters + tiers;
    let completed = false;
    while (rest >= 4 && !completed) {
        rest -= 4;
        for (let i = 0; i < faceCount; i++) {
            if (!filled.includes(i)) {
                filled = [...filled, i];
                break;
            }
        }
        completed = filled.length >= faceCount;
    }
    return { faces: filled, quarters: rest, completed };
}

// ── Lignes Supabase (table focus_holds) ─────────────────────────────────

type Row = Record<string, unknown>;

const level = (v: unknown): number | null => {
    const n = Number(v);
    return v !== null && v !== undefined && Number.isFinite(n) && n >= 1 && n <= 22 ? n : null;
};

/** Colonnes d'origine, présentes avant la migration 20261227_focus_feelings. */
export function sessionToBaseRow(s: FocusSession): Row {
    return {
        id: s.id,
        intention_label: s.thought || null,
        started_at: s.startedAt,
        duration_seconds: s.seconds,
        milestone_reached: s.milestoneReached,
    };
}

export function sessionToRow(s: FocusSession): Row {
    return { ...sessionToBaseRow(s), written_text: s.text || null, before_level: s.before, after_level: s.after };
}

export function rowToSession(row: Row): FocusSession | null {
    if (typeof row.id !== 'string' || typeof row.started_at !== 'string') return null;
    const seconds = Number(row.duration_seconds) || 0;
    return {
        id: row.id,
        startedAt: row.started_at,
        thought: typeof row.intention_label === 'string' ? row.intention_label.trim() : '',
        seconds,
        milestoneReached: Number(row.milestone_reached) || tierFor(seconds),
        text: typeof row.written_text === 'string' ? row.written_text : '',
        before: level(row.before_level),
        after: level(row.after_level),
    };
}

const detailCount = (s: FocusSession): number =>
    Number(s.text !== '') + Number(s.before !== null) + Number(s.after !== null);

/** Fusion par identifiant : la version la plus complète gagne. De la plus récente à la plus ancienne. */
export function mergeSessions(a: FocusSession[], b: FocusSession[]): FocusSession[] {
    const byId = new Map<string, FocusSession>();
    for (const s of [...a, ...b]) {
        const known = byId.get(s.id);
        if (!known || detailCount(s) > detailCount(known)) byId.set(s.id, s);
    }
    return [...byId.values()].sort((x, y) => Date.parse(y.startedAt) - Date.parse(x.startedAt));
}

/** Ce que Supabase n'a pas encore, ou a en moins complet. */
export function sessionsToPush(local: FocusSession[], remote: FocusSession[], withDetails: boolean): FocusSession[] {
    const known = new Map(remote.map((s) => [s.id, s]));
    return local.filter((s) => {
        const there = known.get(s.id);
        if (!there) return true;
        const corrected = s.after !== null && s.after !== there.after;
        return withDetails && (corrected || detailCount(s) > detailCount(there));
    });
}

// ── Bilan ───────────────────────────────────────────────────────────────

export interface ThoughtSummary {
    thought: string;
    sessions: number;
    averageSteps: number;
}

export interface FocusSummary {
    /** Séances d'au moins un palier */
    total: number;
    week: { sessions: number; seconds: number };
    rated: { sessions: number; lifted: number; averageSteps: number };
    /** 28 jours, du plus ancien à aujourd'hui */
    days: { date: string; tiers: number }[];
    activeDays: number;
    /** Pensées qui ont fait monter, meilleure d'abord */
    lifting: ThoughtSummary[];
    /** Dernières pensées tenues, sans doublon */
    recent: string[];
}

export function localDay(iso: string): string {
    return todayLocalISO(new Date(iso));
}

export function summarize(sessions: FocusSession[], now: Date = new Date()): FocusSummary {
    const held = sessions.filter((s) => s.milestoneReached > 0);
    const dayAt = (back: number) => todayLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back));

    const weekStart = dayAt(6);
    const week = held.filter((s) => localDay(s.startedAt) >= weekStart);

    const tiersByDay = new Map<string, number>();
    for (const s of held) {
        const d = localDay(s.startedAt);
        tiersByDay.set(d, (tiersByDay.get(d) ?? 0) + s.milestoneReached);
    }
    const days = Array.from({ length: 28 }, (_, i) => {
        const date = dayAt(27 - i);
        return { date, tiers: tiersByDay.get(date) ?? 0 };
    });

    const steps = held.map((s) => ({ s, up: stepsUp(s) })).filter((x): x is { s: FocusSession; up: number } => x.up !== null);
    const average = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

    const byThought = new Map<string, { thought: string; ups: number[] }>();
    for (const { s, up } of steps) {
        if (!s.thought) continue;
        const key = s.thought.toLocaleLowerCase('fr');
        const entry = byThought.get(key) ?? { thought: s.thought, ups: [] };
        entry.ups.push(up);
        byThought.set(key, entry);
    }

    const recent: string[] = [];
    for (const s of [...held].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))) {
        if (s.thought && !recent.some((t) => t.toLocaleLowerCase('fr') === s.thought.toLocaleLowerCase('fr'))) recent.push(s.thought);
        if (recent.length === 4) break;
    }

    return {
        total: held.length,
        week: { sessions: week.length, seconds: week.reduce((sum, s) => sum + s.seconds, 0) },
        rated: { sessions: steps.length, lifted: steps.filter((x) => x.up > 0).length, averageSteps: average(steps.map((x) => x.up)) },
        days,
        activeDays: days.filter((d) => d.tiers > 0).length,
        lifting: [...byThought.values()]
            .map(({ thought, ups }) => ({ thought, sessions: ups.length, averageSteps: average(ups) }))
            .filter((t) => t.averageSteps > 0)
            .sort((a, b) => b.averageSteps - a.averageSteps || b.sessions - a.sessions)
            .slice(0, 3),
        recent,
    };
}

/** Désir dont le symbole habite le solide : celui qu'on a choisi, sinon celui dont le titre est le sujet écrit. */
export function heartDesireId(chosen: number | undefined, thought: string, desires: { id: number; title: string }[]): number | null {
    if (desires.some((d) => d.id === chosen)) return chosen!;
    const subject = thought.trim().toLowerCase();
    return desires.find((d) => d.title.trim().toLowerCase() === subject)?.id ?? null;
}
