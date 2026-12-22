/**
 * POST /api/widgets/check
 *
 * Coche ou décoche une habitude pour aujourd'hui depuis l'app iOS native.
 * Authentification : deviceId (App Group partagé widget ↔ app).
 *
 * Body JSON :
 *   { "deviceId": string, "habitId": number, "completed": boolean }
 *
 * Retour :
 *   { "ok": true, "completed": boolean, "dayIndex": number }
 *
 * Teachability Index (widget iOS) — même route : Vercel Hobby est limité à
 * 12 fonctions, et elles sont toutes prises.
 *   GET  ?op=teachability&deviceId=…  → { desires: [{ id, title }], checks: [{ desireId, date, learn, change }] }
 *   POST { op: "teachability", deviceId, desireId, date, learn, change }  (desireId 0 = en général)
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';

const START_DATE = new Date(Date.UTC(2025, 9, 1)); // 1er octobre 2025 UTC

function todayDayIndex(): number {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return Math.floor((today.getTime() - START_DATE.getTime()) / 86_400_000);
}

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
      Prefer: 'return=minimal',
    },
  };
}

async function sbGet<T = unknown>(
  url: string,
  headers: Record<string, string>
): Promise<{ data: T | null; error: string | null }> {
  try {
    const r = await fetch(url, { headers });
    if (!r.ok) return { data: null, error: await r.text() };
    return { data: (await r.json()) as T, error: null };
  } catch (e) {
    return { data: null, error: String(e) };
  }
}

// ─── Teachability Index ─────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const TEACHABILITY_HISTORY_DAYS = 30;

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Note de 0 à 10, ou null tant qu'elle n'est pas donnée. */
const isNote = (v: unknown): v is number | null =>
  v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 10);

async function resolveUser(deviceId: string): Promise<{ userId: string | null; error: string | null }> {
  const { url, headers } = sbHeaders();
  const { data, error } = await sbGet<{ user_id: string | null }[]>(
    `${url}/rest/v1/device_widgets?select=user_id&device_id=eq.${encodeURIComponent(deviceId)}`,
    headers
  );
  return { userId: data?.[0]?.user_id ?? null, error };
}

async function handleTeachability(req: VercelRequest, res: VercelResponse, input: Record<string, unknown>) {
  const deviceId = typeof input.deviceId === 'string' ? input.deviceId.trim() : '';
  if (!deviceId) return res.status(400).json({ error: 'Missing deviceId' });

  const { desireId, date, learn, change } = input;
  if (req.method === 'POST') {
    if (typeof desireId !== 'number' || !Number.isInteger(desireId) || desireId < 0) {
      return res.status(400).json({ error: 'Invalid desireId' });
    }
    if (!isNote(learn) || !isNote(change)) return res.status(400).json({ error: 'Notes must be 0-10 or null' });
    // Le jour est celui du téléphone (fuseau local) ; une note donnée hors réseau peut arriver quelques jours après.
    const time = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date) : NaN;
    if (Number.isNaN(time) || isoDay(time) !== date) return res.status(400).json({ error: 'Invalid date' });
    const age = Date.parse(isoDay(Date.now())) - time;
    if (age < -DAY_MS || age > TEACHABILITY_HISTORY_DAYS * DAY_MS) {
      return res.status(400).json({ error: 'Date out of range' });
    }
  }

  const { userId, error: devErr } = await resolveUser(deviceId);
  if (devErr) return res.status(500).json({ error: 'Device lookup failed', detail: devErr });
  if (!userId) return res.status(403).json({ error: 'Device not linked to any account' });

  const { url, headers } = sbHeaders();

  if (req.method === 'GET') {
    const since = isoDay(Date.now() - TEACHABILITY_HISTORY_DAYS * DAY_MS);
    const [desires, checks] = await Promise.all([
      // select=* : la colonne `status` n'existe pas sur toutes les bases.
      sbGet<{ id: number; title: string; status?: string | null }[]>(
        `${url}/rest/v1/desires?select=*&user_id=eq.${userId}&order=created_at.desc`, headers),
      sbGet<{ desire_id: number; date: string; learn: number | null; change: number | null }[]>(
        `${url}/rest/v1/teachability_checks?select=desire_id,date,learn,change&user_id=eq.${userId}&date=gte.${since}&order=date.asc`, headers),
    ]);
    if (desires.error || checks.error) {
      return res.status(500).json({ error: 'Teachability read failed', detail: desires.error ?? checks.error });
    }
    return res.status(200).json({
      desires: (desires.data ?? []).filter((d) => d.status !== 'closed').map((d) => ({ id: d.id, title: d.title })),
      checks: (checks.data ?? []).map((c) => ({ desireId: c.desire_id, date: c.date, learn: c.learn, change: c.change })),
    });
  }

  if (desireId !== 0) {
    const { data, error } = await sbGet<{ id: number }[]>(
      `${url}/rest/v1/desires?select=id&id=eq.${desireId}&user_id=eq.${userId}`, headers);
    if (error) return res.status(500).json({ error: 'Desire lookup failed', detail: error });
    if (!data?.length) return res.status(404).json({ error: 'Desire not found' });
  }

  const r = await fetch(`${url}/rest/v1/teachability_checks?on_conflict=user_id,desire_id,date`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      user_id: userId, desire_id: desireId, date, learn, change, updated_at: new Date().toISOString(),
    }),
  });
  if (!r.ok) return res.status(500).json({ error: 'Teachability write failed', detail: await r.text() });
  return res.status(200).json({ ok: true });
}

