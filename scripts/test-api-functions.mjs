/**
 * Fonctions Vercel : chacune doit se charger seule.
 * Sur Vercel, un import de fichier local (`./_x`) compile mais plante à l'exécution
 * (ERR_MODULE_NOT_FOUND) : le site se déploie sans erreur et l'app iOS ne reçoit plus rien.
 * Ici, chaque fonction est compilée sans regrouper les fichiers, puis chargée par Node.
 * Exécution : npm run test:api
 */
import { transformSync } from 'esbuild';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL ||= 'http://supabase.test';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const api = path.join(root, 'api');
// Dans node_modules : les paquets npm restent accessibles, et git ignore le dossier.
const out = path.join(root, 'node_modules/.cache/test-api-functions');
const read = (file) => readFileSync(path.join(api, file), 'utf8');

try {
    const functions = readdirSync(api, { recursive: true })
        .filter((f) => f.endsWith('.ts') && !f.includes('node_modules') && !f.split(path.sep).some((part) => part.startsWith('_')));
    assert.ok(functions.length > 0 && functions.length <= 12, `${functions.length} fonctions : Vercel Hobby en accepte 12`);

    for (const file of functions) {
        const target = path.join(out, file.replace(/\.ts$/, '.mjs'));
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, transformSync(read(file), { loader: 'ts', format: 'esm' }).code);
        const module = await import(pathToFileURL(target)).catch((error) => {
            throw new Error(`api/${file} ne se charge pas : ${error.message}`);
        });
        assert.equal(typeof module.default, 'function', `api/${file} doit exporter un handler`);
    }

    // Les copies intégrées restent identiques à l'original
    const canonical = read('_habitWindow.ts');
    const code = canonical.slice(canonical.indexOf('const CALENDAR_START')).replaceAll('export ', '').trim();
    for (const file of ['chat.ts', 'push/cron.ts', 'widgets/v2.ts']) {
        assert.ok(read(file).includes(code), `api/${file} : copie de _habitWindow.ts à mettre à jour`);
    }

    console.log(`✓ API : les ${functions.length} fonctions se chargent`);
} finally {
    rmSync(out, { recursive: true, force: true });
}
