/** Créer ou modifier le symbole d'un désir : le signe, l'intention précise, l'émotion. */
import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Desire } from '@/types';
import type { DesireSymbol, SymbolColor, SymbolGlyphData, SymbolShape } from '@/types/desireSymbol';
import type { SymbolDraft } from '@/store/useSymbolStore';
import {
    ELEVATED_EMOTIONS,
    MAX_EMOTIONS,
    MAX_INTENTIONS,
    SYMBOL_COLORS,
    SYMBOL_SHAPES,
    colorOf,
    sameGlyph,
    suggestLetter,
} from '@/utils/symbols/symbolModel';
import DrawPad from './DrawPad';
import SymbolGlyph from './SymbolGlyph';

const KINDS: { key: SymbolGlyphData['kind']; label: string }[] = [
    { key: 'letter', label: 'Une lettre' },
    { key: 'shape', label: 'Une forme' },
    { key: 'drawing', label: 'Mon dessin' },
];

interface SymbolEditorProps {
    desire: Desire;
    symbol: DesireSymbol | null;
    /** Le symbole actuel a déjà des séances : changer sa forme les laisse derrière */
    hasSessions: boolean;
    onSave: (draft: SymbolDraft) => void;
    onCancel?: () => void;
}

const SymbolEditor: React.FC<SymbolEditorProps> = ({ desire, symbol, hasSessions, onSave, onCancel }) => {
    const initial = symbol?.glyph;
    const [kind, setKind] = useState<SymbolGlyphData['kind']>(initial?.kind ?? 'letter');
    const [letter, setLetter] = useState(initial?.kind === 'letter' ? initial.letter : suggestLetter(desire.title));
    const [shape, setShape] = useState<SymbolShape>(initial?.kind === 'shape' ? initial.shape : 'soleil');
    const [strokes, setStrokes] = useState<number[][]>(initial?.kind === 'drawing' ? initial.strokes : []);
    const [color, setColor] = useState<SymbolColor>(symbol?.color ?? 'violet');
    const [intentions, setIntentions] = useState<string[]>(symbol?.intentions ?? (desire.target ? [desire.target] : []));
    const [intentionDraft, setIntentionDraft] = useState('');
    const [emotions, setEmotions] = useState<string[]>(symbol?.emotions ?? []);
    const [emotionDraft, setEmotionDraft] = useState('');
    const [memory, setMemory] = useState(symbol?.memory ?? '');

    const glyph: SymbolGlyphData =
        kind === 'letter' ? { kind, letter } : kind === 'shape' ? { kind, shape } : { kind, strokes };
    const glyphReady = kind === 'letter' ? letter !== '' : kind === 'shape' || strokes.length > 0;
    const pendingEmotion = emotionDraft.trim();
    const ready = glyphReady && (emotions.length > 0 || pendingEmotion !== '');
    const restarts = hasSessions && !!symbol && glyphReady && !sameGlyph(symbol.glyph, glyph);

    const withItem = (list: string[], raw: string, max: number) => {
        const text = raw.trim();
        return text && list.length < max && !list.includes(text) ? [...list, text] : list;
    };
    const addIntention = () => {
        setIntentions(withItem(intentions, intentionDraft, MAX_INTENTIONS));
        setIntentionDraft('');
    };
    const addEmotion = () => {
        setEmotions(withItem(emotions, emotionDraft, MAX_EMOTIONS));
        setEmotionDraft('');
    };
    const toggleEmotion = (e: string) =>
        setEmotions(emotions.includes(e) ? emotions.filter((x) => x !== e) : withItem(emotions, e, MAX_EMOTIONS));

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (!ready) return;
        // Un texte tapé mais pas encore ajouté compte aussi.
        onSave({
            glyph,
            color,
            intentions: withItem(intentions, intentionDraft, MAX_INTENTIONS),
            emotions: withItem(emotions, emotionDraft, MAX_EMOTIONS),
            memory: memory.trim(),
        });
    };

    const onEnter = (action: () => void) => (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            action();
        }
    };

    return (
        <form onSubmit={submit} className="card grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 lg:gap-8">
            <div className="flex flex-col items-center lg:sticky lg:top-24 self-start w-full">
                <SymbolGlyph glyph={glyph} color={color} alive className="w-44 h-44 lg:w-56 lg:h-56" title="Aperçu du symbole" />
                <p className="text-sm font-medium text-slate-800 text-center mt-1">{desire.title}</p>
                {emotions.length > 0 && <p className="text-sm text-slate-500 text-center">{emotions.join(' · ')}</p>}
            </div>

            <div className="space-y-7 min-w-0">
                <fieldset>
                    <legend className="font-semibold text-slate-800">Le symbole</legend>
                    <p className="text-sm text-slate-500 mt-0.5">Assez simple pour le revoir les yeux fermés en une seconde.</p>
                    <div className="flex gap-1 mt-3 p-1 bg-slate-100 rounded-lg w-full sm:w-fit">
                        {KINDS.map((k) => (
                            <button
                                key={k.key}
                                type="button"
                                aria-pressed={kind === k.key}
                                onClick={() => setKind(k.key)}
                                className={`flex-1 sm:flex-none px-3 py-2 rounded-md text-sm font-medium transition ${kind === k.key ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                            >
                                {k.label}
                            </button>
                        ))}
                    </div>

                    <div className="mt-3">
                        {kind === 'letter' && (
                            <label className="flex items-center gap-3 text-sm text-slate-600">
                                <input
                                    value={letter}
                                    onChange={(e) => setLetter((Array.from(e.target.value.trim()).pop() ?? '').toUpperCase())}
                                    aria-label="Lettre du symbole"
                                    className="w-16 h-14 text-center text-2xl font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                                />
                                La première lettre de ton désir, ou une autre qui te parle.
                            </label>
                        )}
                        {kind === 'shape' && (
                            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                                {SYMBOL_SHAPES.map((s) => (
                                    <button
                                        key={s.key}
                                        type="button"
                                        aria-pressed={shape === s.key}
                                        aria-label={s.label}
                                        title={s.label}
                                        onClick={() => setShape(s.key)}
                                        className={`aspect-square rounded-lg border p-2 transition ${shape === s.key ? 'border-violet-500 bg-violet-50' : 'border-slate-200 hover:border-slate-400'}`}
                                    >
                                        <SymbolGlyph glyph={{ kind: 'shape', shape: s.key }} color={color} field={false} className="w-full h-full" />
                                    </button>
                                ))}
                            </div>
                        )}
                        {kind === 'drawing' && <DrawPad strokes={strokes} ink={colorOf(color).ink} onChange={setStrokes} />}
                    </div>

                    <div className="flex items-center gap-1 mt-3" role="group" aria-label="Couleur du symbole">
                        {SYMBOL_COLORS.map((c) => (
                            <button
                                key={c.key}
                                type="button"
                                aria-pressed={color === c.key}
                                aria-label={c.label}
                                title={c.label}
                                onClick={() => setColor(c.key)}
                                className="w-11 h-11 rounded-full flex items-center justify-center"
                            >
                                <span
                                    className={`w-7 h-7 rounded-full ${color === c.key ? 'ring-2 ring-offset-2 ring-slate-500' : ''}`}
                                    style={{ backgroundColor: c.ink }}
                                />
                            </button>
                        ))}
                    </div>
                    {restarts && (
                        <p className="mt-3 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                            Nouvelle forme, nouvelle association : le suivi repart de zéro pour ce désir.
                        </p>
                    )}
                </fieldset>

                <div>
                    <label htmlFor="symbol-intention" className="font-semibold text-slate-800">Ce que je veux, précisément</label>
                    <p className="text-sm text-slate-500 mt-0.5">Les conditions que ce symbole contient. {MAX_INTENTIONS} au plus.</p>
                    {intentions.length > 0 && (
                        <ul className="mt-3 space-y-1.5">
                            {intentions.map((text) => (
                                <li key={text} className="flex items-start gap-2 text-sm text-slate-700 bg-slate-50 rounded-lg pl-3 pr-1 py-1">
                                    <span className="flex-1 min-w-0 break-words py-1.5">{text}</span>
                                    <button
                                        type="button"
                                        onClick={() => setIntentions(intentions.filter((x) => x !== text))}
                                        aria-label={`Retirer « ${text} »`}
                                        className="p-2 text-slate-400 hover:text-slate-700"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {intentions.length < MAX_INTENTIONS && (
                        <div className="flex gap-2 mt-3">
                            <input
                                id="symbol-intention"
                                value={intentionDraft}
                                onChange={(e) => setIntentionDraft(e.target.value)}
                                onKeyDown={onEnter(addIntention)}
                                maxLength={160}
                                placeholder="Ex. : je travaille de chez moi, trois jours par semaine"
                                className="flex-1 min-w-0 px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                            />
                            <button type="button" onClick={addIntention} aria-label="Ajouter cette condition" className="px-3 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                </div>

                <fieldset>
                    <legend className="font-semibold text-slate-800">Ce que je ressentirai</legend>
                    <p className="text-sm text-slate-500 mt-0.5">
                        L’émotion du jour où c’est là. {MAX_EMOTIONS} au plus : une seule, bien nette, suffit.
                    </p>
                    <div className="flex flex-wrap gap-2 mt-3">
                        {[...ELEVATED_EMOTIONS, ...emotions.filter((e) => !ELEVATED_EMOTIONS.includes(e))].map((e) => {
                            const on = emotions.includes(e);
                            return (
                                <button
                                    key={e}
                                    type="button"
                                    aria-pressed={on}
                                    disabled={!on && emotions.length >= MAX_EMOTIONS}
                                    onClick={() => toggleEmotion(e)}
                                    className={`px-3 py-2 rounded-full border text-sm transition disabled:opacity-40 ${on ? 'bg-violet-600 border-violet-600 text-white' : 'border-slate-300 text-slate-700 hover:border-violet-400'}`}
                                >
                                    {e}
                                </button>
                            );
                        })}
                    </div>
                    {emotions.length < MAX_EMOTIONS && (
                        <div className="flex gap-2 mt-2 sm:max-w-xs">
                            <input
                                value={emotionDraft}
                                onChange={(e) => setEmotionDraft(e.target.value)}
                                onKeyDown={onEnter(addEmotion)}
                                maxLength={40}
                                aria-label="Une autre émotion"
                                placeholder="Une autre émotion"
                                className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                            />
                            <button type="button" onClick={addEmotion} aria-label="Ajouter cette émotion" className="px-3 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50">
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                    <label className="block mt-4 text-sm text-slate-600">
                        Un moment où tu l’as déjà ressentie, ou une scène qui la réveille (facultatif)
                        <textarea
                            value={memory}
                            onChange={(e) => setMemory(e.target.value)}
                            rows={2}
                            maxLength={400}
                            placeholder="Il te sera rappelé pendant la séance, pour faire monter l’émotion."
                            className="mt-1.5 w-full px-3 py-2.5 text-sm text-slate-800 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
                        />
                    </label>
                </fieldset>

                <div className="flex flex-wrap items-center gap-3">
                    <button type="submit" disabled={!ready} className="px-5 py-3 rounded-lg bg-violet-600 text-white font-medium hover:bg-violet-700 transition disabled:opacity-50">
                        {symbol ? 'Enregistrer' : 'Créer ce symbole'}
                    </button>
                    {onCancel && (
                        <button type="button" onClick={onCancel} className="px-4 py-3 rounded-lg text-slate-600 hover:bg-slate-100 transition">Annuler</button>
                    )}
                    {!ready && (
                        <p className="text-sm text-slate-500">
                            {!glyphReady ? (kind === 'drawing' ? 'Dessine ton symbole pour continuer.' : 'Choisis une lettre pour continuer.') : 'Choisis au moins une émotion pour continuer.'}
                        </p>
                    )}
                </div>
            </div>
        </form>
    );
};

export default SymbolEditor;
