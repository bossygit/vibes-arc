/**
 * Séance plein écran.
 *
 * Association : se poser → (ressentir → voir le symbole → le revoir yeux fermés) × n
 * → relâcher → le symbole seul → noter ce qui est venu.
 * Rappel : le symbole seul, puis la note.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSymbolStore } from '@/store/useSymbolStore';
import type { DesireSymbol, SymbolSession as SessionRecord, SymbolSessionMode } from '@/types/desireSymbol';
import { getCurrentDayIndex } from '@/utils/habitUtils';
import { totalDays } from '@/utils/dateUtils';
import { buildTimeline, stepIndexAt, timelineDuration, type SymbolPhase, type TimelineStep } from '@/utils/symbols/symbolModel';
import SymbolGlyph from './SymbolGlyph';

const HABIT_NAME = 'Symbole & émotion';
const SOUND_KEY = 'vibes-arc-symbol-sound';

type Stage = 'before' | 'run' | 'rate' | 'done';

/** Opacités du symbole et du champ, phase par phase : l'émotion d'abord, le symbole à son sommet. */
const LOOK: Record<SymbolPhase, { glyph: number; field: number }> = {
    arrive: { glyph: 0, field: 0.3 },
    feel: { glyph: 0, field: 0.8 },
    see: { glyph: 1, field: 1 },
    inner: { glyph: 0, field: 0.12 },
    reset: { glyph: 0, field: 0 },
    alone: { glyph: 1, field: 0 },
};

/** Cloche douce : aiguë pour ouvrir les yeux, grave pour les fermer. */
function ring(ctx: AudioContext, frequency: number) {
    const t = ctx.currentTime;
    for (const [ratio, level] of [[1, 0.16], [2.76, 0.04]] as const) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = frequency * ratio;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(level, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 2.7);
    }
}

const BELL: Partial<Record<SymbolPhase, number>> = { see: 528, inner: 264, feel: 396, reset: 396, alone: 528 };

function phaseText(step: TimelineStep, symbol: DesireSymbol, sound: boolean): { title: string; detail: string } {
    const emotions = symbol.emotions.join(', ').toLowerCase();
    switch (step.phase) {
        case 'arrive':
            return { title: 'Pose-toi', detail: 'Inspire quand les lignes s’ouvrent, expire quand elles se referment.' };
        case 'feel':
            return { title: `Fais monter : ${emotions}`, detail: symbol.memory || 'Retrouve un moment où tu l’as vraiment ressenti. Laisse-le grandir dans ton corps.' };
        case 'see': {
            const { intentions } = symbol;
            return { title: 'Garde l’émotion, regarde ton symbole', detail: intentions.length > 0 ? intentions[(step.cycle - 1) % intentions.length] : '' };
        }
        case 'inner':
            return { title: 'Ferme les yeux et revois-le', detail: sound ? 'La cloche te dira quand les rouvrir.' : 'Compte cinq respirations, puis rouvre-les.' };
        case 'reset':
            return { title: 'Relâche tout', detail: 'Regarde autour de toi et nomme trois objets.' };
        case 'alone':
            return { title: 'Regarde ton symbole', detail: 'Ne cherche rien. Observe ce qui vient.' };
    }
}

const Scale: React.FC<{ label: string; low: string; high: string; value: number | null; onChange: (v: number) => void }> = ({ label, low, high, value, onChange }) => (
    <fieldset className="w-full">
        <legend className="text-lg sm:text-xl font-semibold text-white text-center w-full">{label}</legend>
        <div className="grid grid-cols-6 sm:grid-cols-11 gap-2 mt-5">
            {Array.from({ length: 11 }, (_, n) => (
                <button
                    key={n}
                    type="button"
                    aria-pressed={value === n}
                    onClick={() => onChange(n)}
                    className={`h-11 rounded-lg text-sm font-semibold transition ${value === n ? 'bg-white text-violet-950' : 'bg-white/10 text-white hover:bg-white/20'}`}
                >
                    {n}
                </button>
            ))}
        </div>
        <p className="flex justify-between text-xs text-white/70 mt-2"><span>0 : {low}</span><span>10 : {high}</span></p>
    </fieldset>
);

interface SymbolSessionProps {
    symbol: DesireSymbol;
    desireTitle: string;
    mode: SymbolSessionMode;
    cycles: number;
    onClose: () => void;
}

