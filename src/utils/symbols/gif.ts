/**
 * Encodeur GIF animé minimal : une seule couleur sur fond transparent, en boucle.
 * Le GIF ne connaît pas la demi-transparence : chaque pixel est plein ou vide.
 */

/** Images de `width × height` pixels, chacun à 0 (vide) ou 1 (couleur). */
export interface GifOptions {
    width: number;
    height: number;
    /** « #rrggbb » */
    color: string;
    /** Durée d'une image, en centièmes de seconde */
    delay: number;
}

const MIN_CODE_SIZE = 2;
const CLEAR = 1 << MIN_CODE_SIZE;
const END = CLEAR + 1;

class ByteBuffer {
    private data = new Uint8Array(1 << 16);
    length = 0;
    push(byte: number) {
        if (this.length === this.data.length) {
            const bigger = new Uint8Array(this.data.length * 2);
            bigger.set(this.data);
            this.data = bigger;
        }
        this.data[this.length++] = byte;
    }
    word(value: number) { this.push(value & 255); this.push((value >> 8) & 255); }
    text(value: string) { for (const c of value) this.push(c.charCodeAt(0)); }
    bytes() { return this.data.slice(0, this.length); }
}

/** Compression LZW du GIF. L'arbre des séquences tient dans un tableau : quatre suites possibles par code. */
function writeLzw(out: ByteBuffer, pixels: Uint8Array) {
    const next = new Uint16Array(4096 * 4);
    let codeSize = MIN_CODE_SIZE + 1;
    let free = END + 1;
    let bits = 0;
    let bitCount = 0;
    const block = new Uint8Array(255);
    let blockLength = 0;

    const flushBlock = () => {
        if (blockLength === 0) return;
        out.push(blockLength);
        for (let i = 0; i < blockLength; i++) out.push(block[i]);
        blockLength = 0;
    };
    const byte = (value: number) => {
        block[blockLength++] = value;
        if (blockLength === 255) flushBlock();
    };
    const emit = (code: number) => {
        bits |= code << bitCount;
        bitCount += codeSize;
        while (bitCount >= 8) { byte(bits & 255); bits >>>= 8; bitCount -= 8; }
    };

    out.push(MIN_CODE_SIZE);
    emit(CLEAR);
    let current = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
        const pixel = pixels[i];
        const known = next[current * 4 + pixel];
        if (known !== 0) { current = known; continue; }
        emit(current);
        if (free === 4096) {
            emit(CLEAR);
            next.fill(0);
            codeSize = MIN_CODE_SIZE + 1;
            free = END + 1;
        } else {
            if (free === 1 << codeSize) codeSize++;
            next[current * 4 + pixel] = free++;
        }
        current = pixel;
    }
    emit(current);
    // Le décodeur ajoute encore une entrée en lisant ce dernier code.
    if (free === 1 << codeSize && codeSize < 12) codeSize++;
    emit(END);
    if (bitCount > 0) byte(bits & 255);
    flushBlock();
    out.push(0);
}

export class GifWriter {
    private out = new ByteBuffer();

    constructor(private options: GifOptions) {
        const { width, height, color } = options;
        const rgb = parseInt(color.slice(1), 16);
        const { out } = this;
        out.text('GIF89a');
        out.word(width);
        out.word(height);
        out.push(0xf0); // palette de deux couleurs
        out.push(0);
        out.push(0);
        // Le vide a la même teinte que le trait : un logiciel qui lisse les bords ne crée pas de liseré noir.
        for (let i = 0; i < 2; i++) { out.push((rgb >> 16) & 255); out.push((rgb >> 8) & 255); out.push(rgb & 255); }
        out.push(0x21); out.push(0xff); out.push(11);
        out.text('NETSCAPE2.0');
        out.push(3); out.push(1); out.word(0); out.push(0); // boucle sans fin
    }

    addFrame(pixels: Uint8Array) {
        const { out, options } = this;
        out.push(0x21); out.push(0xf9); out.push(4);
        out.push((2 << 2) | 1); // effacer avant l'image suivante, index transparent
        out.word(options.delay);
        out.push(0); // l'index 0 est transparent
        out.push(0);
        out.push(0x2c);
        out.word(0); out.word(0); out.word(options.width); out.word(options.height);
        out.push(0);
        writeLzw(out, pixels);
    }

    finish(): Uint8Array {
        this.out.push(0x3b);
        return this.out.bytes();
    }
}
