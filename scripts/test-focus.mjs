/**
 * Focus 17/68 : paliers tenus, solide, échelle émotionnelle, fusion entre appareils, bilan.
 * Exécution : npm run test:focus
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'focus-'));

try {
    const outfile = path.join(out, 'model.mjs');
    await build({ entryPoints: [path.join(root, 'src/utils/focus/focusSession.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', alias: { '@': path.join(root, 'src') } });
    const m = await import(pathToFileURL(outfile));

    // En s'arrêtant, on garde les paliers tenus d'affilée
    assert.deepEqual([0, 16.9, 17, 40, 51, 68].map(m.tierFor), [0, 0, 1, 2, 3, 4]);
    assert.deepEqual([5, 17, 33.9, 66, 68].map(m.heldSeconds), [0, 17, 17, 51, 68]);

    // Solide : 4 paliers = une face, même en plusieurs fois ; rien ne s'efface
    assert.deepEqual(m.engrave([], 0, 4, 4), { faces: [0], quarters: 0, completed: false });
    assert.deepEqual(m.engrave([0], 0, 1, 4), { faces: [0], quarters: 1, completed: false });
    assert.deepEqual(m.engrave([0], 3, 2, 4), { faces: [0, 1], quarters: 1, completed: false });
    assert.deepEqual(m.engrave([2, 0], 0, 4, 4).faces, [2, 0, 1], 'première face libre');
    assert.deepEqual(m.engrave([0, 1, 2], 2, 4, 4), { faces: [0, 1, 2, 3], quarters: 2, completed: true });
    assert.deepEqual(m.engrave([0, 1, 2, 3], 2, 4, 4), { faces: [0], quarters: 2, completed: false }, 'un solide fini recommence');

    // Échelle
    assert.equal(m.feelingLabel(22), 'Peur');
    assert.equal(m.feelingLabel(null), null);
    assert.equal(m.stepsUp({ before: 22, after: 10 }), 4);
    assert.equal(m.stepsUp({ before: 7, after: 14 }), -3);
    assert.equal(m.stepsUp({ before: 7, after: null }), null);
    assert.notDeepEqual(m.suggestedThoughts(22), m.suggestedThoughts(5));
    for (const f of m.FEELINGS) assert.equal(m.suggestedThoughts(f.score).length, 3);

    // Désir au cœur du solide : le choix explicite, sinon le sujet s'il est le titre d'un désir
    const desires = [{ id: 1, title: 'Ma maison' }, { id: 2, title: 'Écrire un livre' }];
    assert.equal(m.heartDesireId(2, 'Ma maison', desires), 2, 'le choix passe avant le sujet');
    assert.equal(m.heartDesireId(undefined, '  ma maison ', desires), 1);
    assert.equal(m.heartDesireId(undefined, 'Un sujet libre', desires), null);
    assert.equal(m.heartDesireId(9, 'Écrire un livre', desires), 2, 'désir disparu ou sans symbole : on retombe sur le sujet');
    assert.equal(m.heartDesireId(undefined, '', []), null);

    // Contradictions : mots entiers seulement, jamais pendant qu'on écrit « maison »
    assert.deepEqual(m.findDoubts('Je veux avancer, mais c’est trop dur.'), ['mais', 'c’est trop dur']);
    assert.deepEqual(m.findDoubts('mais'), [], 'mot pas encore terminé');
    assert.deepEqual(m.findDoubts('J’aime ma maison, le maïs et désormais tout va. '), []);
    assert.deepEqual(m.findDoubts('Mais je n’y arrive pas !'), ['mais', 'je n’y arrive pas']);
    assert.deepEqual(m.findDoubts("j'ai peur, je n'ai plus peur."), ['j’ai peur']);

    // Sujets faciles : trois par jour, différents le lendemain
    const today = m.easySubjects(new Date(2026, 11, 27));
    assert.equal(new Set(today).size, 3);
    assert.ok(!m.easySubjects(new Date(2026, 11, 28)).some((t) => today.includes(t)));

    // Pensée gardée : jours distincts, depuis le jour du choix
    const held = (day, h, thought = 'La mer') => ({ id: `${day}${h}`, startedAt: new Date(2026, 11, day, h).toISOString(), thought, seconds: 17, milestoneReached: 1, text: '', before: null, after: null });
    assert.equal(m.daysHeld([held(20, 9), held(25, 9), held(25, 18), held(26, 0), held(27, 9, 'la mer '), held(27, 9, 'Autre')], { thought: 'La mer', since: '2026-12-25' }), 3);

    // Lignes Supabase : anciennes (sans les nouvelles colonnes) et nouvelles
    const old = m.rowToSession({ id: 'a', started_at: '2026-11-24T12:15:18Z', duration_seconds: '68', milestone_reached: 4, intention_label: 'Morning ' });
    assert.equal(old.thought, 'Morning');
    assert.equal(old.before, null);
    const s = { id: 'b', startedAt: '2026-12-27T08:00:00.000Z', thought: 'Je respire', seconds: 34, milestoneReached: 2, text: '', before: 14, after: 7 };
    assert.deepEqual(m.rowToSession(m.sessionToRow(s)), s);
    assert.ok(!('before_level' in m.sessionToBaseRow(s)));

    // Fusion : la version complète gagne, dans les deux sens
    const bare = { ...s, before: null, after: null };
    assert.deepEqual(m.mergeSessions([s], [bare]), [s]);
    assert.deepEqual(m.mergeSessions([bare], [s]), [s]);
    assert.deepEqual(m.sessionsToPush([s, old], [old], true), [s]);
    assert.deepEqual(m.sessionsToPush([s], [bare], true), [s], 'détails manquants là-bas');
    assert.deepEqual(m.sessionsToPush([s], [bare], false), [], 'sans la migration, rien à renvoyer en boucle');

    // Bilan
    const now = new Date(2026, 11, 27, 20);
    const at = (day, extra) => ({ ...s, id: `${day}-${Math.random()}`, startedAt: new Date(2026, 11, day, 0, 30).toISOString(), ...extra });
    const sum = m.summarize([at(27), at(27, { after: 14 }), at(21), at(20), at(26, { milestoneReached: 0 }), at(25, { thought: 'je RESPIRE', before: 22, after: 7 })], now);
    assert.equal(sum.total, 5);
    assert.equal(sum.week.sessions, 4, '7 jours, aujourd’hui compris ; une séance à 0 h 30 compte le bon jour');
    assert.equal(sum.days.length, 28);
    assert.equal(sum.days[27].date, '2026-12-27');
    assert.equal(sum.days[27].tiers, 4);
    assert.equal(sum.activeDays, 4);
    assert.equal(sum.rated.lifted, 4);
    assert.equal(sum.lifting.length, 1, 'même pensée, majuscules ignorées');
    assert.equal(sum.lifting[0].sessions, 5);
    assert.equal(sum.recent.length, 1);
    assert.equal(m.summarize([], now).total, 0);

    console.log('✓ Focus 17/68 : tous les tests passent');
} finally {
    rmSync(out, { recursive: true, force: true });
}
