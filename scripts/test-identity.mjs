/**
 * Fenêtre des signaux (passage à 2027) et calcul de progression d'identité.
 * Exécution : npm run test:identity
 */
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'identity-'));
const load = async (rel) => {
    const outfile = path.join(out, rel.replace(/\W/g, '_') + '.mjs');
    await build({ entryPoints: [path.join(root, rel)], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
    return import(pathToFileURL(outfile));
};

try {
    const copies = ['src/utils/habitWindow.ts', 'supabase/functions/_shared/habitWindow.ts', 'api/_habitWindow.ts'];
    const texts = copies.map((c) => readFileSync(path.join(root, c), 'utf8'));
    assert.ok(texts.every((t) => t === texts[0]), 'les 3 copies de habitWindow doivent être identiques');

    const { isOpenEnded, windowLength } = await load(copies[0]);
    const day = (y, m, d) => (Date.UTC(y, m - 1, d) - Date.UTC(2025, 9, 1)) / 86_400_000;
    assert.equal(day(2027, 1, 1), 457);
    assert.ok(isOpenEnded(457), 'fin 2026');
    assert.ok(isOpenEnded(822), 'fin 2027');
    assert.ok(isOpenEnded(1188), 'fin 2028 (année bissextile)');
    assert.ok(!isOpenEnded(456) && !isOpenEnded(459) && !isOpenEnded(21));
    // Un signal sans date de fin reste actif le 1er janvier 2027 et après.
    for (const idx of [day(2027, 1, 1), day(2027, 6, 1), day(2029, 3, 3)]) assert.ok(idx < windowLength(457, idx));
    // Avant la fin, rien ne change ; un défi à durée choisie garde sa fin.
    assert.equal(windowLength(457, day(2026, 12, 13)), 457);
    assert.equal(windowLength(459, day(2027, 6, 1)), 459);

    const { progressOf, proofDays, stageOf } = await load('src/utils/identityProgress.ts');
    const at = (...days) => { const progress = []; days.forEach((d) => { progress[d] = true; }); return { progress }; };
    const today = 100;
    const p = progressOf([at(100, 99, 71, 70, 41), at(100, 5)], today);
    assert.equal(p.current, 3, 'jours 71 à 100 : un jour compte une fois, même avec deux signaux');
    assert.equal(p.previous, 2, 'jours 41 à 70');
    assert.equal(p.weeks.length, 12);
    assert.deepEqual(p.weeks.at(-1), { from: 94, to: 100, days: 2 });
    assert.equal(proofDays([at(0)], -20, 3), 1, 'les index négatifs sont ignorés');
    assert.equal(progressOf([], today).current, 0);
    assert.deepEqual([0, 7, 8, 14, 15, 22, 23, 30].map(stageOf),
        ['Graine', 'Graine', 'Pousse', 'Pousse', 'S’installe', 'S’installe', 'Ancrée', 'Ancrée']);
    const { planEntry } = await load('src/utils/identityEntry.ts');
    const habit = (id, name, pillar, linked = []) => ({ id, name, pillar, linkedIdentities: linked });
    const list = [habit(1, 'Marcher ', 'action', [7]), habit(2, 'Méditation', 'pensee', []), habit(3, 'Lire', undefined, [7])];
    assert.deepEqual(planEntry(list, '   ', 7, 'action'), { kind: 'empty' });
    assert.deepEqual(planEntry(list, ' Ranger  le bureau ', 7, 'organisation'), { kind: 'create', name: 'Ranger le bureau' });
    assert.deepEqual(planEntry(list, 'marcher', 7, 'action'), { kind: 'already', name: 'Marcher' });
    assert.deepEqual(planEntry(list, 'marcher', 8, 'action'), { kind: 'link', habitId: 1, needsLink: true, needsPillar: false });
    assert.deepEqual(planEntry(list, 'lire', 7, 'action'), { kind: 'link', habitId: 3, needsLink: false, needsPillar: true });
    assert.deepEqual(planEntry(list, 'MÉDITATION', 7, 'action'), { kind: 'conflict', name: 'Méditation', pillar: 'pensee' });
    console.log('✅ fenêtre des signaux, progression et saisie par identité');
} finally {
    rmSync(out, { recursive: true, force: true });
}
