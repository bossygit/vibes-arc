/** Chiffres du rapport annuel, calculés depuis les signaux. Une coche = un jour tenu. */
import { differenceInCalendarDays, getDaysInMonth } from 'date-fns';
import { Habit, Identity } from '@/types';
import { getDateForDay, startDate } from '@/utils/dateUtils';

/** Un vide = au moins ce nombre de jours d'affilée sans aucune coche. */
export const GAP_DAYS = 5;

export interface HabitYear {
    id: number;
    name: string;
    type: Habit['type'];
    done: number;
    /** Jours depuis le début du signal (création ou première coche de l'année) */
    possible: number;
    rate: number;
    bestRun: number;
    /** Part des jours tenus par mois ; null avant le début du signal */
    months: (number | null)[];
}

export interface YearReport {
    /** Nombre de signaux cochés, jour par jour */
    days: { date: Date; count: number }[];
    activeDays: number;
    totalChecks: number;
    gaps: { from: Date; length: number }[];
    /** Nombre moyen de coches par mois et par jour */
    monthly: number[];
    /** Lundi → dimanche */
    weekdays: number[];
    habits: HabitYear[];
    identities: { id: number; name: string; signals: string[]; done: number; months: number[] }[];
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function longestRun(flags: boolean[]): number {
    let best = 0;
    let run = 0;
    for (const flag of flags) {
        run = flag ? run + 1 : 0;
        if (run > best) best = run;
    }
    return best;
}

/** `through` : dernier jour pris en compte (l'année en cours s'arrête à aujourd'hui). */
export function buildYearReport(habits: Habit[], identities: Identity[], year: number, through: Date = new Date()): YearReport {
    const first = differenceInCalendarDays(new Date(year, 0, 1), startDate);
    const last = Math.min(
        differenceInCalendarDays(new Date(year, 11, 31), startDate),
        differenceInCalendarDays(through, startDate),
    );
    const indexes = Array.from({ length: Math.max(0, last - first + 1) }, (_, k) => first + k).filter((i) => i >= 0);
    const monthOf = indexes.map((i) => getDateForDay(i).getMonth());
    const done = (h: Habit, i: number) => !!h.progress[i];

    const days = indexes.map((i) => ({ date: getDateForDay(i), count: habits.filter((h) => done(h, i)).length }));

    const gaps: YearReport['gaps'] = [];
    let empty = 0;
    days.forEach((day, k) => {
        empty = day.count === 0 ? empty + 1 : 0;
        const ends = day.count === 0 && (k === days.length - 1 || days[k + 1].count > 0);
        if (ends && empty >= GAP_DAYS) gaps.push({ from: days[k - empty + 1].date, length: empty });
    });

    const byMonth = <T,>(values: T[]) =>
        Array.from({ length: 12 }, (_, m) => values.filter((_, k) => monthOf[k] === m));

    const habitYears: HabitYear[] = habits
        .map((h): HabitYear => {
            const firstCheck = indexes.find((i) => done(h, i));
            const start = Math.min(h.startDayIndex ?? first, firstCheck ?? Number.MAX_SAFE_INTEGER);
            const live = indexes.filter((i) => i >= start);
            const flags = live.map((i) => done(h, i));
            const count = flags.filter(Boolean).length;
            return {
                id: h.id,
                name: h.name.trim(),
                type: h.type,
                done: count,
                possible: live.length,
                rate: live.length ? count / live.length : 0,
                bestRun: longestRun(flags),
                months: byMonth(indexes).map((month) => {
                    const alive = month.filter((i) => i >= start);
                    return alive.length ? mean(alive.map((i) => (done(h, i) ? 1 : 0))) : null;
                }),
            };
        })
        .filter((h) => h.possible > 0)
        .sort((a, b) => b.rate - a.rate);

    const identityYears = identities
        .map((identity) => {
            const linked = habits.filter((h) => h.linkedIdentities.includes(identity.id));
            const proof = indexes.map((i) => linked.some((h) => done(h, i)));
            return {
                id: identity.id,
                name: identity.name.trim(),
                signals: linked.map((h) => h.name.trim()),
                done: proof.filter(Boolean).length,
                // Rapporté au mois entier, pour que les mois restent comparables
                months: byMonth(proof).map((m, k) => m.filter(Boolean).length / getDaysInMonth(new Date(year, k))),
            };
        })
        .sort((a, b) => b.done - a.done);

    return {
        days,
        activeDays: days.filter((d) => d.count > 0).length,
        totalChecks: days.reduce((sum, d) => sum + d.count, 0),
        gaps,
        monthly: byMonth(days).map((m) => mean(m.map((d) => d.count))),
        weekdays: Array.from({ length: 7 }, (_, w) =>
            mean(days.filter((d) => (d.date.getDay() + 6) % 7 === w).map((d) => d.count))),
        habits: habitYears,
        identities: identityYears,
    };
}
