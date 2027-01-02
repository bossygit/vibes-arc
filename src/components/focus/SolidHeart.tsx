/** Le symbole d'un désir, en fondu au centre d'un solide terminé. */
import React from 'react';
import { motion } from 'framer-motion';
import SymbolGlyph from '@/components/symbols/SymbolGlyph';
import type { DesireSymbol } from '@/types/desireSymbol';

interface SolidHeartProps {
    /** Absent : le solide est affiché seul */
    symbol: DesireSymbol | null;
    children: React.ReactNode;
}

const SolidHeart: React.FC<SolidHeartProps> = ({ symbol, children }) => (
    <div className="relative inline-block">
        {children}
        {symbol && (
            // Le centre du solide est à 53 % de la hauteur du dessin ; le glisser passe à travers.
            <motion.div
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 2.5, ease: 'easeOut' }}
                className="pointer-events-none absolute left-1/2 top-[53%] w-[52%] aspect-square"
                style={{ x: '-50%', y: '-50%' }}
            >
                <div className="h-full w-full rounded-full bg-[#1e1450]/85">
                    <SymbolGlyph glyph={symbol.glyph} color={symbol.color} onDark alive title="Le symbole de ton désir" className="h-full w-full" />
                </div>
            </motion.div>
        )}
    </div>
);

export default SolidHeart;
