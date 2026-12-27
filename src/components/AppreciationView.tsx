/**
 * Mon carnet d'appréciation — un fait vrai, la qualité qu'il montre, dix-sept secondes pour la ressentir.
 * Les jours difficiles, le carnet relit ses propres preuves à celui qui les a écrites.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import FeelTimer from '@/components/appreciation/FeelTimer';
import HardDay from '@/components/appreciation/HardDay';
import Notebook from '@/components/appreciation/Notebook';
import { QUALITIES, SMALL_QUESTIONS, STARTERS, adviceFor, friendPrompt, proofPrompt, readProofs, summarizeNotebook } from '@/utils/appreciation/appreciation';

type Stage = { name: 'write' } | { name: 'feel'; text: string; quality: string } | { name: 'hard' };

const AppreciationView: React.FC = () => {
    const entries = useAppStore((s) => s.journalEntries);
    const load = useAppStore((s) => s.loadJournalEntries);
    const add = useAppStore((s) => s.addJournalEntry);
    const setView = useAppStore((s) => s.setView);
    // À partir de « Inquiétude » (14 sur 22), on commence par relire plutôt que par chercher
    const [stage, setStage] = useState<Stage>(() => ((useAppStore.getState().todayMood?.score ?? 0) >= 14 ? { name: 'hard' } : { name: 'write' }));
    const [fact, setFact] = useState('');
    const [quality, setQuality] = useState<string | null>(null);
    const [question, setQuestion] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const factRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => { void load(); }, [load]);

    const proofs = useMemo(() => readProofs(entries), [entries]);
    const summary = useMemo(() => summarizeNotebook(proofs), [proofs]);
    const advice = adviceFor(fact);
    const ready = fact.trim() !== '' && quality !== null;

    const go = (next: Stage) => { setStage(next); window.scrollTo({ top: 0 }); };

    const keep = async () => {
        if (!ready || saving) return;
        const text = fact.trim();
        setSaving(true);
        setFailed(false);
        const saved = await add(text, proofPrompt(quality));
        setSaving(false);
        if (!saved) { setFailed(true); return; }
        setFact('');
        setQuality(null);
        setQuestion(null);
        go({ name: 'feel', text, quality });
    };

    const start = (starter: string) => {
        setFact((f) => (f.trim() === '' || STARTERS.includes(f.trim()) ? `${starter} ` : f));
        factRef.current?.focus();
    };

    return (
        <div className="mx-auto max-w-2xl space-y-6">
            <header>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Mon carnet d’appréciation</h1>
                <p className="mt-2 text-slate-600">Un fait vrai sur toi, chaque soir. Petit, c’est très bien.</p>
            </header>

            {stage.name === 'feel' && <FeelTimer text={stage.text} quality={stage.quality} onDone={() => go({ name: 'write' })} />}

            {stage.name === 'hard' && (
                <HardDay proofs={proofs} onFriendWords={async (text) => (await add(text, friendPrompt())) !== null} onBack={() => go({ name: 'write' })} />
            )}

            {stage.name === 'write' && (
                <form className="card space-y-7" onSubmit={(e) => { e.preventDefault(); void keep(); }}>
                    <div>
                        <label htmlFor="fait" className="block text-lg font-semibold text-slate-900">
                            {summary.today > 0 ? 'Un autre fait d’aujourd’hui\u00a0?' : 'Qu’as-tu fait de bien aujourd’hui\u00a0?'}
                        </label>
                        <textarea
                            id="fait"
                            ref={factRef}
                            rows={3}
                            maxLength={400}
                            value={fact}
                            onChange={(e) => setFact(e.target.value)}
                            placeholder="J’ai tenu ma méditation alors que j’étais fatigué"
                            aria-describedby="conseil"
                            className="input-field mt-2 text-lg placeholder:text-base placeholder:text-slate-500"
                        />
                        <p id="conseil" role="status" className={`text-sm text-amber-900 ${advice ? 'mt-2 rounded-lg bg-amber-50 px-3 py-2' : ''}`}>{advice}</p>
                        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Commencer la phrase">
                            {STARTERS.map((s) => (
                                <button key={s} type="button" onClick={() => start(s)} className="min-h-[2.75rem] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-700 hover:border-slate-500 transition-colors">{s}…</button>
                            ))}
                        </div>
                        {question !== null && <p className="mt-3 rounded-lg bg-slate-100 px-4 py-3 text-slate-900" role="status">{SMALL_QUESTIONS[question]}</p>}
                        <div className="mt-1 flex flex-wrap gap-x-6">
                            <button type="button" onClick={() => setQuestion((q) => (q === null ? 0 : (q + 1) % SMALL_QUESTIONS.length))} className="min-h-[2.75rem] text-sm font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950">
                                {question === null ? 'Je ne trouve pas' : 'Une autre question'}
                            </button>
                            <button type="button" onClick={() => go({ name: 'hard' })} className="min-h-[2.75rem] text-sm font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950">C’est difficile aujourd’hui</button>
                        </div>
                    </div>

                    <fieldset>
                        <legend className="text-lg font-semibold text-slate-900">Quelle qualité ça montre&nbsp;?</legend>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {QUALITIES.map((q) => (
                                <button key={q.label} type="button" aria-pressed={quality === q.label} onClick={() => setQuality(q.label)} className={`min-h-[2.75rem] rounded-lg px-3.5 text-sm font-medium transition-colors ${quality === q.label ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{q.label}</button>
                            ))}
                        </div>
                    </fieldset>

                    <div>
                        {failed && <p role="alert" className="mb-3 text-sm text-red-700">Pas enregistré. Ta phrase est toujours là : vérifie ta connexion et réessaie.</p>}
                        <button type="submit" disabled={!ready || saving} className="btn-primary w-full">
                            {fact.trim() === '' ? 'Écris d’abord un fait' : quality === null ? 'Choisis une qualité' : 'Garder et ressentir 17 secondes'}
                        </button>
                    </div>
                </form>
            )}

            {stage.name === 'write' && proofs.length > 0 && <Notebook proofs={proofs} summary={summary} />}

            {stage.name === 'write' && (
                <p className="text-sm text-slate-600">
                    Tes pages sont aussi dans ton{' '}
                    <button type="button" onClick={() => setView('journal')} className="font-medium text-emerald-800 underline underline-offset-2">Journal</button>, où tu peux les corriger ou les supprimer. Ton coach peut les lire.
                </p>
            )}
        </div>
    );
};

export default AppreciationView;
