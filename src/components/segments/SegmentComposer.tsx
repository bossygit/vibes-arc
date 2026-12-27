/**
 * Poser une intention en une vingtaine de secondes : comment je veux vivre ce moment, puis une phrase.
 * L'IA et l'émotion du moment sont des aides, jamais un passage obligé.
 */
import React, { useState } from 'react';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useFocusStore } from '@/store/useFocusStore';
import { proposeSegmentIntentions } from '@/services/segmentIntendingService';
import FeelingPicker from '@/components/focus/FeelingPicker';
import FocusRunner from '@/components/focus/FocusRunner';
import { useFocusPractice } from '@/components/focus/useFocusPractice';
import { easySubjects } from '@/utils/focus/focusSession';
import { HEAVY_ABOVE, WANTED_FEELINGS, draftIntention, type DaySegment, type WantedFeeling } from '@/utils/segments/segmentDay';
import { syncSegmentHabit } from '@/utils/segmentHabitSync';

/** Repli discret pour les aides facultatives. */
const Aid: React.FC<{ title: string; open: boolean; onToggle: () => void; children: React.ReactNode }> = ({ title, open, onToggle, children }) => (
    <div className="border-t border-slate-200">
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center justify-between gap-3 py-3.5 text-left font-medium text-slate-800 hover:text-violet-900">
            {title}
            <ChevronDown aria-hidden className={`w-4 h-4 flex-shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && <div className="pb-4">{children}</div>}
    </div>
);

interface SegmentComposerProps {
    /** null : un moment libre, à nommer */
    segment: DaySegment | null;
    onDone: () => void;
}

const SegmentComposer: React.FC<SegmentComposerProps> = ({ segment, onDone }) => {
    const addEntry = useAppStore((s) => s.addSegmentIntendingEntry);
    const setAfter = useFocusStore((s) => s.setAfter);
    const practice = useFocusPractice();

    const [label, setLabel] = useState('');
    const [wanted, setWanted] = useState<WantedFeeling | null>(null);
    const [intention, setIntention] = useState('');
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const [saved, setSaved] = useState<string | null>(null);

    const [aid, setAid] = useState<'ideas' | 'feeling' | null>(null);
    const [context, setContext] = useState('');
    const [ideas, setIdeas] = useState<string[]>([]);
    const [asking, setAsking] = useState(false);
    const [askError, setAskError] = useState(false);

    const [now, setNow] = useState<number | null>(null);
    const [subject, setSubject] = useState<string | null>(null);
    /** Numéro de la séance Focus ouverte */
    const [run, setRun] = useState<number | null>(null);

    const key = segment?.key ?? 'custom';
    const name = segment?.label ?? label.trim();
    const heavy = now !== null && now > HEAVY_ABOVE;

    const choose = (feeling: WantedFeeling) => {
        // On ne remplace que la phrase proposée, jamais ce qui a été écrit.
        if (!intention.trim() || (wanted && intention === draftIntention(key, wanted))) setIntention(draftIntention(key, feeling));
        setWanted(feeling);
    };

    const save = async () => {
        const text = intention.trim();
        if (!text || !name) return;
        setSaving(true);
        setFailed(false);
        const entry = await addEntry(
            { segmentKey: key, segmentLabel: name, context: context.trim() || undefined, emotionalSetpoint: now ?? undefined },
            ideas,
            text,
        );
        setSaving(false);
        if (!entry) {
            setFailed(true);
            return;
        }
        void syncSegmentHabit();
        setSaved(text);
    };

    const ask = async () => {
        setAsking(true);
        setAskError(false);
        try {
            const { intentions } = await proposeSegmentIntentions({ segmentKey: key, segmentLabel: name, context: context.trim() || undefined, emotionalSetpoint: now ?? undefined });
            setIdeas(intentions);
        } catch {
            setAskError(true);
        } finally {
            setAsking(false);
        }
    };

    if (saved) {
        return (
            <div role="status" className="py-4">
                <p className="flex items-center gap-2 font-medium text-violet-900"><Check aria-hidden className="w-5 h-5" /> {segment ? 'C’est posé' : name}</p>
                <p className="mt-4 text-2xl font-semibold leading-snug text-slate-900 [text-wrap:balance]">{saved}</p>
                <p className="mt-3 text-slate-600">Lis-la une fois, lentement, et ressens-la. Ensuite, vis ton moment.</p>
                <button type="button" onClick={onDone} className="btn-primary mt-6">Voir ma journée</button>
            </div>
        );
    }

    return (
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-6">
            {!segment && (
                <label className="block text-lg font-semibold text-slate-900">
                    Quel moment vas-tu vivre ?
                    <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Un appel, une visite, un trajet" className="input-field mt-2 font-normal placeholder:text-slate-500" />
                </label>
            )}

            <fieldset>
                <legend className="text-lg font-semibold text-slate-900">Comment veux-tu le vivre ?</legend>
                <div className="mt-3 flex flex-wrap gap-2">
                    {WANTED_FEELINGS.map((f) => (
                        <button key={f} type="button" aria-pressed={wanted === f} onClick={() => choose(f)} className={`min-h-[2.75rem] rounded-lg px-3.5 text-sm font-medium transition-colors ${wanted === f ? 'bg-violet-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                            {f.charAt(0).toLocaleUpperCase('fr') + f.slice(1)}
                        </button>
                    ))}
                </div>
            </fieldset>

            <label className="block text-lg font-semibold text-slate-900">
                Ton intention
                <textarea value={intention} onChange={(e) => setIntention(e.target.value)} rows={3} maxLength={300} placeholder="Une phrase au présent, avec tes mots" className="input-field mt-2 font-normal text-lg leading-relaxed resize-none placeholder:text-slate-500 placeholder:text-base" />
            </label>

            {failed && <p role="alert" className="text-sm text-red-700">Ton intention n’est pas enregistrée. Vérifie ta connexion et réessaie, ta phrase est toujours là.</p>}

            <button type="submit" disabled={saving || !intention.trim() || !name} className="btn-primary w-full">
                {saving ? 'J’enregistre…' : 'C’est mon intention'}
            </button>

            <div>
                <Aid title="C’est difficile en ce moment" open={aid === 'feeling'} onToggle={() => setAid(aid === 'feeling' ? null : 'feeling')}>
                    <FeelingPicker legend="Comment tu te sens, là, maintenant ?" value={now} onChange={setNow} />
                    {now !== null && !heavy && <p className="mt-3 text-slate-700">Tu peux poser ton intention d’ici. Choisis quelque chose d’un peu plus léger que maintenant, pas plus.</p>}
                    {heavy && (
                        <div className="mt-4 rounded-lg bg-violet-50 p-4">
                            <p className="font-medium text-violet-950">D’abord, allège-toi un peu. Écris 17 secondes sur un sujet facile, puis reviens ici.</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {easySubjects().map((t) => (
                                    <button key={t} type="button" onClick={() => { setSubject(t); setRun(Date.now()); }} className="min-h-[2.75rem] rounded-lg border border-violet-300 bg-white px-3.5 text-sm font-medium text-violet-900 hover:border-violet-600 transition-colors">
                                        {t}
                                    </button>
                                ))}
                            </div>
                            <p className="mt-3 text-sm text-violet-950">Tu peux aussi poser ton intention tout de suite, sans passer par là.</p>
                        </div>
                    )}
                </Aid>

                <Aid title="Demander des idées à l’IA" open={aid === 'ideas'} onToggle={() => setAid(aid === 'ideas' ? null : 'ideas')}>
                    <label className="block text-sm font-medium text-slate-700">
                        Que va-t-il se passer ? (facultatif)
                        <input value={context} onChange={(e) => setContext(e.target.value)} maxLength={300} placeholder="J’appelle un fournisseur pour le prix" className="input-field mt-1 font-normal placeholder:text-slate-500" />
                    </label>
                    <button type="button" onClick={() => void ask()} disabled={asking || !name} className="btn-secondary mt-3 inline-flex items-center gap-2 disabled:opacity-50">
                        {asking && <Loader2 aria-hidden className="w-4 h-4 animate-spin" />}
                        {asking ? 'Je cherche…' : ideas.length > 0 ? 'Trois autres idées' : 'Trois idées'}
                    </button>
                    {!name && <p className="mt-2 text-sm text-slate-600">Nomme d’abord ton moment.</p>}
                    {askError && <p role="alert" className="mt-3 text-sm text-red-700">L’IA ne répond pas. Tu peux écrire ta phrase toi-même, ou réessayer.</p>}
                    {ideas.length > 0 && (
                        <ul className="mt-3 space-y-2">
                            {ideas.map((idea) => (
                                <li key={idea}>
                                    <button type="button" aria-pressed={intention === idea} onClick={() => setIntention(idea)} className={`w-full rounded-lg border p-3.5 text-left transition-colors ${intention === idea ? 'border-violet-600 bg-violet-50 text-violet-950' : 'border-slate-300 text-slate-800 hover:border-slate-500'}`}>
                                        {idea}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Aid>
            </div>

            {run !== null && subject && (
                <FocusRunner
                    key={run}
                    thought={subject}
                    goal={17}
                    before={now}
                    shape={practice.shape}
                    faces={practice.faces}
                    quarters={practice.quarters}
                    keptDays={0}
                    onHeld={practice.onHeld}
                    onAfter={(id, after) => { setAfter(id, after); setNow(after); }}
                    onAgain={() => setRun(Date.now())}
                    onClose={() => setRun(null)}
                />
            )}
        </form>
    );
};

export default SegmentComposer;
