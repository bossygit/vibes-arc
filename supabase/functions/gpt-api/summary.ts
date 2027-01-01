// Résumé en lecture pour le GPT personnalisé. Calcul pur, mêmes règles que coach-api.
import { windowLength } from "../_shared/habitWindow.ts";

export type Period = "daily" | "weekly" | "monthly" | "quarterly";
export interface HabitRow { id: number; name: string; type: "start" | "stop"; total_days: number; created_at: string }
export interface ProgressRow { habit_id: number; day_index: number } // lignes complétées seulement
export interface IdentityRow { id: number; name: string; description: string | null }
export interface LinkRow { habit_id: number; identity_id: number }
export interface Rows { habits: HabitRow[]; progress: ProgressRow[]; identities: IdentityRow[]; links: LinkRow[] }
export interface Summary {
  period: { type: Period; start: string; end: string };
  today: { date: string; total: number; completed: number; habits: Array<{ name: string; type: "start" | "stop"; completed: boolean }> };
  habits: Array<{ name: string; type: "start" | "stop"; active: boolean; currentStreak: number; periodCompletionRate: number; trend: number | null; identities: string[] }>;
  identities: Array<{ name: string; description: string | null }>;
}

const DAY_ZERO = Date.UTC(2025, 9, 1);
const LENGTH: Record<Period, number> = { daily: 1, weekly: 7, monthly: 30, quarterly: 90 };

const dayIndex = (d: Date): number => Math.floor((d.getTime() - DAY_ZERO) / 86_400_000);
const isoDay = (index: number): string => new Date(DAY_ZERO + index * 86_400_000).toISOString().slice(0, 10);
const round1 = (n: number): number => Math.round(n * 10) / 10;

/** "12, 34" ou "none". Tout le reste est une erreur : mieux vaut échouer que tout montrer. */
export function parseHiddenIds(raw: string | undefined): Set<number> {
  const text = (raw ?? "").trim();
  if (text === "none") return new Set();
  const parts = text.split(",").map((p) => p.trim());
  if (!parts.every((p) => /^\d+$/.test(p))) throw new Error("GPT_HIDDEN_HABIT_IDS invalide");
  return new Set(parts.map(Number));
}

export function buildSummary(rows: Rows, opts: { period: Period; now: Date; hidden: Set<number> }): Summary {
  const today = dayIndex(opts.now);
  const length = LENGTH[opts.period];
  const start = today - length + 1;

  // Un identifiant qui ne correspond à rien est une faute de frappe, ou une habitude
  // recréée : on refuse de répondre plutôt que de montrer ce qui devait rester caché.
  const known = new Set(rows.habits.map((h) => h.id));
  for (const id of opts.hidden) {
    if (!known.has(id)) throw new Error(`GPT_HIDDEN_HABIT_IDS : habitude ${id} introuvable`);
  }

  // Une identité portée seulement par des habitudes masquées les trahirait.
  const onlyHidden = (identityId: number): boolean => {
    const linked = rows.links.filter((l) => l.identity_id === identityId);
    return linked.length > 0 && linked.every((l) => opts.hidden.has(l.habit_id));
  };

  const done = new Map<number, Set<number>>();
  for (const p of rows.progress) {
    if (!done.has(p.habit_id)) done.set(p.habit_id, new Set());
    done.get(p.habit_id)!.add(p.day_index);
  }

  const rate = (days: Set<number>, from: number): number => {
    let count = 0;
    for (let d = from; d < from + length; d++) if (days.has(d)) count++;
    return round1((count / length) * 100);
  };

  const names = new Map(rows.identities.map((i) => [i.id, i.name]));
  const todayHabits: Summary["today"]["habits"] = [];

  const habits = rows.habits.filter((h) => !opts.hidden.has(h.id)).map((h) => {
    const days = done.get(h.id) ?? new Set<number>();
    const active = dayIndex(new Date(h.created_at)) <= today && today < windowLength(Number(h.total_days), today);
    if (active) todayHabits.push({ name: h.name, type: h.type, completed: days.has(today) });

    let currentStreak = 0;
    for (let d = days.has(today) ? today : today - 1; d >= 0 && days.has(d); d--) currentStreak++;

    const periodCompletionRate = rate(days, start);
    const previous = start - length;
    return {
      name: h.name,
      type: h.type,
      active,
      currentStreak,
      periodCompletionRate,
      trend: previous >= 0 ? round1(periodCompletionRate - rate(days, previous)) : null,
      identities: rows.links
        .filter((l) => l.habit_id === h.id)
        .flatMap((l) => names.get(l.identity_id) ?? []),
    };
  });

  return {
    period: { type: opts.period, start: isoDay(start), end: isoDay(today) },
    today: {
      date: isoDay(today),
      total: todayHabits.length,
      completed: todayHabits.filter((h) => h.completed).length,
      habits: todayHabits,
    },
    habits,
    identities: rows.identities.filter((i) => !onlyHidden(i.id)).map((i) => ({ name: i.name, description: i.description })),
  };
}
