import { Habit, HabitStats, Streak } from '@/types';
import { getDateForDay, formatDate, startDate } from './dateUtils';
import { PERIOD_DAYS, proofDays } from './identityProgress';

export const getHabitStartDayIndex = (habit: Habit): number => {
    if (typeof habit.startDayIndex === 'number' && Number.isFinite(habit.startDayIndex)) {
        return Math.max(0, Math.floor(habit.startDayIndex));
    }
    // Fallback: déduire depuis createdAt (données historiques)
    try {
        const created = new Date(habit.createdAt);
        created.setHours(0, 0, 0, 0);
        const base = new Date(startDate);
        base.setHours(0, 0, 0, 0);
        const diffTime = created.getTime() - base.getTime();
        return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    } catch {
        return 0;
    }
};

export const isHabitActiveOnDay = (habit: Habit, dayIndex: number): boolean => {
    const startIdx = getHabitStartDayIndex(habit);
    return dayIndex >= startIdx && dayIndex >= 0 && dayIndex < habit.progress.length;
};

export interface Badge {
    name: string;
    level: number;
    minDays: number;
    color: string;
    emoji: string;
}

export const badges: Badge[] = [
    { name: 'Saiyan', level: 1, minDays: 3, color: 'bg-yellow-100 text-yellow-700', emoji: '⚡' },
    { name: 'Super Saiyan', level: 2, minDays: 7, color: 'bg-amber-100 text-amber-700', emoji: '🔥' },
    { name: 'Super Saiyan 2', level: 3, minDays: 21, color: 'bg-orange-100 text-orange-700', emoji: '⭐' },
    { name: 'Super Saiyan 3', level: 4, minDays: 45, color: 'bg-red-100 text-red-700', emoji: '💫' },
    { name: 'Super Saiyan 4', level: 5, minDays: 60, color: 'bg-purple-100 text-purple-700', emoji: '👑' },
];

export const getBadgeForStreak = (streakDays: number): Badge | null => {
    // Retourne le badge le plus élevé atteint
    for (let i = badges.length - 1; i >= 0; i--) {
        if (streakDays >= badges[i].minDays) {
            return badges[i];
        }
    }
    return null;
};

// Barème de points avancé
export function computePointsForAction(params: {
    isFirstCheckOfDay: boolean;
    currentStreak: number;
    longestStreak: number;
    habitType: 'start' | 'stop';
}): number {
    let points = 8; // base
    if (params.isFirstCheckOfDay) points += 4; // bonus quotidien
    // Bonus streak progressif
    if (params.currentStreak >= 3) points += 2;
    if (params.currentStreak >= 7) points += 4;
    if (params.currentStreak >= 21) points += 6;
    if (params.currentStreak >= 45) points += 8;
    if (params.habitType === 'stop') points += 2; // stopper est souvent plus difficile
    return points;
}

/**
 * Index global d'un jour (0 = 1er octobre 2025, minuit local) — la convention de
 * `habit.progress[]` et `accuser.progress[]`. Toute lecture de progression par date
 * doit passer par ici pour rester alignée sur ce que `toggleHabitDay` a enregistré.
 */
export const dayIndexForDate = (date: Date): number => {
    const day = new Date(date);
    day.setHours(0, 0, 0, 0);
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);

    const diffTime = day.getTime() - start.getTime();
    return Math.floor(diffTime / (1000 * 60 * 60 * 24));
};

export const getCurrentDayIndex = (): number => dayIndexForDate(new Date());

/**
 * Weekly completion rate (last 7 days): average of daily rates.
 * Daily rate = (habits completed that day) / (habits active that day). Skips days with no active habits.
 * Returns 0-100. Same logic as widgets API completionRate.
 */
export function getWeeklyCompletionRate(habits: Habit[], todayIdx: number): number {
    const start = Math.max(0, todayIdx - 6);
    let sum = 0;
    let count = 0;
    for (let idx = start; idx <= todayIdx; idx++) {
        const active = habits.filter(h => idx >= getHabitStartDayIndex(h) && idx >= 0 && idx < h.progress.length);
        if (active.length === 0) continue;
        const done = active.filter(h => h.progress[idx]).length;
        sum += (done / active.length) * 100;
        count += 1;
    }
    return count > 0 ? Math.round(sum / count) : 0;
}

