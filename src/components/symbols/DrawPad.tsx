/** Dessin libre du symbole, au doigt, au stylet ou à la souris. */
import React, { useRef, useState } from 'react';
import { Eraser, Undo2 } from 'lucide-react';
import { MAX_DRAWING_POINTS } from '@/utils/symbols/symbolModel';
import { strokePath } from './SymbolGlyph';

const MIN_STEP = 1.2;

const DrawPad: React.FC<{ strokes: number[][]; ink: string; onChange: (strokes: number[][]) => void }> = ({ strokes, ink, onChange }) => {
    const svgRef = useRef<SVGSVGElement>(null);
    const drawing = useRef<number[] | null>(null);
    const [live, setLive] = useState<number[] | null>(null);

    const point = (e: React.PointerEvent): [number, number] => {
        const box = svgRef.current!.getBoundingClientRect();
        const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
        return [clamp(((e.clientX - box.left) / box.width) * 100), clamp(((e.clientY - box.top) / box.height) * 100)];
    };

    const finish = () => {
        const stroke = drawing.current;
        drawing.current = null;
        setLive(null);
        if (!stroke) return;
        const used = strokes.reduce((n, s) => n + s.length / 2, 0);
        const room = Math.max(0, MAX_DRAWING_POINTS - used) * 2;
        if (room > 0) onChange([...strokes, stroke.slice(0, room)]);
    };

    return (
        <div className="space-y-2">
            <svg
                ref={svgRef}
                viewBox="0 0 100 100"
                className="w-full max-w-[260px] aspect-square rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 touch-none cursor-crosshair"
                fill="none"
                stroke={ink}
                strokeWidth={5.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                role="img"
                aria-label="Zone de dessin du symbole"
                onPointerDown={(e) => {
                    if (drawing.current || !e.isPrimary) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drawing.current = point(e);
                    setLive([...drawing.current]);
                }}
                onPointerMove={(e) => {
                    const stroke = drawing.current;
                    if (!stroke || !e.isPrimary) return;
                    const [x, y] = point(e);
                    if (Math.hypot(x - stroke[stroke.length - 2], y - stroke[stroke.length - 1]) < MIN_STEP) return;
                    stroke.push(x, y);
                    setLive([...stroke]);
                }}
                onPointerUp={finish}
                onPointerCancel={finish}
            >
                {strokes.map((s, i) => <path key={i} d={strokePath(s)} />)}
                {live && <path d={strokePath(live)} />}
            </svg>
            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={() => onChange(strokes.slice(0, -1))}
                    disabled={strokes.length === 0}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                    <Undo2 className="w-4 h-4" aria-hidden /> Annuler le trait
                </button>
                <button
                    type="button"
                    onClick={() => onChange([])}
                    disabled={strokes.length === 0}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                    <Eraser className="w-4 h-4" aria-hidden /> Effacer
                </button>
            </div>
        </div>
    );
};

export default DrawPad;