// ─── Handler ─────────────────────────────────────────────────────────────────

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET' && req.query?.op === 'teachability') {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(503).json({ error: 'Supabase env vars not configured' });
    }
    return handleTeachability(req, res, req.query);
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: 'Supabase env vars not configured' });
  }

  // Parse body
  let body: { op?: string; deviceId?: string; habitId?: number; completed?: boolean };
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
  } catch {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  if (body.op === 'teachability') return handleTeachability(req, res, body as Record<string, unknown>);

  const { deviceId, habitId, completed } = body;

  if (!deviceId || typeof deviceId !== 'string') {
    return res.status(400).json({ error: 'Missing deviceId' });
  }
  if (typeof habitId !== 'number') {
    return res.status(400).json({ error: 'Missing habitId (number)' });
  }
  if (typeof completed !== 'boolean') {
    return res.status(400).json({ error: 'Missing completed (boolean)' });
  }

  const { url, headers } = sbHeaders();

  // 1. Résoudre deviceId → userId
  const { data: devRows, error: devErr } = await sbGet<{ user_id: string }[]>(
    `${url}/rest/v1/device_widgets?select=user_id&device_id=eq.${encodeURIComponent(deviceId)}`,
    headers
  );
  if (devErr || !devRows?.length || !devRows[0].user_id) {
    return res.status(403).json({ error: 'Device not linked to any account' });
  }
  const userId = devRows[0].user_id;

  // 2. Vérifier que l'habitude appartient bien à cet utilisateur
  const { data: habitRows, error: habitErr } = await sbGet<{ id: number }[]>(
    `${url}/rest/v1/habits?select=id&id=eq.${habitId}&user_id=eq.${userId}`,
    headers
  );
  if (habitErr || !habitRows?.length) {
    return res.status(403).json({ error: 'Habit not found or not owned by this device' });
  }

  const dayIndex = todayDayIndex();
  const now = new Date().toISOString();

  // 3. Upsert dans habit_progress
  // On cherche d'abord si une ligne existe pour (habit_id, day_index)
  const { data: existing, error: existErr } = await sbGet<{ id: number }[]>(
    `${url}/rest/v1/habit_progress?select=id&habit_id=eq.${habitId}&day_index=eq.${dayIndex}`,
    headers
  );

  if (existErr) {
    return res.status(500).json({ error: 'Failed to query habit_progress', detail: existErr });
  }

  let writeError: string | null = null;

  if (existing && existing.length > 0) {
    // UPDATE
    const rowId = existing[0].id;
    const r = await fetch(
      `${url}/rest/v1/habit_progress?id=eq.${rowId}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          completed,
          completed_at: completed ? now : null,
          updated_at: now,
        }),
      }
    );
    if (!r.ok) writeError = await r.text();
  } else {
    // INSERT
    const r = await fetch(`${url}/rest/v1/habit_progress`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        habit_id: habitId,
        day_index: dayIndex,
        completed,
        completed_at: completed ? now : null,
        created_at: now,
        updated_at: now,
      }),
    });
    if (!r.ok) writeError = await r.text();
  }

  if (writeError) {
    return res.status(500).json({ error: 'Failed to update habit_progress', detail: writeError });
  }

  return res.status(200).json({ ok: true, completed, dayIndex });
}
