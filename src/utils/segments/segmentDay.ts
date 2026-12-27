/**
 * Segment Intending — modèle pur (sans DOM ni réseau).
 *
 * Avant un moment de la journée, on décide comment on veut le vivre, en une phrase.
 * La journée habituelle est une courte liste de moments ; le prochain est mis en avant.
 */
import type { SegmentIntendingEntry } from '@/types';
import { todayLocalISO } from '@/utils/dateUtils';

/** Au-dessus de ce niveau (accablement), une intention sonne creux : on s'allège d'abord. */
export const HEAVY_ABOVE = 11;

// ── Ma journée ──────────────────────────────────────────────────────────

export interface DaySegment {
    /** Clé prédéfinie, ou « custom » */
    key: string;
    label: string;
    /** Heure habituelle, HH:MM */
    time: string;
}

export const MAX_SEGMENTS = 5;

/** Heures habituelles proposées pour chaque moment prédéfini. */
export const USUAL_TIMES: Record<string, string> = {
    wake: '06:00', morning_prep: '06:30', breakfast: '07:15', commute: '07:45', work_arrival: '08:30', deep_work: '10:00',
    meeting: '11:00', phone_call: '14:00', money: '15:00', return_home: '17:30', evening: '19:00', sleep: '22:00',
};

export const DEFAULT_DAY: DaySegment[] = [
    { key: 'wake', label: 'Réveil au lit', time: '06:00' },
    { key: 'work_arrival', label: 'Arrivée au travail', time: '08:30' },
    { key: 'return_home', label: 'Retour à la maison', time: '17:30' },
    { key: 'sleep', label: 'Coucher / Sommeil', time: '22:00' },
];

export function sameSegment(a: Pick<DaySegment, 'key' | 'label'>, b: Pick<DaySegment, 'key' | 'label'>): boolean {
    return a.key === b.key && (a.key !== 'custom' || a.label.trim().toLocaleLowerCase('fr') === b.label.trim().toLocaleLowerCase('fr'));
}

export function sortDay(day: DaySegment[]): DaySegment[] {
    return [...day].sort((a, b) => a.time.localeCompare(b.time));
}

const minutes = (time: string): number => {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
};

export interface DayRow {
    segment: DaySegment;
    /** Dernière intention posée aujourd'hui pour ce moment */
    entry: SegmentIntendingEntry | null;
}

export interface DayView {
    rows: DayRow[];
    /** Intentions du jour posées sur un moment hors de la liste */
    extras: SegmentIntendingEntry[];
    /** Prochain moment à préparer, ou null quand la journée est posée */
    next: DaySegment | null;
}

export function entryDay(entry: SegmentIntendingEntry): string {
    return todayLocalISO(new Date(entry.createdAt));
}

/** Un moment commencé depuis moins d'une heure peut encore être préparé ; les plus anciens sont laissés. */
export function viewDay(day: DaySegment[], entries: SegmentIntendingEntry[], now: Date = new Date()): DayView {
    const today = todayLocalISO(now);
    const todays = entries.filter((e) => entryDay(e) === today).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const as = (e: SegmentIntendingEntry) => ({ key: e.segmentKey, label: e.segmentLabel });

    const rows = sortDay(day).map((segment) => ({ segment, entry: todays.find((e) => sameSegment(segment, as(e))) ?? null }));
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return {
        rows,
        extras: todays.filter((e) => !day.some((s) => sameSegment(s, as(e)))),
        next: rows.find((r) => !r.entry && minutes(r.segment.time) >= nowMinutes - 60)?.segment ?? null,
    };
}

// ── L'intention ─────────────────────────────────────────────────────────

export const WANTED_FEELINGS = ['calme', 'confiance', 'légèreté', 'clarté', 'joie', 'gratitude', 'patience', 'énergie'] as const;
export type WantedFeeling = (typeof WANTED_FEELINGS)[number];

