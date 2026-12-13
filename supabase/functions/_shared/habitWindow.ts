/**
 * Fenêtre d'un signal. Un signal dont la durée tombe exactement sur une fin de
 * calendrier (31 décembre d'une année) est « sans date de fin » : il continue
 * au-delà. Une durée choisie (21, 90 jours…) garde sa fin.
 * Ce fichier existe en 3 copies identiques (app, edge functions, API Vercel) :
 * `npm run test:identity` vérifie qu'elles le restent.
 */
const CALENDAR_START = Date.UTC(2025, 9, 1);

const daysThrough = (year: number): number => (Date.UTC(year, 11, 31) - CALENDAR_START) / 86_400_000 + 1;

export function isOpenEnded(totalDays: number): boolean {
    for (let year = 2026; year <= 2100; year++) {
        const days = daysThrough(year);
        if (days >= totalDays) return days === totalDays;
    }
    return false;
}

/** Longueur utile de la fenêtre au jour `todayIdx` (0 = 1er octobre 2025). */
export function windowLength(totalDays: number, todayIdx: number): number {
    return isOpenEnded(totalDays) ? Math.max(totalDays, todayIdx + 2) : totalDays;
}
