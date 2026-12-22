/**
 * Teachability Index : lecture et écriture via /api/widgets/check.
 * Supabase est simulé : aucun accès réseau.
 * Exécution : npm run test:teachability
 */
import { build } from 'esbuild';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'teachability-'));
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

try {
    const outfile = path.join(out, 'check.mjs');
    await build({ entryPoints: [path.join(root, 'api/widgets/check.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
    const { default: handler } = await import(pathToFileURL(outfile));

    const tables = {
        device_widgets: [{ device_id: 'd', user_id: 'u' }, { device_id: 'libre', user_id: null }],
        // Sans colonne `status`, comme la base actuelle, et avec.
        desires: [{ id: 1, title: 'Paix', user_id: 'u' }, { id: 2, title: 'Gagné', user_id: 'u', status: 'closed' }, { id: 3, title: 'Autre compte', user_id: 'x' }],
        teachability_checks: [],
        habits: [{ id: 7, user_id: 'u' }],
        habit_progress: [],
    };
    const writes = [];
    globalThis.fetch = async (raw, init = {}) => {
        const url = new URL(raw);
        const table = url.pathname.split('/').pop();
        if (init.method === 'POST') {
            const row = JSON.parse(init.body);
            writes.push({ table, row, conflict: url.searchParams.get('on_conflict'), prefer: init.headers.Prefer });
            if (table === 'teachability_checks') {
                const same = (r) => r.user_id === row.user_id && r.desire_id === row.desire_id && r.date === row.date;
                tables[table] = [...tables[table].filter((r) => !same(r)), row];
            }
            return { ok: true, json: async () => [], text: async () => '' };
        }
        const rows = tables[table].filter((r) => [...url.searchParams].every(([k, v]) => !v.startsWith('eq.') || String(r[k]) === v.slice(3)));
        return { ok: true, json: async () => rows, text: async () => '' };
    };
    const call = async (method, input) => {
        let status, body;
        const res = { setHeader() {}, status(s) { status = s; return this; }, json(b) { body = b; return this; } };
        await handler({ method, query: method === 'GET' ? input : {}, body: method === 'POST' ? input : undefined }, res);
        return { status, body };
    };
    const post = (extra) => call('POST', { op: 'teachability', deviceId: 'd', desireId: 1, date: day(0), learn: 9, change: 3, ...extra });
    const get = (deviceId = 'd') => call('GET', { op: 'teachability', deviceId });

    // Écriture, correction le même jour, une seule note, indice général
    assert.equal((await post()).status, 200);
    assert.equal((await post({ change: 4 })).status, 200);
    assert.equal((await post({ desireId: 0, learn: 0, change: null })).status, 200);
    assert.equal(writes[0].conflict, 'user_id,desire_id,date');
    assert.match(writes[0].prefer, /merge-duplicates/);

    const read = await get();
    assert.equal(read.status, 200);
    assert.deepEqual(read.body.desires, [{ id: 1, title: 'Paix' }], 'ni désir clos, ni désir d’un autre compte');
    assert.deepEqual(read.body.checks, [
        { desireId: 1, date: day(0), learn: 9, change: 4 },
        { desireId: 0, date: day(0), learn: 0, change: null },
    ]);

    // Dates : fuseau en avance ou en retard, note hors réseau ; le reste est refusé
    for (const offset of [1, -1, -20]) assert.equal((await post({ date: day(offset) })).status, 200, `jour ${offset}`);
    for (const date of [day(2), day(-31), '2026-02-31', 'hier', undefined]) assert.equal((await post({ date })).status, 400, String(date));

    // Entrées invalides et droits
    for (const bad of [{ learn: 11 }, { learn: -1 }, { change: 2.5 }, { change: '7' }, { learn: undefined }, { desireId: -1 }, { desireId: '1' }, { deviceId: '' }]) {
        assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await post({ desireId: 3 })).status, 404, 'le désir d’un autre compte');
    assert.equal((await post({ deviceId: 'libre' })).status, 403);
    assert.equal((await get('inconnu')).status, 403);

    // Cocher une habitude fonctionne toujours comme avant
    const habit = await call('POST', { deviceId: 'd', habitId: 7, completed: true });
    assert.equal(habit.status, 200);
    assert.equal(writes.at(-1).table, 'habit_progress');
    assert.equal((await call('GET', { deviceId: 'd' })).status, 405);

    // Vercel Hobby : 12 fonctions au plus, sinon le déploiement échoue
    const functions = readdirSync(path.join(root, 'api'), { recursive: true }).filter((f) => f.endsWith('.ts') && !f.split(path.sep).some((s) => s.startsWith('_')) && !f.includes('node_modules'));
    assert.ok(functions.length <= 12, `${functions.length} fonctions dans api/`);

    console.log('✓ Teachability Index : tous les tests passent');
} finally {
    rmSync(out, { recursive: true, force: true });
}
