/**
 * Mon carnet d'appréciation — modèle pur (sans DOM ni réseau).
 *
 * Un fait vrai, la qualité qu'il montre, dix-sept secondes pour la ressentir.
 * On part d'un fait et non d'une grande phrase : répéter une affirmation à laquelle on ne croit pas
 * peut faire baisser le moral (Wood, Perunovic & Lee, 2009).
 *
 * Les preuves sont des entrées du Journal, reconnues à leur « prompt » : pas de table en plus,
 * et le coach les lit avec le reste.
 */
import type { JournalEntry } from '@/types';
import { todayLocalISO } from '@/utils/dateUtils';

export const FEEL_SECONDS = 17;

export interface Quality {
    label: string;
    /** « Ça montre … » */
    shown: string;
}

export const QUALITIES: Quality[] = [
    { label: 'Constance', shown: 'ma constance' },
    { label: 'Courage', shown: 'mon courage' },
    { label: 'Patience', shown: 'ma patience' },
    { label: 'Générosité', shown: 'ma générosité' },
    { label: 'Curiosité', shown: 'ma curiosité' },
    { label: 'Créativité', shown: 'ma créativité' },
    { label: 'Honnêteté', shown: 'mon honnêteté' },
    { label: 'Calme', shown: 'mon calme' },
    { label: 'Humour', shown: 'mon humour' },
    { label: 'Foi', shown: 'ma foi' },
    { label: 'Respect de moi', shown: 'le respect que j’ai pour moi' },
    { label: 'Douceur', shown: 'ma douceur' },
];

/** Débuts de phrase : toujours une action, jamais un jugement. */
export const STARTERS = ['J’ai tenu', 'J’ai aidé', 'J’ai osé', 'J’ai appris', 'J’ai pris soin de', 'J’ai dit non à'];

/** Quand rien ne vient : des questions auxquelles on trouve presque toujours une réponse. */
export const SMALL_QUESTIONS = [
    'Qu’est-ce que tu as fait aujourd’hui alors que tu n’en avais pas envie ?',
    'À qui as-tu souri, répondu ou écrit ?',
    'De quoi as-tu pris soin, même un peu ?',
    'Qu’est-ce que tu as mieux fait qu’il y a un an ?',
    'Pour quoi un proche pourrait-il te dire merci aujourd’hui ?',
];

// ── Le carnet dans le Journal ───────────────────────────────────────────

const NOTEBOOK = 'Carnet d’appréciation';
const FRIEND = 'Mots d’ami';

export interface Proof {
    id: number;
    date: string;
    createdAt: string;
    text: string;
    quality: string;
    /** Des mots écrits à soi-même comme à un ami, et non un fait */
    friend: boolean;
}

export const proofPrompt = (quality: string) => `${NOTEBOOK} : ${quality}`;
export const friendPrompt = () => proofPrompt(FRIEND);

export function readProofs(entries: JournalEntry[]): Proof[] {
    const head = `${NOTEBOOK} : `;
    return entries
        .filter((e) => e.prompt?.startsWith(head) && e.content.trim() !== '')
        .map((e) => {
            const quality = e.prompt!.slice(head.length).trim();
            return { id: e.id, date: e.date, createdAt: e.createdAt, text: e.content.trim(), quality, friend: quality === FRIEND };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** « Ça montre mon courage. » ; une qualité écrite à la main reste telle quelle. */
export function shownBy(quality: string): string {
    const known = QUALITIES.find((q) => q.label === quality);
    return known ? `Ça montre ${known.shown}.` : `Ce que ça montre : ${quality}.`;
}

// ── Aider à rester vrai ─────────────────────────────────────────────────

// « J'avais peur, mais j'ai appelé » est une vraie preuve : on ne relève que ce qui diminue.
const SHRINKING = /c'est rien|ce n'est rien|pas grand-chose|c'est normal|n'importe qui|mais (?:c'est|ce n'est|c'était|j'aurais|je n'ai|j'ai pas)/;

/** Un conseil quand la phrase se diminue ou devient trop grande pour être crue. Jamais un blocage. */
export function adviceFor(text: string): string | null {
    const t = text.toLocaleLowerCase('fr').replace(/[’ʼ]/g, '\'');
    if (SHRINKING.test(t)) return 'Tu peux t’arrêter avant la partie qui te diminue. Le fait suffit.';
    if (/^\s*je suis (?!allé|venu|resté|parti|passé|arrivé|rentré|sorti|retourné|monté|descendu)/.test(t) || /\b(?:le meilleur|la meilleure)\b/.test(t)) {
        return 'Plus c’est petit et précis, plus c’est facile à croire. Qu’est-ce que tu as fait, exactement ?';
    }
    return null;
}

// ── Relire ──────────────────────────────────────────────────────────────

/** Jusqu'à trois preuves passées, de qualités différentes si possible, qui changent chaque jour. */
export function proofsForHardDay(proofs: Proof[], now: Date = new Date(), count = 3): Proof[] {
    const today = todayLocalISO(now);
    const past = proofs.filter((p) => p.date !== today);
    const pool = past.length > 0 ? past : proofs;
    if (pool.length <= count) return pool;
    const start = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000) % pool.length;
    const turned = [...pool.slice(start), ...pool.slice(0, start)];
    const picked: Proof[] = [];
    for (const p of turned) if (picked.length < count && !picked.some((x) => x.quality === p.quality)) picked.push(p);
    for (const p of turned) if (picked.length < count && !picked.includes(p)) picked.push(p);
    return picked;
}

export interface NotebookSummary {
    total: number;
    today: number;
    /** Jours avec au moins une preuve sur les sept derniers, aujourd'hui compris */
    daysThisWeek: number;
    qualities: { label: string; count: number }[];
}

export function summarizeNotebook(proofs: Proof[], now: Date = new Date()): NotebookSummary {
    const week = new Set(Array.from({ length: 7 }, (_, i) => todayLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i))));
    const today = todayLocalISO(now);
    const counts = new Map<string, number>();
    for (const p of proofs) if (!p.friend) counts.set(p.quality, (counts.get(p.quality) ?? 0) + 1);
    return {
        total: proofs.length,
        today: proofs.filter((p) => p.date === today).length,
        daysThisWeek: new Set(proofs.filter((p) => week.has(p.date)).map((p) => p.date)).size,
        qualities: [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    };
}
