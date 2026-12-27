/** Le symbole d'un désir, entouré de deux lignes ondulées (le « champ » : intention et émotion). */
import React from 'react';
import type { SymbolColor, SymbolGlyphData } from '@/types/desireSymbol';
import { FIELD_RINGS, SYMBOL_SHAPES, colorOf, strokePath } from '@/utils/symbols/symbolModel';

interface SymbolGlyphProps {
    glyph: SymbolGlyphData;
    color: SymbolColor;
    /** Couleur lumineuse, pour un fond sombre */
    onDark?: boolean;
    field?: boolean;
    /** Le champ respire (≈ 6 cycles par minute) */
    alive?: boolean;
    glyphOpacity?: number;
    fieldOpacity?: number;
    /** Texte lu par les lecteurs d'écran ; absent = décoratif */
    title?: string;
    className?: string;
}

const SymbolGlyph: React.FC<SymbolGlyphProps> = ({
    glyph, color, onDark = false, field = true, alive = false, glyphOpacity = 1, fieldOpacity = 1, title, className = '',
}) => {
    const c = colorOf(color);
    const ink = onDark ? c.glow : c.ink;
    return (
        <svg
            viewBox={field ? '0 0 200 200' : '44 44 112 112'}
            className={className}
            fill="none"
            stroke={ink}
            strokeLinecap="round"
            strokeLinejoin="round"
            role={title ? 'img' : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
        >
            {field && (
                <g style={{ opacity: fieldOpacity, transition: 'opacity 2.5s ease' }}>
                    <path d={FIELD_RINGS[0].path} strokeWidth={FIELD_RINGS[0].width} opacity={FIELD_RINGS[0].opacity} className={alive ? 'symbol-field' : undefined} />
                    <path d={FIELD_RINGS[1].path} strokeWidth={FIELD_RINGS[1].width} opacity={FIELD_RINGS[1].opacity} className={alive ? 'symbol-field symbol-field-outer' : undefined} />
                </g>
            )}
            <g style={{ opacity: glyphOpacity, transition: 'opacity 2s ease' }}>
                {glyph.kind === 'letter' ? (
                    <text x={100} y={128} textAnchor="middle" fontSize={78} fontWeight={600} fill={ink} stroke="none">
                        {glyph.letter}
                    </text>
                ) : (
                    <g transform="translate(58 58) scale(0.84)" strokeWidth={5.5}>
                        {glyph.kind === 'shape'
                            ? <path d={SYMBOL_SHAPES.find((s) => s.key === glyph.shape)?.path} />
                            : glyph.strokes.map((points, i) => <path key={i} d={strokePath(points)} />)}
                    </g>
                )}
            </g>
        </svg>
    );
};

export default SymbolGlyph;
