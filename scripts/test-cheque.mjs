/**
 * Chèques d'abondance : un nouveau chèque chaque jour, montants en toutes lettres.
 * Exécution : npm run test:cheque
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'cheque-'));

try {
    const load = async (file, name) => {
        const outfile = path.join(out, name);
        await build({ entryPoints: [path.join(root, file)], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', alias: { '@': path.join(root, 'src') } });
        return import(pathToFileURL(outfile));
    };
    const g = await load('src/data/moneyMindsetGame.ts', 'game.mjs');
    const w = await load('src/utils/amountInWords.ts', 'words.mjs');

    const words = {
        1: 'un', 21: 'vingt et un', 71: 'soixante et onze', 77: 'soixante-dix-sept', 80: 'quatre-vingts', 81: 'quatre-vingt-un',
        91: 'quatre-vingt-onze', 100: 'cent', 200: 'deux cents', 201: 'deux cent un', 1000: 'mille', 1500: 'mille cinq cents',
        75000: 'soixante-quinze mille', 80000: 'quatre-vingt mille', 200000: 'deux cent mille', 1000000: 'un million',
        2500000: 'deux millions cinq cent mille', 200000000: 'deux cents millions', 3000000000: 'trois milliards',
    };
    for (const [n, text] of Object.entries(words)) assert.equal(w.numberInWords(Number(n)), text);
    assert.equal(w.amountInWords(75000, 'FCFA'), 'Soixante-quinze mille francs CFA');
    assert.equal(w.amountInWords(1000000, 'FCFA'), 'Un million de francs CFA');
    assert.equal(w.amountInWords(2000000, 'EUR'), 'Deux millions d’euros');

    const check = (day, date) => ({ day, date, checkAmount: 1000, expenses: [], totalSpent: 1000, isCompleted: true });
    const old = { ...g.initializeMoneyMindsetState(), isStarted: true, currentDay: 13, dailyChecks: { 13: check(13, '2026-12-25') } };

    // Données existantes : le chèque de la veille laisse la place à celui du jour, sans rien perdre
    const next = g.receiveTodaysCheck(old, '2026-12-26');
    assert.equal(next.currentDay, 14);
    assert.deepEqual(next.dailyChecks, old.dailyChecks);
    assert.equal(g.getCurrentDayInfo(next).date, '2026-12-26');
    assert.equal(g.receiveTodaysCheck(next, '2026-12-26'), next, 'un seul chèque par jour');
    assert.equal(g.receiveTodaysCheck(next, '2026-12-27').currentDay, 15);
    assert.equal(g.receiveTodaysCheck(next, '2027-01-10').currentDay, 15, 'une absence ne saute pas de chèques');

    // Chèque commencé aujourd'hui : on y reste
    assert.equal(g.receiveTodaysCheck(old, '2026-12-25').currentDay, 13);
    // Retour sur un ancien jour : le lendemain, on reçoit bien la suite
    assert.equal(g.receiveTodaysCheck({ ...next, currentDay: 3 }, '2026-12-26').currentDay, 3);
    assert.equal(g.receiveTodaysCheck({ ...next, currentDay: 3 }, '2026-12-27').currentDay, 15);
    // Jeu non commencé
    const fresh = g.initializeMoneyMindsetState();
    assert.equal(g.receiveTodaysCheck(fresh, '2026-12-26'), fresh);

    console.log('✓ Chèques d’abondance : tous les tests passent');
} finally {
    rmSync(out, { recursive: true, force: true });
}