/** Une phrase de départ, au présent, que l'on ajuste avec ses mots. */
export function draftIntention(key: string, feeling: WantedFeeling): string {
    const openings: Record<string, string> = {
        wake: `Je commence cette journée avec ${feeling}.`,
        morning_prep: `Je me prépare avec ${feeling}.`,
        breakfast: `Je savoure ce repas avec ${feeling}.`,
        phone_call: `J’écoute et je parle avec ${feeling}.`,
        commute: `Je fais ce trajet avec ${feeling}, et j’arrive bien.`,
        work_arrival: `J’arrive au travail avec ${feeling}.`,
        deep_work: `Je travaille avec ${feeling}, une chose à la fois.`,
        meeting: `J’entre dans cette réunion avec ${feeling}.`,
        money: `Je parle d’argent avec ${feeling}.`,
        return_home: `Je rentre chez moi avec ${feeling}.`,
        evening: `Je passe cette soirée avec ${feeling}.`,
        sleep: `Je termine cette journée avec ${feeling}, et je laisse le reste à demain.`,
    };
    return openings[key] ?? `Je vis ce moment avec ${feeling}.`;
}

// ── Le retour, en un geste ──────────────────────────────────────────────

export const OUTCOMES = ['Mieux que prévu', 'Comme voulu', 'Autrement'] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** Le résultat est gardé en texte, lisible aussi par l'IA et l'app iOS : « Autrement : j'étais fatigué ». */
export function composeOutcome(outcome: Outcome, note: string): string {
    return note.trim() ? `${outcome} : ${note.trim()}` : outcome;
}

export function readOutcome(text: string | undefined): { outcome: Outcome | null; note: string } {
    const value = text?.trim() ?? '';
    const outcome = OUTCOMES.find((o) => value === o || value.startsWith(`${o} : `)) ?? null;
    return { outcome, note: outcome ? value.slice(outcome.length).replace(/^ : /, '') : value };
}

/** On demande comment c'était une fois le moment vécu : une demi-heure après, ou dès l'intention suivante. */
export function readyForOutcome(entry: SegmentIntendingEntry, entries: SegmentIntendingEntry[], now: Date = new Date()): boolean {
    if (entry.outcome) return false;
    const at = Date.parse(entry.createdAt);
    return now.getTime() - at >= 30 * 60_000 || entries.some((e) => Date.parse(e.createdAt) > at);
}

/** Au-delà d'hier, on ne redemande plus : le souvenir du moment est passé. */
export function stillFresh(entry: SegmentIntendingEntry, now: Date = new Date()): boolean {
    return entryDay(entry) >= todayLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
}

export interface WeekSummary {
    segments: number;
    rated: number;
    wanted: number;
}

export function summarizeWeek(entries: SegmentIntendingEntry[], now: Date = new Date()): WeekSummary {
    const start = todayLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    const week = entries.filter((e) => entryDay(e) >= start);
    const rated = week.map((e) => readOutcome(e.outcome).outcome).filter((o): o is Outcome => o !== null);
    return { segments: week.length, rated: rated.length, wanted: rated.filter((o) => o !== 'Autrement').length };
}

// ── Sauvegarde de la journée type (ce navigateur) ───────────────────────

const DAY_KEY = 'vibes-arc-segment-day';

export function loadDay(): DaySegment[] {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(DAY_KEY) ?? 'null');
        if (Array.isArray(parsed)) {
            const valid = (parsed as DaySegment[]).filter((s) => s && typeof s.key === 'string' && typeof s.label === 'string' && /^\d{2}:\d{2}$/.test(s.time));
            if (valid.length > 0) return sortDay(valid).slice(0, MAX_SEGMENTS);
        }
    } catch {
        // Données illisibles : la journée proposée par défaut
    }
    return DEFAULT_DAY;
}

export function saveDay(day: DaySegment[]): void {
    try {
        localStorage.setItem(DAY_KEY, JSON.stringify(day));
    } catch {
        // Stockage plein ou indisponible
    }
}
