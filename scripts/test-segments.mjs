/**
 * Segment Intending : journée type, prochain moment, retour en un geste, bilan.
 * Exécution : npm run test:segments
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'segments-'));

try {
    const outfile = path.join(out, 'model.mjs');
    await build({ entryPoints: [path.join(root, 'src/utils/segments/segmentDay.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', alias: { '@': path.join(root, 'src') } });
    const m = await import(pathToFileURL(outfile));

    const at = (h, min = 0, day = 27) => new Date(2026, 11, day, h, min);
    let id = 0;
    const entry = (key, when, extra = {}) => ({ id: ++id, date: '', segmentKey: key, segmentLabel: key, intentions: [], chosenIntention: 'x', createdAt: when.toISOString(), ...extra });
    const day = m.DEFAULT_DAY;
    const nextKey = (entries, now) => m.viewDay(day, entries, now).next?.key ?? null;

    // Prochain moment : suit l'heure, saute ce qui est posé, laisse ce qui est passé
    assert.equal(nextKey([], at(5)), 'wake');
    assert.equal(nextKey([], at(6, 50)), 'wake', 'encore possible pendant une heure');
    assert.equal(nextKey([], at(7, 5)), 'work_arrival');
    assert.equal(nextKey([entry('work_arrival', at(7, 5))], at(7, 10)), 'return_home');
    assert.equal(nextKey([entry('work_arrival', at(7, 5, 26))], at(7, 10)), 'work_arrival', 'hier ne compte pas');
    assert.equal(nextKey([], at(23, 30)), null);
    assert.equal(nextKey([entry('wake', at(0, 20))], at(5)), 'work_arrival', 'une intention à 0 h 20 compte pour aujourd’hui');

    // Moments libres
    const visit = entry('custom', at(12), { segmentLabel: 'Visite' });
    assert.deepEqual(m.viewDay(day, [visit], at(13)).extras, [visit]);
    const withVisit = [...day, { key: 'custom', label: 'visite ', time: '12:00' }];
    assert.equal(m.viewDay(withVisit, [visit], at(13)).extras.length, 0);
    assert.deepEqual(m.viewDay(withVisit, [], at(13)).rows.map((r) => r.segment.time), ['06:00', '08:30', '12:00', '17:30', '22:00']);

    // Phrases : une par moment et par ressenti
    for (const f of m.WANTED_FEELINGS) for (const k of [...Object.keys(m.USUAL_TIMES), 'custom']) assert.match(m.draftIntention(k, f), new RegExp(`avec ${f}[,.]`));

    // Retour : un geste, un mot facultatif ; les anciens textes libres restent lisibles
    assert.equal(m.composeOutcome('Autrement', ' fatigué '), 'Autrement : fatigué');
    assert.deepEqual(m.readOutcome('Autrement : fatigué'), { outcome: 'Autrement', note: 'fatigué' });
    assert.deepEqual(m.readOutcome('Comme voulu'), { outcome: 'Comme voulu', note: '' });
    assert.deepEqual(m.readOutcome('Super réunion'), { outcome: null, note: 'Super réunion' });
    const first = entry('wake', at(6));
    assert.equal(m.readyForOutcome(first, [first], at(6, 10)), false);
    assert.equal(m.readyForOutcome(first, [first], at(6, 30)), true);
    assert.equal(m.readyForOutcome(first, [first, entry('work_arrival', at(6, 5))], at(6, 10)), true);

    assert.equal(m.stillFresh(entry('wake', at(6, 0, 26)), at(23)), true);
    assert.equal(m.stillFresh(entry('wake', at(23, 0, 25)), at(0, 5)), false);

    // Bilan
    assert.deepEqual(
        m.summarizeWeek([entry('wake', at(6, 0, 27), { outcome: 'Comme voulu' }), entry('wake', at(6, 0, 21), { outcome: 'Autrement : x' }), entry('wake', at(6, 0, 25), { outcome: 'texte libre' }), entry('wake', at(6, 0, 20), { outcome: 'Comme voulu' })], at(12)),
        { segments: 3, rated: 2, wanted: 1 },
    );

    console.log('✓ Segment Intending : tous les tests passent');
} finally {
    rmSync(out, { recursive: true, force: true });
}
