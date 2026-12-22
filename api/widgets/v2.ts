/**
 * /api/widgets/v2 — même structure JSON que /api/widgets/summary.
 *
 * Auto-contenu (zéro import runtime local) : sur Vercel Hobby, les imports de
 * fichiers `_*.ts` dans /api ne sont pas bundlés → FUNCTION_INVOCATION_FAILED.
 * Pattern identique à api/health.ts et api/widgets/check.ts.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';

// ─── Fenêtre d'un signal ─────────────────────────────────────────────────────
// Copie de api/_habitWindow.ts : Vercel ne retrouve pas les fichiers locaux importés
// (la fonction plante au chargement). `npm run test:api` vérifie que rien n'est importé.
const CALENDAR_START = Date.UTC(2025, 9, 1);

const daysThrough = (year: number): number => (Date.UTC(year, 11, 31) - CALENDAR_START) / 86_400_000 + 1;

function isOpenEnded(totalDays: number): boolean {
    for (let year = 2026; year <= 2100; year++) {
        const days = daysThrough(year);
        if (days >= totalDays) return days === totalDays;
    }
    return false;
}

/** Longueur utile de la fenêtre au jour `todayIdx` (0 = 1er octobre 2025). */
function windowLength(totalDays: number, todayIdx: number): number {
    return isOpenEnded(totalDays) ? Math.max(totalDays, todayIdx + 2) : totalDays;
}

// ─── Day index + Never Break the Chain (inlined) ─────────────────────────────

/** Même jour 0 que l’app web et que les widgets (1er octobre 2025). */
const WIDGET_APP_START = new Date(2025, 9, 1);
const CHAIN_DAY_MIN_COMPLETION_RATIO = 0.5;

interface HabitForChain {
  id: number;
  created_at?: string | null;
  total_days?: number | null;
}

function dateToDayIndex(d: Date): number {
  const base = new Date(WIDGET_APP_START);
  base.setHours(0, 0, 0, 0);
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return Math.floor((copy.getTime() - base.getTime()) / 86_400_000);
}

function todayDayIndex(): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const base = new Date(WIDGET_APP_START);
  base.setHours(0, 0, 0, 0);
  return Math.floor((now.getTime() - base.getTime()) / 86_400_000);
}

function dayIndexToDate(idx: number): Date {
  const d = new Date(WIDGET_APP_START);
  d.setDate(d.getDate() + idx);
  return d;
}

function habitEligibleOnSummaryDay(habit: HabitForChain, dayIdx: number): boolean {
  let habitStartIdx = 0;
  if (habit.created_at) {
    habitStartIdx = Math.max(0, dateToDayIndex(new Date(habit.created_at)));
  }
  if (dayIdx < habitStartIdx) return false;
  const td = habit.total_days;
  if (td != null && Number.isFinite(Number(td)) && dayIdx >= windowLength(Number(td), dayIdx)) return false;
  return true;
}

function dayQualifiesForChain(completedEligible: number, eligibleCount: number): boolean {
  if (eligibleCount <= 0) return false;
  return completedEligible / eligibleCount >= CHAIN_DAY_MIN_COMPLETION_RATIO;
}

function dayQualifiesForNeverBreak(
  habits: HabitForChain[],
  dayIdx: number,
  progressRows: { habit_id: number; day_index: number }[],
): boolean {
  const completedHids = new Set(
    progressRows.filter((r) => r.day_index === dayIdx).map((r) => r.habit_id),
  );
  let eligible = 0;
  let done = 0;
  for (const h of habits) {
    if (!habitEligibleOnSummaryDay(h, dayIdx)) continue;
    eligible++;
    if (completedHids.has(h.id)) done++;
  }
  return dayQualifiesForChain(done, eligible);
}

// ─── Objectif du jour (widget « Série ») ─────────────────────────────────────

/** Part des habitudes actives à cocher pour que la journée soit gagnée. */
const DAILY_GOAL_RATIO = 0.57;

/** Nombre d'habitudes à cocher pour atteindre l'objectif (14 actives → 8). */
function goalCountFor(total: number): number {
  return total > 0 ? Math.ceil(total * DAILY_GOAL_RATIO - 1e-9) : 0;
}

interface HabitForDaily extends HabitForChain {
  name: string;
  type: string;
}