export const calculateHabitStats = (habit: Habit, skippedDays: number[] = []): HabitStats => {
    const skippedSet = new Set(skippedDays);
    const startIdx = getHabitStartDayIndex(habit);
    const completed = habit.progress.reduce((sum, v, idx) => sum + (idx >= startIdx && v ? 1 : 0), 0);
    const skippedInRange = skippedDays.filter((d) => d >= startIdx && d < habit.progress.length).length;
    const effectiveTotal = Math.max(0, (habit.progress.length - startIdx) - skippedInRange);
    const percentage = effectiveTotal > 0 ? Math.round((completed / effectiveTotal) * 100) : 0;

    // Calculate current streak (from the beginning)
    let currentStreak = 0;
    for (let i = startIdx; i < habit.progress.length; i++) {
        if (skippedSet.has(i)) continue; // skip neutre
        if (habit.progress[i]) currentStreak++;
        else break;
    }

    // Calculate longest streak
    let longestStreak = 0;
    let tempStreak = 0;
    for (let i = startIdx; i < habit.progress.length; i++) {
        if (skippedSet.has(i)) {
            // neutre: ne casse pas le streak, ne l'augmente pas
            continue;
        }
        if (habit.progress[i]) {
            tempStreak++;
            longestStreak = Math.max(longestStreak, tempStreak);
        } else {
            tempStreak = 0;
        }
    }

    // Calculate all streaks
    const streaks: Streak[] = [];
    let currentStreakStart: number | null = null;
    tempStreak = 0;

    for (let i = startIdx; i < habit.progress.length; i++) {
        if (skippedSet.has(i)) {
            continue; // ne ferme pas une séquence
        }
        if (habit.progress[i]) {
            if (tempStreak === 0) {
                currentStreakStart = i;
            }
            tempStreak++;
        } else {
            if (tempStreak > 0) {
                const startDate = getDateForDay(currentStreakStart!);
                const endDate = getDateForDay(currentStreakStart! + tempStreak - 1);
                streaks.push({
                    length: tempStreak,
                    startDate: formatDate(startDate),
                    endDate: formatDate(endDate)
                });
                tempStreak = 0;
            }
        }
    }

    // Add the last streak if it exists
    if (tempStreak > 0) {
        const startDate = getDateForDay(currentStreakStart!);
        const endDate = getDateForDay(currentStreakStart! + tempStreak - 1);
        streaks.push({
            length: tempStreak,
            startDate: formatDate(startDate),
            endDate: formatDate(endDate)
        });
    }

    return { completed, percentage, currentStreak, longestStreak, streaks, totalDays: habit.totalDays };
};

/** Score affiché partout : part des 30 derniers jours avec au moins une preuve. */
export const calculateIdentityScore = (identityId: number, habits: Habit[]): number => {
    const linked = habits.filter(h => h.linkedIdentities.includes(identityId));
    const today = getCurrentDayIndex();
    return Math.round((proofDays(linked, today - PERIOD_DAYS + 1, today) / PERIOD_DAYS) * 100);
};

/** Cumul depuis le début — réservé aux jalons, qui ne doivent pas se reverrouiller. */
export const calculateIdentityCumulativeScore = (identityId: number, habits: Habit[]): number => {
    const linkedHabits = habits.filter(h =>
        h.linkedIdentities.includes(identityId)
    );
    if (linkedHabits.length === 0) return 0;

    // Calculer la progression basée sur le nombre de cases cochées
    const totalDays = linkedHabits.reduce((sum, h) => sum + h.totalDays, 0);
    const completedDays = linkedHabits.reduce((sum, h) => {
        return sum + h.progress.filter(Boolean).length;
    }, 0);

    if (totalDays === 0) return 0;

    return Math.round((completedDays / totalDays) * 100);
};

export const getHabitProgressForMonth = (habit: Habit, month: number, year: number): boolean[] => {
    const monthStart = new Date(year, month, 1);
    const monthEnd = new Date(year, month + 1, 0);
    const base = new Date(startDate);
    base.setHours(0, 0, 0, 0);
    monthStart.setHours(0, 0, 0, 0);
    monthEnd.setHours(0, 0, 0, 0);

    const startIndex = Math.max(0, Math.floor((monthStart.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)));
    const endIndex = Math.min(habit.progress.length - 1, Math.floor((monthEnd.getTime() - base.getTime()) / (1000 * 60 * 60 * 24)));

    return habit.progress.slice(startIndex, endIndex + 1);
};
