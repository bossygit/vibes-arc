/**
 * Symbole & émotion : déroulé de séance, force du lien, fusion entre appareils, lignes Supabase.
 * Exécution : npm run test:symbols
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'symbols-'));

try {
    const outfile = path.join(out, 'model.mjs');
    await build({ entryPoints: [path.join(root, 'src/utils/symbols/symbolModel.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
    const m = await import(pathToFileURL(outfile));

    // Lettre proposée
    assert.equal(m.suggestLetter('Être en paix avec mon passé'), 'P');
    assert.equal(m.suggestLetter('Générer 10 000 000 FCFA'), 'G');
    assert.equal(m.suggestLetter('L’élégance'), 'E');
    assert.equal(m.suggestLetter('10 000'), 'A');

    // Déroulé : l'émotion précède toujours le symbole, et une coupure précède le test
    const steps = m.buildTimeline('association', 3);
    const phases = steps.map((s) => s.phase);
    assert.deepEqual(phases, ['arrive', 'feel', 'see', 'inner', 'feel', 'see', 'inner', 'feel', 'see', 'inner', 'reset', 'alone']);
    assert.equal(m.timelineDuration(steps), 230_000);
    assert.equal(m.stepIndexAt(steps, 0), 0);
    assert.equal(m.stepIndexAt(steps, 20_000), 1, 'une étape finit à sa borne');
    assert.equal(m.stepIndexAt(steps, 229_999), 11);
    assert.equal(m.stepIndexAt(steps, 230_000), -1);
    assert.deepEqual(m.buildTimeline('recall', 0).map((s) => s.phase), ['alone']);

    // Force du lien
    const session = (i, alone, day, mode = 'association') => ({
        id: `s${i}`, symbolId: 'a', desireId: 1, mode, cycles: 3, before: 2, alone, note: '', endedAt: new Date(2026, 11, day, 9).toISOString(),
    });
    assert.deepEqual(m.linkStats('a', []), { associations: 0, recalls: 0, strength: null, change: null, days: 0, state: 'new' });
    const strongOneDay = [9, 9, 9, 9, 9, 9].map((n, i) => session(i, n, 1));
    assert.equal(m.linkStats('a', strongOneDay).state, 'building', 'une seule journée ne suffit pas');
    const rising = [2, 3, 4, 6, 7, 9].map((n, i) => session(i, n, i + 1));
    const stats = m.linkStats('a', [...rising].reverse());
    assert.equal(stats.strength, 7.3);
    assert.equal(stats.change, 4.3);
    assert.equal(stats.days, 6);
    assert.equal(stats.state, 'anchored');
    assert.equal(m.linkStats('b', rising).state, 'new', 'les séances d’un ancien symbole ne comptent pas');

    // Fusion : la version la plus récente gagne, une suppression se propage, formats de date mêlés
    const base = {
        id: 'a', desireId: 1, glyph: { kind: 'letter', letter: 'P' }, color: 'or', intentions: ['x'], emotions: ['Paix'],
        memory: '', createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', deletedAt: null,
    };
    const deleted = { ...base, updatedAt: '2026-12-02T08:00:00+00:00', deletedAt: '2026-12-02T08:00:00+00:00' };
    for (const merged of [m.mergeSymbols([base], [deleted]), m.mergeSymbols([deleted], [base])]) {
        assert.equal(merged.length, 1);
        assert.equal(m.symbolForDesire(1, merged), null);
    }
    assert.equal(m.symbolForDesire(1, [base, { ...base, id: 'b', updatedAt: '2026-12-03T08:00:00.000Z' }]).id, 'b');
    assert.equal(m.mergeSymbolSessions(rising, rising.slice(2)).length, 6);

    // Aller-retour Supabase, et lignes abîmées ignorées
    assert.deepEqual(m.rowToSymbol(m.symbolToRow(base)), base);
    const drawing = { ...base, glyph: { kind: 'drawing', strokes: [[1, 2, 3.5, 4]] } };
    assert.deepEqual(m.rowToSymbol(JSON.parse(JSON.stringify(m.symbolToRow(drawing)))), drawing);
    assert.deepEqual(m.rowToSession(m.sessionToRow(rising[0])), rising[0]);
    assert.equal(m.rowToSymbol({ ...m.symbolToRow(base), glyph: { kind: 'shape', shape: 'inconnu' } }), null);
    assert.equal(m.rowToSession({ ...m.sessionToRow(rising[0]), alone_score: 42 }), null);

    assert.ok(m.sameGlyph({ kind: 'letter', letter: 'P' }, { kind: 'letter', letter: 'P' }));
    assert.ok(!m.sameGlyph({ kind: 'letter', letter: 'P' }, { kind: 'shape', shape: 'cercle' }));

    console.log('✓ Symbole & émotion : tous les tests passent');
} finally {
    rmSync(out, { recursive: true, force: true });
}