/**
 * Données du widget « Série » : objectif du jour, série, semaine et liste des
 * habitudes. La série compte les jours où l'objectif est atteint ; tant que la
 * journée n'est pas finie, un objectif pas encore atteint ne la remet pas à zéro.
 * Elle est bornée par l'historique chargé (60 jours).
 */
function computeDaily(
  habits: HabitForDaily[],
  progressRows: { habit_id: number; day_index: number }[],
  todayIdx: number,
  weekStart: number,
  histStart: number,
) {
  const doneByDay = new Map<number, Set<number>>();
  for (const r of progressRows) {
    if (!doneByDay.has(r.day_index)) doneByDay.set(r.day_index, new Set());
    doneByDay.get(r.day_index)!.add(r.habit_id);
  }
  const dayStats = (idx: number) => {
    const eligible = habits.filter((h) => habitEligibleOnSummaryDay(h, idx));
    const done = eligible.filter((h) => doneByDay.get(idx)?.has(h.id)).length;
    const goal = goalCountFor(eligible.length);
    return { eligible, done, total: eligible.length, goal, reached: goal > 0 && done >= goal };
  };

  const today = dayStats(todayIdx);

  let streak = today.reached ? 1 : 0;
  for (let i = todayIdx - 1; i >= histStart && dayStats(i).reached; i--) streak++;

  const week = Array.from({ length: 7 }, (_, k) => {
    const idx = weekStart + k;
    const s = idx <= todayIdx ? dayStats(idx) : null;
    return {
      date: dateToISO(dayIndexToDate(idx)),
      done: s?.done ?? 0,
      goal: s?.goal ?? 0,
      reached: s?.reached ?? false,
      isToday: idx === todayIdx,
      isFuture: idx > todayIdx,
    };
  });

  // Les plus faciles d'abord : celles cochées le plus souvent sur l'historique chargé.
  const frequency = new Map<number, number>();
  for (const r of progressRows) frequency.set(r.habit_id, (frequency.get(r.habit_id) ?? 0) + 1);
  const list = today.eligible
    .map((h) => ({
      habitId: h.id,
      name: h.name.trim(),
      type: h.type,
      done: doneByDay.get(todayIdx)?.has(h.id) ?? false,
    }))
    .sort((a, b) =>
      Number(a.done) - Number(b.done) ||
      (frequency.get(b.habitId) ?? 0) - (frequency.get(a.habitId) ?? 0) ||
      a.habitId - b.habitId);

  return {
    goalRate: DAILY_GOAL_RATIO,
    done: today.done,
    total: today.total,
    goal: today.goal,
    reached: today.reached,
    streak,
    week,
    habits: list,
  };
}

// ─── Supabase REST helpers ──────────────────────────────────────────────────

function sbHeaders() {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return {
    url,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  };
}

/**
 * Construit une query PostgREST sans URLSearchParams sur les valeurs de filtre :
 * les opérateurs `in.(...)` doivent garder parenthèses / virgules non encodées.
 */
function buildPostgrestQueryString(params: Record<string, string>): string {
  const parts: string[] = [];
  for (const [key, rawValue] of Object.entries(params)) {
    const encKey = encodeURIComponent(key);
    if (key === 'select') {
      parts.push(`${encKey}=${encodeURIComponent(rawValue)}`);
    } else {
      parts.push(`${encKey}=${rawValue}`);
    }
  }
  return parts.join('&');
}

async function sbGet<T = Record<string, unknown>[]>(
  table: string,
  params: Record<string, string>
): Promise<{ data: T | null; error: string | null }> {
  try {
    const { url, headers } = sbHeaders();
    const qs = buildPostgrestQueryString(params);
    const r = await fetch(`${url}/rest/v1/${table}?${qs}`, { headers });
    if (!r.ok) return { data: null, error: await r.text() };
    return { data: (await r.json()) as T, error: null };
  } catch (e) {
    return { data: null, error: String(e) };
  }
}

