/**
 * Le symbole en fichier image, fond transparent : PNG fixe ou GIF animé (le champ respire, dix secondes en boucle).
 * Dessiné directement sur un canvas, pour garder la police de l'application dans les lettres.
 */
import type { SymbolColor, SymbolGlyphData } from '@/types/desireSymbol';
import { GifWriter } from './gif';
import { FIELD_RINGS, SYMBOL_SHAPES, colorOf, strokePath } from './symbolModel';

export type ExportFormat = 'png' | 'gif';
/** blanc · clair : la couleur du symbole pour une image sombre · fonce : pour une image claire */
export type ExportTone = 'blanc' | 'clair' | 'fonce';

export interface ExportOptions {
    format: ExportFormat;
    tone: ExportTone;
    /** Avec les lignes ondulées autour */
    field: boolean;
    /** 0 à 1 ; le GIF est toujours plein */
    opacity: number;
}

export const PNG_SIZE = 1080;
export const GIF_SIZE = 600;
const FRAMES = 100;
const FRAME_DELAY = 10; // centièmes de seconde : dix secondes en tout, comme à l'écran

export function exportColor(color: SymbolColor, tone: ExportTone): string {
    if (tone === 'blanc') return '#ffffff';
    return tone === 'clair' ? colorOf(color).glow : colorOf(color).ink;
}

/** « Une voiture neuve ! » → « Symbole - Une voiture neuve.png » */
export function exportFileName(title: string, format: ExportFormat): string {
    const clean = title.replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
    return `Symbole${clean ? ` - ${clean}` : ''}.${format}`;
}

/** Taille et rotation (en degrés) d'une ligne du champ, `turn` allant de 0 à 1 sur un souffle. */
export function breathAt(turn: number): { scale: number; rotation: number } {
    const wave = (1 - Math.cos(turn * Math.PI * 2)) / 2;
    return { scale: 0.95 + 0.09 * wave, rotation: 5 * wave };
}

interface Drawing {
    glyph: SymbolGlyphData;
    ink: string;
    field: boolean;
    font: string;
    /** Absent = champ immobile, à sa taille normale */
    turn?: number;
    /** Lignes du champ aussi pleines que le symbole */
    solidField?: boolean;
}

function draw(ctx: CanvasRenderingContext2D, size: number, { glyph, ink, field, font, turn, solidField }: Drawing) {
    const [origin, side] = field ? [0, 200] : [44, 112];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.setTransform(size / side, 0, 0, size / side, (-origin * size) / side, (-origin * size) / side);
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (field) {
        FIELD_RINGS.forEach((ring, i) => {
            const { scale, rotation } = turn === undefined ? { scale: 1, rotation: 0 } : breathAt(turn + i * 0.06);
            ctx.save();
            ctx.translate(100, 100);
            ctx.rotate((rotation * Math.PI) / 180);
            ctx.scale(scale, scale);
            ctx.translate(-100, -100);
            ctx.globalAlpha = solidField ? 1 : ring.opacity;
            ctx.lineWidth = ring.width;
            ctx.stroke(new Path2D(ring.path));
            ctx.restore();
        });
    }

    if (glyph.kind === 'letter') {
        ctx.font = `600 78px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(glyph.letter, 100, 128);
        return;
    }
    ctx.save();
    ctx.translate(58, 58);
    ctx.scale(0.84, 0.84);
    ctx.lineWidth = 5.5;
    const paths = glyph.kind === 'shape' ? [SYMBOL_SHAPES.find((s) => s.key === glyph.shape)?.path ?? ''] : glyph.strokes.map(strokePath);
    for (const path of paths) ctx.stroke(new Path2D(path));
    ctx.restore();
}

function canvasOf(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas indisponible');
    return { canvas, ctx };
}

const nextTask = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

/** Prépare le fichier. Renvoie null si `cancelled` devient vrai en route. */
export async function exportSymbol(glyph: SymbolGlyphData, color: SymbolColor, options: ExportOptions, cancelled: () => boolean): Promise<Blob | null> {
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    if (glyph.kind === 'letter') await document.fonts?.load(`600 78px ${font}`, glyph.letter).catch(() => undefined);
    const drawing: Drawing = { glyph, ink: exportColor(color, options.tone), field: options.field, font };

    if (options.format === 'png') {
        const { canvas, ctx } = canvasOf(PNG_SIZE);
        draw(ctx, PNG_SIZE, drawing);
        // Sur l'ensemble déjà dessiné : là où deux traits se croisent, la transparence reste égale.
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'destination-in';
        ctx.globalAlpha = options.opacity;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, PNG_SIZE, PNG_SIZE);
        const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/png'); });
        if (!blob) throw new Error('Image vide');
        return cancelled() ? null : blob;
    }

    const { ctx } = canvasOf(GIF_SIZE);
    const gif = new GifWriter({ width: GIF_SIZE, height: GIF_SIZE, color: drawing.ink, delay: FRAME_DELAY });
    const pixels = new Uint8Array(GIF_SIZE * GIF_SIZE);
    // Sans le champ, rien ne bouge : une image suffit.
    const frames = options.field ? FRAMES : 1;
    for (let f = 0; f < frames; f++) {
        draw(ctx, GIF_SIZE, { ...drawing, turn: options.field ? f / frames : undefined, solidField: true });
        const { data } = ctx.getImageData(0, 0, GIF_SIZE, GIF_SIZE);
        for (let i = 0; i < pixels.length; i++) pixels[i] = data[i * 4 + 3] >= 112 ? 1 : 0;
        gif.addFrame(pixels);
        if (f % 4 === 3) await nextTask();
        if (cancelled()) return null;
    }
    return new Blob([gif.finish() as BlobPart], { type: 'image/gif' });
}
