/**
 * Carnet d'appréciation : lecture depuis le Journal, conseils, jours difficiles, bilan.
 * Exécution : npm run test:appreciation
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'appreciation-'));

try {
    const outfile = path.join(out, 'model.mjs');
    await build({ entryPoints: [path.join(root, 'src/utils/appreciation/appreciation.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', alias: { '@': path.join(root, 'src') } });
    const m = await import(pathToFileURL(outfile));

    let id = 0;
    const entry = (day, content, prompt) => ({ id: ++id, date: `2026-12-${day}`, content, prompt, createdAt: `2026-12-${day}T19:00:00.000Z` });
    const note = (day, quality, content = `fait ${quality}`) => entry(day, content, m.proofPrompt(quality));
    const now = new Date(2026, 11, 27, 20);

    // Seules les pages du carnet sortent du Journal, la plus récente d'abord
    const proofs = m.readProofs([note('20', 'Courage'), entry('21', 'libre'), entry('22', 'autre', 'Comment te sens-tu ?'), entry('23', 'Ça va aller.', m.friendPrompt()), note('27', 'Patience'), note('26', 'Courage', '  ')]);
    assert.deepEqual(proofs.map((p) => p.quality), ['Patience', 'Mots d’ami', 'Courage']);
    assert.deepEqual(proofs.map((p) => p.friend), [false, true, false]);

    // Le conseil vise ce qui diminue ou ce qui est trop grand, jamais une vraie preuve
    assert.equal(m.adviceFor('J’avais peur, mais j’ai appelé quand même'), null);
    assert.equal(m.adviceFor('Je suis allé courir sous la pluie'), null);
    assert.equal(m.adviceFor('J’ai toujours répondu à mon frère'), null);
    assert.match(m.adviceFor('J’ai médité, mais c’est normal'), /diminue/);
    assert.match(m.adviceFor('J’ai aidé, ce n’est rien'), /diminue/);
    assert.match(m.adviceFor('Je suis formidable'), /petit et précis/);

    // Jour difficile : trois pages passées, de qualités différentes, qui tournent d'un jour à l'autre
    const many = m.readProofs([note('27', 'Calme'), ...['Courage', 'Courage', 'Courage', 'Patience', 'Humour', 'Foi'].map((q, i) => note(String(20 + i), q))]);
    for (let d = 0; d < 7; d++) {
        const picked = m.proofsForHardDay(many, new Date(2026, 11, 27 + d, 20));
        assert.equal(picked.length, 3);
        assert.equal(new Set(picked.map((p) => p.quality)).size, 3, 'qualités différentes');
    }
    assert.ok(m.proofsForHardDay(many, now).every((p) => p.date !== '2026-12-27'), 'pas celle du jour');
    assert.notDeepEqual(m.proofsForHardDay(many, now).map((p) => p.id), m.proofsForHardDay(many, new Date(2026, 11, 28, 20)).map((p) => p.id));
    assert.equal(m.proofsForHardDay([], now).length, 0);
    assert.equal(m.proofsForHardDay(m.readProofs([note('27', 'Calme')]), now).length, 1, 'à défaut, celle du jour');
    const same = m.proofsForHardDay(m.readProofs(['20', '21', '22', '23'].map((d) => note(d, 'Courage'))), now);
    assert.equal(new Set(same.map((p) => p.id)).size, 3, 'jamais deux fois la même page');

    // Bilan : les mots d'ami comptent comme page, pas comme qualité
    const s = m.summarizeNotebook(proofs, now);
    assert.deepEqual([s.total, s.today, s.daysThisWeek], [3, 1, 2]);
    assert.deepEqual(s.qualities.map((q) => `${q.label} ${q.count}`), ['Courage 1', 'Patience 1']);
    assert.equal(m.shownBy('Courage'), 'Ça montre mon courage.');

    console.log('✓ Carnet d’appréciation : tous les tests passent');
} finally {
    rmSync(out, { recursive: true, force: true });
}