const SymbolSession: React.FC<SymbolSessionProps> = ({ symbol, desireTitle, mode, cycles, onClose }) => {
    const addSession = useSymbolStore((s) => s.addSession);
    const steps = useMemo(() => buildTimeline(mode, cycles), [mode, cycles]);
    const total = timelineDuration(steps);

    const [stage, setStage] = useState<Stage>(mode === 'recall' ? 'run' : 'before');
    const [before, setBefore] = useState<number | null>(null);
    const [alone, setAlone] = useState<number | null>(null);
    const [note, setNote] = useState('');
    const [elapsed, setElapsed] = useState(0);
    const [paused, setPaused] = useState(false);
    const [sound, setSound] = useState(() => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } });
    const [saved, setSaved] = useState<SessionRecord | null>(null);
    const [habitFeedback, setHabitFeedback] = useState<string | null>(null);

    const audioRef = useRef<AudioContext | null>(null);
    const dialogRef = useRef<HTMLDivElement>(null);
    const index = stepIndexAt(steps, elapsed);
    const step = index >= 0 ? steps[index] : null;
    const running = stage === 'run' && !paused;

    // Horloge : temps réel écoulé hors pause.
    useEffect(() => {
        if (!running) return;
        let last = Date.now();
        const id = window.setInterval(() => {
            const now = Date.now();
            const delta = now - last;
            last = now;
            setElapsed((e) => e + delta);
        }, 200);
        return () => window.clearInterval(id);
    }, [running]);

    useEffect(() => {
        if (stage === 'run' && index === -1) setStage('rate');
    }, [stage, index]);

    // Une cloche à chaque changement de phase.
    const phase = step?.phase;
    useEffect(() => {
        const frequency = stage === 'run' && phase && mode === 'association' ? BELL[phase] : undefined;
        if (sound && frequency && audioRef.current) ring(audioRef.current, frequency);
        // `sound` est lu au moment du changement : l'activer ne doit pas faire sonner.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stage, index]);

    // L'écran reste allumé ; quitter l'onglet met en pause.
    useEffect(() => {
        if (!running) return;
        let lock: { release: () => Promise<void> } | null = null;
        let cancelled = false;
        const wakeLock = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
        wakeLock?.request('screen').then((l) => { if (cancelled) void l.release(); else lock = l; }).catch(() => { /* non pris en charge */ });
        const onHide = () => { if (document.hidden) setPaused(true); };
        document.addEventListener('visibilitychange', onHide);
        return () => {
            cancelled = true;
            void lock?.release().catch(() => { /* déjà libéré */ });
            document.removeEventListener('visibilitychange', onHide);
        };
    }, [running]);

    // Fenêtre modale : défilement bloqué, focus gardé, Échap pour quitter.
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        dialogRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') closeRef.current();
            if (e.key !== 'Tab' || !dialogRef.current) return;
            const items = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), textarea')];
            const first = items[0];
            const lastItem = items[items.length - 1];
            const active = document.activeElement;
            if (e.shiftKey && (active === first || active === dialogRef.current)) { e.preventDefault(); lastItem?.focus(); }
            else if (!e.shiftKey && active === lastItem) { e.preventDefault(); first?.focus(); }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = overflow;
            void audioRef.current?.close().catch(() => { /* déjà fermé */ });
            audioRef.current = null;
            previous?.focus?.();
        };
    }, []);

    const start = () => {
        // iOS n'autorise le son que s'il est créé pendant un geste.
        try {
            audioRef.current = new AudioContext();
            void audioRef.current.resume();
        } catch { /* pas de son : la séance reste utilisable */ }
        setStage('run');
        dialogRef.current?.focus();
    };

    const toggleSound = () => {
        const next = !sound;
        setSound(next);
        try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); } catch { /* préférence non gardée */ }
    };

    const save = () => {
        if (alone === null) return;
        setSaved(addSession({
            symbolId: symbol.id, desireId: symbol.desireId, mode,
            cycles: mode === 'association' ? cycles : 0, before, alone, note: note.trim(),
        }));
        setStage('done');
    };

    const markHabit = useCallback(async () => {
        try {
            const { habits, addHabit, toggleHabitDay } = useAppStore.getState();
            const today = getCurrentDayIndex();
            const habit = habits.find((h) => h.name === HABIT_NAME)
                ?? await addHabit({ name: HABIT_NAME, type: 'start', totalDays, linkedIdentities: [] });
            if (!habit.progress[today]) await toggleHabitDay(habit.id, today);
            setHabitFeedback('Signal coché pour aujourd’hui ✓');
        } catch {
            setHabitFeedback('Impossible de cocher le signal. Vérifie ta connexion.');
        }
    }, []);

    const text = step ? phaseText(step, symbol, sound) : null;
    const look = step ? LOOK[step.phase] : LOOK.alone;
    const emotionLabel = symbol.emotions[0]?.toLowerCase() ?? 'l’émotion';

    return createPortal(
        <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={mode === 'association' ? `Séance d’association : ${desireTitle}` : `Rappel : ${desireTitle}`}
            className="fixed inset-0 z-[70] bg-[#0d0a1c] text-white outline-none overflow-y-auto"
        >
            <div className="min-h-full flex flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                <div className="flex items-center gap-2">
                    <p className="text-sm text-white/70 truncate flex-1 min-w-0">{desireTitle}</p>
                    {mode === 'association' && stage !== 'done' && stage !== 'rate' && (
                        <button onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Couper la cloche' : 'Activer la cloche'} className="p-3 rounded-lg text-white/70 hover:bg-white/10">
                            {sound ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                        </button>
                    )}
                    <button onClick={onClose} aria-label="Quitter" className="p-3 rounded-lg text-white/70 hover:bg-white/10">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 flex flex-col items-center justify-center w-full max-w-xl mx-auto py-6">
                    {stage === 'before' && (
                        <div className="w-full space-y-8">
                            <Scale label={`Là, maintenant, à quel point ressens-tu « ${emotionLabel} » ?`} low="pas du tout" high="pleinement" value={before} onChange={setBefore} />
                            <div className="text-center">
                                <button onClick={start} disabled={before === null} className="px-6 py-3 rounded-lg bg-white text-violet-950 font-semibold hover:bg-violet-100 transition disabled:opacity-40">
                                    Commencer ({Math.round(total / 60000)} min)
                                </button>
                                <p className="text-sm text-white/70 mt-3">Assieds-toi au calme, pas en conduisant.</p>
                            </div>
                        </div>
                    )}

                    {stage === 'run' && step && text && (
                        <>
                            <SymbolGlyph
                                glyph={symbol.glyph}
                                color={symbol.color}
                                onDark
                                alive={!paused}
                                glyphOpacity={look.glyph}
                                fieldOpacity={look.field}
                                className="w-[min(72vw,46vh)] h-[min(72vw,46vh)]"
                            />
                            <div className="text-center min-h-[8.5rem] mt-4" aria-live="polite">
                                {step.cycle > 0 && <p className="text-xs text-white/60 mb-1">{step.cycle} sur {cycles}</p>}
                                <p className="text-xl sm:text-2xl font-semibold leading-snug [text-wrap:balance]">{text.title}</p>
                                {text.detail && <p className="text-base text-white/75 mt-2 [text-wrap:pretty]">{text.detail}</p>}
                            </div>
                        </>
                    )}

                    {stage === 'rate' && (
                        <div className="w-full space-y-6">
                            <Scale label={`Devant le symbole seul, à quel point as-tu ressenti « ${emotionLabel} » ?`} low="rien" high="tout de suite, pleinement" value={alone} onChange={setAlone} />
                            <label className="block text-sm text-white/75">
                                Ce que tu as remarqué (facultatif)
                                <textarea
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    rows={2}
                                    maxLength={500}
                                    className="mt-1.5 w-full px-3 py-2.5 rounded-lg bg-white/10 text-white border border-white/20 focus:outline-none focus:ring-2 focus:ring-violet-300"
                                />
                            </label>
                            <div className="text-center">
                                <button onClick={save} disabled={alone === null} className="px-6 py-3 rounded-lg bg-white text-violet-950 font-semibold hover:bg-violet-100 transition disabled:opacity-40">
                                    Enregistrer
                                </button>
                            </div>
                        </div>
                    )}

                    {stage === 'done' && saved && (
                        <div className="text-center space-y-5">
                            <SymbolGlyph glyph={symbol.glyph} color={symbol.color} onDark className="w-40 h-40 mx-auto" />
                            <div>
                                <p className="text-xl font-semibold">
                                    {saved.before !== null ? `Avant : ${saved.before}. Symbole seul : ${saved.alone}.` : `Symbole seul : ${saved.alone} sur 10.`}
                                </p>
                                <p className="text-white/75 mt-2 max-w-md mx-auto">
                                    {saved.alone >= 7
                                        ? 'Le symbole a rappelé l’émotion sans aide. C’est le moment de l’emmener dans ta méditation.'
                                        : saved.alone >= 4
                                            ? 'Le lien se construit. Reviens demain : un peu chaque jour vaut mieux qu’une longue séance.'
                                            : 'Une note basse est normale au début : le lien vient avec la répétition.'}
                                </p>
                            </div>
                            <div className="flex flex-col sm:flex-row gap-3 justify-center">
                                <button onClick={() => void markHabit()} className="flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-white/10 font-medium hover:bg-white/20 transition">
                                    <CheckCircle2 className="w-4 h-4" aria-hidden /> Marquer comme signal du jour
                                </button>
                                <button onClick={onClose} className="px-5 py-3 rounded-lg bg-white text-violet-950 font-semibold hover:bg-violet-100 transition">Terminer</button>
                            </div>
                            {habitFeedback && <p className="text-sm text-white/80" role="status">{habitFeedback}</p>}
                        </div>
                    )}
                </div>

                {stage === 'run' && (
                    <div className="flex items-center gap-4 max-w-xl w-full mx-auto">
                        <button onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Reprendre' : 'Mettre en pause'} className="p-3 rounded-full bg-white/10 hover:bg-white/20 transition">
                            {paused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
                        </button>
                        <div className="flex-1 h-1 rounded-full bg-white/15 overflow-hidden" aria-hidden>
                            <div className="h-full bg-white/60" style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} />
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
};

export default SymbolSession;
