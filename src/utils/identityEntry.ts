import type { Habit, HabitPillar } from '@/types';

/** Ce qu'il faut faire quand on saisit `name` dans une case (identité × famille). */
export type EntryPlan =
    | { kind: 'empty' }
    | { kind: 'create'; name: string }
    | { kind: 'link'; habitId: number; needsLink: boolean; needsPillar: boolean }
    | { kind: 'already'; name: string }
    | { kind: 'conflict'; name: string; pillar: HabitPillar };

const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');

export function planEntry(habits: Habit[], input: string, identityId: number, pillar: HabitPillar): EntryPlan {
    const name = input.trim().replace(/\s+/g, ' ');
    if (!name) return { kind: 'empty' };

    const existing = habits.find((h) => normalize(h.name) === normalize(name));
    if (!existing) return { kind: 'create', name };
    // Une habitude garde sa famille : on ne la déplace pas en silence.
    if (existing.pillar && existing.pillar !== pillar) return { kind: 'conflict', name: existing.name.trim(), pillar: existing.pillar };

    const needsLink = !existing.linkedIdentities.includes(identityId);
    const needsPillar = !existing.pillar;
    if (!needsLink && !needsPillar) return { kind: 'already', name: existing.name.trim() };
    return { kind: 'link', habitId: existing.id, needsLink, needsPillar };
}