async function sbPost(
  table: string,
  body: unknown,
  prefer = 'return=minimal'
): Promise<{ error: string | null }> {
  try {
    const { url, headers } = sbHeaders();
    const r = await fetch(`${url}/rest/v1/${table}`, {
      method: 'POST',
      headers: { ...headers, Prefer: prefer },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { error: await r.text() };
    return { error: null };
  } catch (e) {
    return { error: String(e) };
  }
}

// ─── Date utilities ─────────────────────────────────────────────────────────

function dateToISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function monthStartIdx(today: Date): number {
  const m = new Date(today.getFullYear(), today.getMonth(), 1);
  return Math.max(0, Math.floor((m.getTime() - WIDGET_APP_START.getTime()) / 86_400_000));
}

function weekStartIdx(today: Date): number {
  const d = new Date(today);
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  d.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((d.getTime() - WIDGET_APP_START.getTime()) / 86_400_000));
}

// ─── Streak computation ──────────────────────────────────────────────────────

function computeStreaks(
  completedDayIndices: number[],
  todayIdx: number,
  windowSize = 60
): { current: number; longest: number } {
  const set = new Set(completedDayIndices);
  let current = 0;
  for (let i = todayIdx; i > todayIdx - windowSize && i >= 0; i--) {
    if (set.has(i)) current++;
    else break;
  }
  const sorted = completedDayIndices
    .filter((d) => d >= todayIdx - windowSize && d <= todayIdx)
    .sort((a, b) => a - b);
  let longest = 0, temp = 0;
  let prev: number | null = null;
  for (const d of sorted) {
    if (prev === null || d === prev + 1) temp++;
    else { if (temp > longest) longest = temp; temp = 1; }
    prev = d;
  }
  if (temp > longest) longest = temp;
  return { current, longest };
}

// ─── Trigger generation (inline, pain-avoidance / coût de l’inaction) ─────────
// Titre court pour le header widget ; message = 1–2 phrases (affiché sous le titre côté iOS).

function makeTrigger(
  chainLen: number,
  todayDone: number,
  todayTotal: number,
  todayChainQualifies: boolean,
) {
  const allDone = todayDone >= todayTotal && todayTotal > 0;
  if (allDone && chainLen >= 7) {
    return {
      title: 'Légendaire',
      message: 'Vision : tu accumules des preuves que tu te tiens. Demain, même ligne.',
      emoji: '🏆',
      strength: 'strong',
    };
  }
  if (allDone) {
    return { title: 'Journée complète', message: 'Respire, tu as tenu. Pas de pression, juste de la clarté.', emoji: '✅', strength: 'medium' };
  }
  if (chainLen >= 3 && !todayChainQualifies) {
    return {
      title: 'Casser coûte plus cher',
      message: `Ta chaîne de ${chainLen} jours : rater aujourd’hui, c’est repartir de zéro émotionnellement. Deux minutes d’action pèsent moins qu’un soir de regret.`,
      emoji: '🔥',
      strength: 'strong',
    };
  }
  if (chainLen === 0) {
    return {
      title: 'L’inaction a un prix',
      message:
        'Rester figé, c’est t’entraîner à ne pas te faire confiance. Un passage ridiculement petit aujourd’hui coûte moins qu’un jour de plus sur la pente facile (distraction, report).',
      emoji: '⚡',
      strength: 'light',
    };
  }
  return {
    title: `Jour ${chainLen + 1} : ne pas rater le fil`,
    message:
      'L’inaction d’hier s’appelle moins « repos » que « dérive ». Un tout petit geste maintenant vaut mieux qu’une spirale d’impuissance ce soir.',
    emoji: '💪',
    strength: 'medium',
  };
}

function makeReward(chainLen: number, currentStreak: number, longestStreak: number) {
  if (chainLen >= 100) return { rewardType: 'streak_milestone', rewardLevel: 'epic', title: 'Centenaire', message: '100 jours!', emoji: '🌟' };
  if (chainLen >= 30) return { rewardType: 'streak_milestone', rewardLevel: 'high', title: 'Un mois', message: '30 jours consécutifs!', emoji: '🎯' };
  if (currentStreak > longestStreak && longestStreak > 0) {
    return { rewardType: 'new_record', rewardLevel: 'high', title: 'Nouveau record!', message: `${currentStreak} jours, ton meilleur.`, emoji: '🏅' };
  }
  if (chainLen >= 7) return { rewardType: 'streak_milestone', rewardLevel: 'medium', title: 'Une semaine', message: '7 jours sans pause.', emoji: '🔥' };
  return null;
}

// ─── Empty summary ───────────────────────────────────────────────────────────

function emptySummary(todayISO: string) {
  return {
    today: todayISO,
    streaks: { longest: 0, current: 0, byHabit: [] },
    todayRemaining: { count: 0, habits: [] },
    monthlyScore: { month: todayISO.slice(0, 7), score: 0, completedDays: 0, totalDaysWithHabits: 0 },
    weeklyStats: { weekStart: todayISO, completionRate: 0, days: [] },
    insight: {
      title: 'Pas de données',
      message: 'Tant que ce n’est pas lié, ton cerveau choisit la facilité ailleurs. Branche l’app pour verrouiller l’intention.',
    },
    chain: { length: 0, status: 'broken', pressure: false, calendar: [] },
    daily: null,
    trigger: {
      title: 'Lier, sinon ça s’érode',
      message: 'Sans lien, pas de miroir : facile d’oublier le coût d’inaction. Ouvre Vibes Arc et connecte l’appareil.',
      emoji: '📱',
      strength: 'light',
    },
    reward: null,
  };
}

// ─── Handler ─────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const deviceId = (req.query.deviceId as string | undefined)?.trim();
  if (!deviceId) return res.status(400).json({ error: 'Missing deviceId' });

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Supabase env vars not configured' });
  }

  try {
    const today = new Date();
    const todayIdx = todayDayIndex(); // même base que `_dayIndex` / summary
    const todayISO = dateToISO(today);

    if (todayIdx < 0) return res.status(200).json(emptySummary(todayISO));

    // 1) Résoudre device → user
    const { data: devRows, error: devErr } = await sbGet<Record<string, unknown>[]>(
      'device_widgets',
      { select: 'user_id', device_id: `eq.${deviceId}` }
    );
    if (devErr) return res.status(500).json({ error: 'device lookup failed', detail: devErr });

    const userId = devRows && devRows.length > 0
      ? (devRows[0].user_id as string | null)
      : null;

    if (!devRows || devRows.length === 0) {
      await sbPost(
        'device_widgets',
        { device_id: deviceId },
        'return=minimal,resolution=ignore-duplicates'
      );
    }

    if (!userId) return res.status(200).json(emptySummary(todayISO));

    // 2) Habitudes
    const { data: habits, error: hErr } = await sbGet<Record<string, unknown>[]>(
      'habits',
      { select: 'id,name,type,total_days,created_at', user_id: `eq.${userId}` }
    );
    if (hErr) return res.status(500).json({ error: 'habits failed', detail: hErr });
    if (!habits || habits.length === 0) return res.status(200).json(emptySummary(todayISO));

    const habitIds = habits.map((h) => h.id as number);
    const histStart = Math.max(0, todayIdx - 60);

    // 3) Progression
    const { data: progress, error: pErr } = await sbGet<Record<string, unknown>[]>(
      'habit_progress',
      {
        select: 'habit_id,day_index',
        'habit_id': `in.(${habitIds.join(',')})`,
        'day_index': `gte.${histStart}`,
        'completed': `eq.true`,
      }
    );
    if (pErr) return res.status(500).json({ error: 'progress failed', detail: pErr });

    const progressRows = progress || [];

    // 4) Calcul par habitude
    const progressByHabit: Record<number, number[]> = {};
    for (const id of habitIds) progressByHabit[id] = [];
    for (const row of progressRows) {
      const hid = row.habit_id as number;
      const di = row.day_index as number;
      if (progressByHabit[hid]) progressByHabit[hid].push(di);
    }

    let overallCurrent = 0, overallLongest = 0;
    const byHabit: { habitId: number; name: string; current: number; longest: number }[] = [];

    for (const h of habits) {
      const hid = h.id as number;
      const { current, longest } = computeStreaks(progressByHabit[hid] || [], todayIdx);
      if (current > overallCurrent) overallCurrent = current;
      if (longest > overallLongest) overallLongest = longest;
      byHabit.push({ habitId: hid, name: h.name as string, current, longest });
    }

    const habitsForChain: HabitForChain[] = habits.map((h) => ({
      id: h.id as number,
      created_at: (h.created_at as string | null | undefined) ?? null,
      total_days: h.total_days != null ? (h.total_days as number) : null,
    }));

    const progressForNeverBreak = progressRows.map((r) => ({
      habit_id: r.habit_id as number,
      day_index: r.day_index as number,
    }));

    // 5) Habitudes restantes aujourd'hui (éligibles au jour, comme summary)
    const completedTodayIds = new Set(
      progressRows.filter((r) => r.day_index === todayIdx).map((r) => r.habit_id as number),
    );
    const remainingHabits: { habitId: number; name: string; type: string }[] = [];
    for (let i = 0; i < habits.length; i++) {
      const h = habits[i];
      const hf = habitsForChain[i];
      if (!habitEligibleOnSummaryDay(hf, todayIdx)) continue;
      if (!completedTodayIds.has(h.id as number)) {
        remainingHabits.push({
          habitId: h.id as number,
          name: h.name as string,
          type: h.type as string,
        });
      }
    }

    // 6) Never Break the Chain : jour valide si ≥ 50 % des habitudes éligibles complétées ce jour-là
    const anyCompletionDaySet = new Set(progressRows.map((r) => r.day_index as number));
    const chainQualifiedIndices: number[] = [];
    for (let d = 0; d <= todayIdx; d++) {
      if (dayQualifiesForNeverBreak(habitsForChain, d, progressForNeverBreak)) {
        chainQualifiedIndices.push(d);
      }
    }
    const { current: chainLen } = computeStreaks(chainQualifiedIndices, todayIdx);
    const chainStatus = chainLen === 0 ? 'broken' : chainLen <= 3 ? 'fragile' : chainLen <= 10 ? 'stable' : 'strong';
    const chainQualifySet = new Set(chainQualifiedIndices);

    const todayChainQualifies = dayQualifiesForNeverBreak(habitsForChain, todayIdx, progressForNeverBreak);

    // Calendrier sur 14 jours (point = jour qualifiant Never Break)
    const calWindow = 14;
    const calendar: { date: string; completed: boolean }[] = [];
    for (let i = calWindow - 1; i >= 0; i--) {
      const idx = todayIdx - i;
      if (idx >= 0) {
        calendar.push({ date: dateToISO(dayIndexToDate(idx)), completed: chainQualifySet.has(idx) });
      }
    }

    // 7) Score mensuel (jour « actif » = au moins une habitude cochée — hors chaîne NB)
    const mStart = monthStartIdx(today);
    const mEnd = todayIdx;
    let mCompleted = 0;
    for (let i = mStart; i <= mEnd; i++) {
      if (anyCompletionDaySet.has(i)) mCompleted++;
    }
    const mTotal = mEnd - mStart + 1;
    const mScore = mTotal > 0 ? Math.round((mCompleted / mTotal) * 100) : 0;

    // 8) Score hebdomadaire
    const wStart = weekStartIdx(today);
    const wEnd = Math.min(todayIdx, wStart + 6);
    const wDays: { date: string; rate: number }[] = [];
    let wCompletedCount = 0;
    for (let i = wStart; i <= wEnd; i++) {
      const done = anyCompletionDaySet.has(i) ? 1 : 0;
      wCompletedCount += done;
      wDays.push({ date: dateToISO(dayIndexToDate(i)), rate: done });
    }
    const wRate = wDays.length > 0 ? wCompletedCount / wDays.length : 0;

    // 9) Trigger & reward
    const todayDone = completedTodayIds.size;
    const todayTotal = habits.length;
    const trigger = makeTrigger(chainLen, todayDone, todayTotal, todayChainQualifies);
    const reward = makeReward(chainLen, overallCurrent, overallLongest);

    // 10) Objectif du jour (widget « Série »)
    const daily = computeDaily(
      habits.map((h, i) => ({ ...habitsForChain[i], name: h.name as string, type: h.type as string })),
      progressForNeverBreak,
      todayIdx,
      wStart,
      histStart,
    );

    return res.status(200).json({
      today: todayISO,
      daily,
      streaks: { longest: overallLongest, current: overallCurrent, byHabit },
      todayRemaining: { count: remainingHabits.length, habits: remainingHabits },
      monthlyScore: {
        month: todayISO.slice(0, 7),
        score: mScore,
        completedDays: mCompleted,
        totalDaysWithHabits: mTotal,
      },
      weeklyStats: {
        weekStart: dateToISO(dayIndexToDate(wStart)),
        completionRate: wRate,
        days: wDays,
      },
      insight: { title: trigger.title, message: trigger.message },
      chain: {
        length: chainLen,
        status: chainStatus,
        pressure: chainLen >= 3 && !todayChainQualifies,
        calendar,
      },
      trigger,
      reward,
    });
  } catch (e) {
    return res.status(500).json({ error: 'Internal error', detail: String(e) });
  }
}
