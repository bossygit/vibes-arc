/**
 * Focus 17/68 — écrire quelque chose de positif, 17 ou 68 secondes, sans s'arrêter (Abraham-Hicks).
 * On part de l'émotion du moment, on choisit un sujet, on écrit, puis on regarde où l'on est. Chaque palier de 17 s remplit un quart de face du solide.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAppStore } from '@/store/useAppStore';
import { useFocusStore } from '@/store/useFocusStore';
import { POLYHEDRA, firstUnfilledFace, getPolyhedron } from '@/data/focusPolyhedra';
import FeelingPicker from '@/components/focus/FeelingPicker';
import FocusDashboard from '@/components/focus/FocusDashboard';
import FocusRunner from '@/components/focus/FocusRunner';
import PolyhedronVisual from '@/components/focus/PolyhedronVisual';
import { daysHeld, easySubjects, engrave, suggestedThoughts, summarize, type FocusGoal, type FocusSession } from '@/utils/focus/focusSession';
import { todayLocalISO } from '@/utils/dateUtils';
import { syncFocusHabitOnSession } from '@/utils/focusHabitSync';
import { loadFocusShapeData, saveFocusShapeData } from '@/utils/focusShapeStore';

const GOALS: { value: FocusGoal; detail: string }[] = [
    { value: 17, detail: 'Un quart de face' },
    { value: 68, detail: 'Une face entière' },
];

const ThoughtList: React.FC<{ title: string; items: string[]; current: string; onPick: (t: string) => void }> = ({ title, items, current, onPick }) => (
    <div>
        <h3 className="text-sm font-medium text-slate-600">{title}</h3>
        <div className="mt-1.5 flex flex-wrap gap-2">
            {items.map((t) => (
                <button
                    key={t}
                    type="button"
                    aria-pressed={current === t}
                    onClick={() => onPick(t)}
                    className={`min-h-[2.75rem] rounded-lg border px-3.5 py-2 text-left text-sm transition-colors ${current === t ? 'border-violet-600 bg-violet-50 text-violet-900' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'}`}
                >
                    {t}
                </button>
            ))}
        </div>
    </div>
);

const FocusHoldView: React.FC = () => {
    const desires = useAppStore((s) => s.desires);
    const { sessions, cloud, localWriteFailed, sync, add, setAfter } = useFocusStore();
    const [solid, setSolid] = useState(loadFocusShapeData);
    const [before, setBefore] = useState<number | null>(null);
    const [thought, setThought] = useState(() => solid.kept?.thought ?? '');
    const [goal, setGoal] = useState<FocusGoal>(17);
    /** Numéro de la séance ouverte : le changer relance une séance neuve */
    const [run, setRun] = useState<number | null>(null);

    useEffect(() => { void sync(); }, [sync]);
    useEffect(() => { saveFocusShapeData(solid); }, [solid]);

    const summary = useMemo(() => summarize(sessions), [sessions]);
    const suggestions = suggestedThoughts(before);
    const recent = summary.recent.filter((t) => !suggestions.includes(t) && !easySubjects().includes(t) && t !== solid.kept?.thought);
    const easy = easySubjects();
    const low = before !== null && before >= 14;
    const kept = solid.kept;
    const keeping = !!kept && kept.thought === thought.trim();
    const keptDays = useMemo(() => (kept ? daysHeld(sessions, kept) : 0), [kept, sessions]);
    const toggleKept = () => setSolid((d) => ({ ...d, kept: keeping ? null : { thought: thought.trim(), since: todayLocalISO() } }));
    const activeDesires = desires.filter((d) => d.status !== 'closed').map((d) => d.title).slice(0, 4);

    const shape = getPolyhedron(solid.selected);
    const faces = solid.shapes[shape.id] ?? [];
    const quarters = solid.quarters[shape.id] ?? 0;
    const completions = solid.completions[shape.id] ?? 0;

    const onHeld = useCallback((session: Omit<FocusSession, 'id'>) => {
        const result = engrave(faces, quarters, session.milestoneReached, shape.faceCount);
        setSolid((d) => ({
            ...d,
            shapes: { ...d.shapes, [shape.id]: result.faces },
            quarters: { ...d.quarters, [shape.id]: result.quarters },
            completions: result.completed ? { ...d.completions, [shape.id]: (d.completions[shape.id] ?? 0) + 1 } : d.completions,
        }));
        void syncFocusHabitOnSession();
        return { session: add(session), shapeCompleted: result.completed };
    }, [add, faces, quarters, shape]);

    const pick = (t: string) => {
        setThought(t);
        document.getElementById('focus-thought')?.scrollIntoView({ block: 'center' });
    };

    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Focus 17/68</h1>
                <p className="text-slate-600 mt-2 max-w-2xl">
                    Écris quelque chose de positif pendant 17 ou 68 secondes, sans t’arrêter. Si tu t’arrêtes, le chrono repart de zéro.
                </p>
                <p className="text-sm text-slate-600 mt-1">Inspiré d’Abraham-Hicks.</p>
            </header>

            {(localWriteFailed || cloud === 'partial' || cloud === 'error') && (
                <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2" role="status">
                    {localWriteFailed
                        ? 'Ce navigateur refuse d’enregistrer : tes séances seront perdues si la synchronisation échoue aussi.'
                        : cloud === 'partial'
                            ? 'Tes séances sont dans ton compte, mais tes textes et tes émotions restent dans ce navigateur. Pour les retrouver partout, applique la migration 20261227_focus_feelings.'
                            : 'Synchronisation impossible pour l’instant. Tout est gardé ici et sera renvoyé à la prochaine ouverture.'}
                </p>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] items-start">
                <form className="card space-y-7" onSubmit={(e) => { e.preventDefault(); if (thought.trim()) setRun(Date.now()); }}>
                    <FeelingPicker legend="Comment tu te sens, là, maintenant ?" value={before} onChange={setBefore} />

                    <div className="space-y-4">
                        <label htmlFor="focus-thought" className="block text-lg font-semibold text-slate-900">Sur quoi veux-tu écrire du positif ?</label>
                        <input
                            id="focus-thought"
                            type="text"
                            value={thought}
                            onChange={(e) => setThought(e.target.value)}
                            maxLength={160}
                            autoComplete="off"
                            placeholder="Un sujet ou une phrase"
                            className="input-field text-lg placeholder:text-base placeholder:text-slate-500"
                        />
                        {kept && !keeping && (
                            <div className="rounded-lg bg-violet-50 p-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                                <p className="flex-1 min-w-[12rem] text-violet-950">Tu gardes en ce moment : « {kept.thought} »</p>
                                <button type="button" onClick={() => setThought(kept.thought)} className="min-h-[2.75rem] px-3.5 rounded-lg bg-white border border-violet-300 text-sm font-medium text-violet-900 hover:border-violet-600 transition-colors">La reprendre</button>
                            </div>
                        )}
                        {thought.trim() !== '' && (
                            <label className="flex items-start gap-3 cursor-pointer py-1">
                                <input type="checkbox" checked={keeping} onChange={toggleKept} className="mt-0.5 h-5 w-5 flex-shrink-0 rounded accent-violet-700" />
                                <span>
                                    <span className="block font-medium text-slate-900">Garder cette pensée plusieurs jours</span>
                                    <span className="block text-sm text-slate-600">
                                        {keeping && kept
                                            ? `Choisie le ${format(parseISO(kept.since), 'd MMMM', { locale: fr })}${keptDays > 0 ? `, tenue ${keptDays} jour${keptDays > 1 ? 's' : ''}` : ''}. Elle t’attend ici à chaque visite.`
                                            : kept ? 'Elle remplacera celle que tu gardes en ce moment.' : 'Elle t’attendra ici à chaque visite.'}
                                    </span>
                                </span>
                            </label>
                        )}
                        {low && <ThoughtList title="Des sujets faciles, sans enjeu" items={easy} current={thought} onPick={setThought} />}
                        <ThoughtList title={low ? 'Des phrases douces' : 'Des phrases pour commencer'} items={suggestions} current={thought} onPick={setThought} />
                        {!low && <ThoughtList title="Des sujets faciles, pour t’entraîner" items={easy} current={thought} onPick={setThought} />}
                        {recent.length > 0 && <ThoughtList title="Tes derniers sujets" items={recent} current={thought} onPick={setThought} />}
                        {activeDesires.length > 0 && <ThoughtList title="Tes désirs" items={activeDesires} current={thought} onPick={setThought} />}
                    </div>

                    <fieldset>
                        <legend className="text-lg font-semibold text-slate-900">Combien de temps, sans t’arrêter ?</legend>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                            {GOALS.map(({ value, detail }) => (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={goal === value}
                                    onClick={() => setGoal(value)}
                                    className={`rounded-lg border p-3.5 text-left transition-colors ${goal === value ? 'border-violet-600 bg-violet-50' : 'border-slate-300 hover:border-slate-500'}`}
                                >
                                    <span className="block text-lg font-semibold text-slate-900 whitespace-nowrap">{value} secondes</span>
                                    <span className="block text-sm text-slate-600">{detail}</span>
                                </button>
                            ))}
                        </div>
                    </fieldset>

                    <button type="submit" disabled={!thought.trim()} className="btn-primary w-full">
                        {thought.trim() ? 'Commencer' : 'Choisis d’abord un sujet'}
                    </button>
                </form>

                <section className="card" aria-labelledby="focus-solide">
                    <h2 id="focus-solide" className="text-lg font-semibold text-slate-900">{shape.name}</h2>
                    <div className="flex justify-center my-2">
                        <PolyhedronVisual shape={shape} filledFaces={faces} currentFace={firstUnfilledFace(shape, faces)} faceProgress={quarters / 4} size={190} interactive autoRotate />
                    </div>
                    <p className="text-slate-700">
                        {faces.length >= shape.faceCount ? 'Terminé. Il recommence à ta prochaine séance.' : `${faces.length} face${faces.length > 1 ? 's' : ''} sur ${shape.faceCount}.`}
                        {completions > 0 && ` Déjà terminé ${completions} fois.`}
                    </p>
                    <p className="text-sm text-slate-600 mt-1">17 secondes remplissent un quart de face, 68 la face entière.</p>
                    <label className="block mt-4 text-sm font-medium text-slate-700">
                        Changer de solide
                        <select value={shape.id} onChange={(e) => setSolid((d) => ({ ...d, selected: getPolyhedron(e.target.value as typeof d.selected).id }))} className="input-field mt-1 bg-white">
                            {POLYHEDRA.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.faceCount} faces</option>)}
                        </select>
                    </label>
                </section>
            </div>

            {summary.total > 0 && <FocusDashboard sessions={sessions} summary={summary} onPick={pick} />}

            {run !== null && (
                <FocusRunner
                    key={run}
                    thought={thought.trim()}
                    goal={goal}
                    before={before}
                    shape={shape}
                    faces={faces}
                    quarters={quarters}
                    keptDays={keeping ? keptDays : 0}
                    onHeld={onHeld}
                    onAfter={(id, after) => { setAfter(id, after); setBefore(after); }}
                    onAgain={() => setRun(Date.now())}
                    onClose={() => setRun(null)}
                />
            )}
        </div>
    );
};

export default FocusHoldView;
