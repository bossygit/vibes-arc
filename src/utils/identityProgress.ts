/**
 * Progression d'une identité = régularité : le nombre de jours où au moins un de
 * ses signaux a été émis. Un seul acte suffit pour que le jour compte.
 */
export const PERIOD_DAYS = 30;
export const WEEKS_SHOWN = 12;

type Proofs = { progress: boolean[] };

/** Nombre de jours de [from, to] (index globaux, bornes incluses) avec au moins une preuve. */
export function proofDays(habits: Proofs[], from: number, to: number): number {
    let count = 0;
    for (let i = Math.max(0, from); i <= to; i++) {
        if (habits.some((h) => !!h.progress[i])) count++;
    }
    return count;
}

export interface Progress {
    /** Jours avec preuve sur les 30 derniers (aujourd'hui compris) */
    current: number;
    /** Idem sur les 30 jours d'avant */
    previous: number;
    /** 12 semaines glissantes, de la plus ancienne à celle qui finit aujourd'hui */
    weeks: { from: number; to: number; days: number }[];
}

export function progressOf(habits: Proofs[], todayIdx: number): Progress {
    return {
        current: proofDays(habits, todayIdx - PERIOD_DAYS + 1, todayIdx),
        previous: proofDays(habits, todayIdx - 2 * PERIOD_DAYS + 1, todayIdx - PERIOD_DAYS),
        weeks: Array.from({ length: WEEKS_SHOWN }, (_, k) => {
            const to = todayIdx - 7 * (WEEKS_SHOWN - 1 - k);
            return { from: to - 6, to, days: proofDays(habits, to - 6, to) };
        }),
    };
}

export type Stage = 'Graine' | 'Pousse' | 'S’installe' | 'Ancrée';

/** Palier selon les jours avec preuve sur 30. */
export function stageOf(days: number): Stage {
    if (days >= 23) return 'Ancrée';
    if (days >= 15) return 'S’installe';
    if (days >= 8) return 'Pousse';
    return 'Graine';
}
