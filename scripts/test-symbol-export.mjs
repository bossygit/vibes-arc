/**
 * Téléchargement du symbole : le GIF se relit pixel pour pixel, noms de fichiers, souffle sans à-coup.
 * Exécution : npm run test:symbol-export
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = mkdtempSync(path.join(tmpdir(), 'symbol-export-'));

/** Décodeur écrit à part, d'après la spécification GIF89a. */
function decode(bytes) {
    const word = (i) => bytes[i] | (bytes[i + 1] << 8);
    assert.equal(String.fromCharCode(...bytes.slice(0, 6)), 'GIF89a');
    const size = [word(6), word(8)];
    const palette = [...bytes.slice(13, 19)];
    let p = 19;
    const frames = [];
    let loops = null, control = null;
    for (;;) {
        const tag = bytes[p++];
        if (tag === 0x3b) break;
        if (tag === 0x21) {
            const label = bytes[p++];
            if (label === 0xf9) control = { flags: bytes[p + 1], delay: word(p + 2), transparent: bytes[p + 4] };
            if (label === 0xff) loops = word(p + 14);
            while (bytes[p] !== 0) p += bytes[p] + 1;
            p++;
            continue;
        }
        assert.equal(tag, 0x2c);
        p += 9;
        const min = bytes[p++];
        const data = [];
        while (bytes[p] !== 0) { data.push(...bytes.slice(p + 1, p + 1 + bytes[p])); p += bytes[p] + 1; }
        p++;
        const clear = 1 << min, end = clear + 1;
        let width = min + 1, table, previous = null, bit = 0;
        const pixels = [];
        const reset = () => { table = Array.from({ length: clear + 2 }, (_, i) => [i]); width = min + 1; previous = null; };
        reset();
        for (;;) {
            let code = 0;
            for (let i = 0; i < width; i++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
            if (code === clear) { reset(); continue; }
            if (code === end) break;
            const entry = table[code] ?? [...previous, previous[0]];
            for (const v of entry) pixels.push(v);
            if (previous && table.length < 4096) { table.push([...previous, entry[0]]); if (table.length === 1 << width && width < 12) width++; }
            previous = entry;
        }
        frames.push({ pixels, ...control });
    }
    return { size, palette, frames, loops };
}

try {
    const load = async (file) => {
        const outfile = path.join(out, `${path.basename(file)}.mjs`);
        await build({ entryPoints: [path.join(root, file)], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', alias: { '@': path.join(root, 'src') } });
        return import(pathToFileURL(outfile));
    };
    const { GifWriter } = await load('src/utils/symbols/gif.ts');
    const m = await load('src/utils/symbols/symbolExport.ts');

    // Vide, plein, rayures et bruit : le bruit remplit le dictionnaire et force sa remise à zéro
    const width = 160, height = 150, n = width * height;
    let seed = 7;
    const noise = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed > 1073741824 ? 1 : 0; };
    const frames = [Uint8Array.from({ length: n }, () => 0), Uint8Array.from({ length: n }, () => 1), Uint8Array.from({ length: n }, (_, i) => (i % 7 < 3 ? 1 : 0)), Uint8Array.from({ length: n }, noise)];
    const gif = new GifWriter({ width, height, color: '#c4b5fd', delay: 10 });
    for (const f of frames) gif.addFrame(f);
    const back = decode(gif.finish());
    assert.deepEqual(back.size, [width, height]);
    assert.deepEqual(back.palette, [0xc4, 0xb5, 0xfd, 0xc4, 0xb5, 0xfd]);
    assert.equal(back.loops, 0, 'boucle sans fin');
    assert.equal(back.frames.length, 4);
    back.frames.forEach((f, i) => {
        assert.deepEqual([f.delay, f.transparent, f.flags & 1, f.flags >> 2], [10, 0, 1, 2]);
        assert.deepEqual(f.pixels, [...frames[i]], `image ${i}`);
    });
    // Toutes les longueurs courtes : la fin du flux tombe sur chaque changement de taille de code
    for (let len = 1; len < 700; len++) {
        const pixels = Uint8Array.from({ length: len }, noise);
        const g = new GifWriter({ width: len, height: 1, color: '#ffffff', delay: 10 });
        g.addFrame(pixels);
        assert.deepEqual(decode(g.finish()).frames[0].pixels, [...pixels], `longueur ${len}`);
    }

    assert.equal(m.exportFileName('Une voiture neuve !', 'png'), 'Symbole - Une voiture neuve.png');
    assert.equal(m.exportFileName('L’élégance / 100 %', 'gif'), 'Symbole - L élégance 100.gif');
    assert.equal(m.exportFileName('✨', 'png'), 'Symbole.png');

    const start = m.breathAt(0), half = m.breathAt(0.5), end = m.breathAt(1);
    assert.ok(Math.abs(start.scale - 0.95) < 1e-9 && Math.abs(half.scale - 1.04) < 1e-9 && half.rotation === 5);
    assert.ok(Math.abs(end.scale - start.scale) < 1e-9, 'la boucle se referme');
    assert.equal(m.exportColor('or', 'blanc'), '#ffffff');

    console.log('✓ Téléchargement du symbole : tous les tests passent');
} finally {
    rmSync(out, { recursive: true, force: true });
}
