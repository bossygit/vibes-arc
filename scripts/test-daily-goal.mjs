/**
 * Objectif du jour (57 %) et série du widget iOS « Série », via /api/widgets/v2.
 * Supabase est simulé : aucun accès réseau.
 * Exécution : npm run test:daily-goal
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

process.env.TZ = 'UTC';
process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'daily-goal-'));
const DAY = 86_400_000;
const START = Date.UTC(2025, 9, 1);
const RealDate = Date;

/** Fige « maintenant » pour ne pas dépendre du jour d'exécution. */
function freeze(iso) {
    const now = RealDate.parse(iso);
    globalThis.Date = class extends RealDate {
        constructor(...a) { super(...(a.length ? a : [now])); }
        static now() { return now; }
    };
    return Math.floor((now - START) / DAY);
}

try {
    const outfile = path.join(out, 'v2.mjs');
    await build({ entryPoints: [path.join(root, 'api/widgets/v2.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
    const { default: handler } = await import(pathToFileURL(outfile));

    const call = async (habits, progress, linked = true) => {
        globalThis.fetch = async (url) => {
            const table = new URL(url).pathname.split('/').pop();
            const rows = { device_widgets: [{ user_id: linked ? 'u' : null }], habits, habit_progress: progress }[table];
            return { ok: true, json: async () => rows, text: async () => '' };
        };
        let body, status;
        const res = { setHeader() {}, status(s) { status = s; return this; }, json(b) { body = b; return this; } };
        await handler({ method: 'GET', query: { deviceId: 'd' } }, res);
        assert.equal(status, 200, JSON.stringify(body));
        return body;
    };
    const habit = (id, extra = {}) => ({ id, name: `H${id} `, type: 'start', total_days: 457, created_at: '2026-01-20T10:00:00Z', ...extra });
    const done = (day, n) => Array.from({ length: n }, (_, k) => ({ habit_id: k + 1, day_index: day }));

    const T = freeze('2026-12-23T14:00:00Z'); // mercredi
    const h14 = Array.from({ length: 14 }, (_, k) => habit(k + 1));

    // 57 % de 14 = 7,98 → 8 ; 7 ne suffit pas, 8 suffit
    let d = (await call(h14, done(T, 7))).daily;
    assert.deepEqual([d.goal, d.total, d.done, d.reached, d.streak], [8, 14, 7, false, 0]);
    d = (await call(h14, done(T, 8))).daily;
    assert.deepEqual([d.done, d.reached, d.streak], [8, true, 1]);

    // La série d'hier survit tant que la journée n'est pas finie
    const past = [...done(T - 1, 8), ...done(T - 2, 9), ...done(T - 3, 7), ...done(T - 4, 8)];
    assert.equal((await call(h14, past)).daily.streak, 2);
    assert.equal((await call(h14, [...past, ...done(T, 8)])).daily.streak, 3);
    // Un jour sous l'objectif la casse
    assert.equal((await call(h14, done(T - 2, 14))).daily.streak, 0);

    // Semaine du lundi au dimanche
    d = (await call(h14, past)).daily;
    assert.equal(d.week.length, 7);
    assert.equal(d.week[0].date, '2026-12-21');
    assert.deepEqual(d.week.map((x) => x.reached), [true, true, false, false, false, false, false]);
    assert.deepEqual(d.week.map((x) => x.isToday), [false, false, true, false, false, false, false]);
    assert.deepEqual(d.week.map((x) => x.isFuture), [false, false, false, true, true, true, true]);

    // À faire d'abord, la plus souvent cochée en tête, les faites à la fin
    d = (await call([habit(1), habit(2), habit(3)], [
        { habit_id: 3, day_index: T - 1 }, { habit_id: 3, day_index: T - 2 },
        { habit_id: 2, day_index: T - 1 }, { habit_id: 1, day_index: T },
    ])).daily;
    assert.deepEqual(d.habits.map((x) => [x.habitId, x.done]), [[3, false], [2, false], [1, true]]);
    assert.equal(d.habits[0].name, 'H3');

    // Une habitude terminée ou pas encore créée ne compte pas dans l'objectif
    d = (await call([habit(1), habit(2, { total_days: 21 }), habit(3, { created_at: '2026-12-22T10:00:00Z' })], done(T, 1))).daily;
    assert.deepEqual([d.total, d.goal], [2, 2]);
    assert.equal(d.week[0].goal, 1);

    // Dimanche : la semaine affichée reste celle qui se termine
    freeze('2026-12-27T20:00:00Z');
    d = (await call(h14, [])).daily;
    assert.deepEqual([d.week[0].date, d.week[6].date, d.week[6].isToday], ['2026-12-21', '2026-12-27', true]);

    // Passage à 2027 : les habitudes sans date de fin continuent
    const T27 = freeze('2027-01-02T09:00:00Z');
    d = (await call(h14, done(T27 - 1, 8))).daily;
    assert.deepEqual([d.total, d.streak], [14, 1]);

    // Appareil non lié et compte sans habitude
    assert.equal((await call(h14, [], false)).daily, null);
    assert.equal((await call([], [])).daily, null);

    console.log('test:daily-goal OK');
} finally {
    globalThis.Date = RealDate;
    rmSync(out, { recursive: true, force: true });
}
