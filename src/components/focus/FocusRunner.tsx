/**
 * Séance plein écran : écrire du positif, 17 ou 68 secondes, sans s'arrêter.
 * Trois secondes sans lettre rompent l'élan : le chrono repart de zéro, le texte reste.
 * Les paliers tenus d'affilée avant l'arrêt peuvent être gardés.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { PolyhedronDef } from '@/data/focusPolyhedra';
import { firstUnfilledFace } from '@/data/focusPolyhedra';
import {
    BREAK_MS,
    FULL_SECONDS,
    NUDGE_MS,
    SENTENCE_STARTERS,
    TIERS,
    feelingLabel,
    findDoubts,
    heldSeconds,
    stepsUp,
    tierFor,
    type FocusGoal,
    type FocusSession,
} from '@/utils/focus/focusSession';
import FeelingPicker from './FeelingPicker';
import PolyhedronVisual from './PolyhedronVisual';
import SolidHeart from './SolidHeart';
import type { DesireSymbol } from '@/types/desireSymbol';

const SOUND_KEY = 'vibes-arc-focus-sound';

type Stage = 'ready' | 'running' | 'broken' | 'full' | 'done';

/** Une note douce, un peu plus haute à chaque palier. */
function chime(ctx: AudioContext, tier: number) {
    const base = [396, 440, 495, 528][Math.max(0, tier - 1)];
    const t = ctx.currentTime;
    for (const [ratio, level] of [[1, 0.14], [2.76, 0.03]] as const) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = base * ratio;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(level, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 2.5);
    }
}

/** Un segment par palier de 17 secondes, jusqu'à l'objectif. */
const TierBar: React.FC<{ seconds: number; goal: FocusGoal }> = ({ seconds, goal }) => (
    <div className="w-full flex gap-1.5" role="progressbar" aria-label="Temps tenu" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.floor(seconds)}>
        {TIERS.filter((t) => t <= goal).map((t) => {
            const part = Math.min(1, Math.max(0, (seconds - (t - 17)) / 17));
            return (
                <div key={t} className="flex-1">
                    <div className="h-2.5 rounded-full bg-white/15 overflow-hidden">
                        <div className={`h-full rounded-full ${part === 1 ? 'bg-amber-300' : 'bg-violet-300'}`} style={{ width: `${part * 100}%` }} />
                    </div>
                    <p className={`mt-1 text-xs text-right tabular-nums ${part === 1 ? 'text-amber-200' : 'text-white/70'}`}>{t} s</p>
                </div>
            );
        })}
    </div>
);

interface FocusRunnerProps {
    thought: string;
    goal: FocusGoal;
    before: number | null;
    shape: PolyhedronDef;
    faces: number[];
    quarters: number;
    /** Jours où cette pensée a été tenue, si elle est gardée (0 sinon) */
    keptDays: number;
    /** Symbole révélé quand cette séance termine le solide */
    heart?: DesireSymbol | null;
    /** Enregistre la séance (un palier au moins) et avance le solide */
    onHeld: (session: Omit<FocusSession, 'id'>) => { session: FocusSession; shapeCompleted: boolean };
    onAfter: (id: string, after: number) => void;
    onAgain: () => void;
    onClose: () => void;
}

const FocusRunner: React.FC<FocusRunnerProps> = ({ thought, goal, before, shape, faces, quarters, keptDays, heart = null, onHeld, onAfter, onAgain, onClose }) => {
    const [stage, setStage] = useState<Stage>('ready');
    const [seconds, setSeconds] = useState(0);
    const [text, setText] = useState('');
    const [nudge, setNudge] = useState(false);
    const [starter, setStarter] = useState(0);
    /** Mot de doute qui vient d'être écrit : un signal, sans toucher au chrono */
    const [doubt, setDoubt] = useState<string | null>(null);
    const doubtCountRef = useRef(0);
    const [sound, setSound] = useState(() => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } });
    const [saved, setSaved] = useState<{ session: FocusSession; shapeCompleted: boolean } | null>(null);
    const [after, setAfter] = useState<number | null>(null);

    /** Secondes gardées quand l'élan se rompt après un palier */
    const [kept, setKept] = useState(0);

    const secondsRef = useRef(0);
    const lastKeyRef = useRef(0);
    const startedAtRef = useRef('');
    const audioRef = useRef<AudioContext | null>(null);
    const dialogRef = useRef<HTMLDivElement>(null);
    const areaRef = useRef<HTMLTextAreaElement>(null);
    const soundRef = useRef(sound);
    soundRef.current = sound;

    const setClock = (value: number) => {
        secondsRef.current = value;
        setSeconds(value);
    };

    /** iOS n'autorise le son que s'il est créé pendant un geste. */
    const unlockAudio = () => {
        if (audioRef.current) return;
        try {
            audioRef.current = new AudioContext();
            void audioRef.current.resume();
        } catch { /* pas de son : la séance reste utilisable */ }
    };

    const start = useCallback(() => {
        startedAtRef.current = new Date().toISOString();
        lastKeyRef.current = performance.now();
        setClock(0);
        setKept(0);
        setNudge(false);
        setStage('running');
    }, []);

    const breakRun = useCallback(() => {
        setKept(heldSeconds(secondsRef.current));
        setClock(0);
        setNudge(false);
        setStarter((n) => (n + 1) % SENTENCE_STARTERS.length);
        setStage('broken');
    }, []);

    const finish = useCallback((held: number) => {
        setSaved(onHeld({
            startedAt: startedAtRef.current,
            thought,
            seconds: held,
            milestoneReached: tierFor(held),
            text: text.trim(),
            before,
            after: null,
        }));
        setStage('done');
    }, [before, onHeld, text, thought]);

    // Horloge : temps tenu d'affilée.
    useEffect(() => {
        if (stage !== 'running') return;
        let last = performance.now();
        const id = window.setInterval(() => {
            const now = performance.now();
            const next = Math.min(goal, secondsRef.current + (now - last) / 1000);
            last = now;
            if (tierFor(next) > tierFor(secondsRef.current)) {
                if (soundRef.current && audioRef.current) chime(audioRef.current, tierFor(next));
                navigator.vibrate?.(30);
            }
            setClock(next);
            if (next >= goal) {
                setNudge(false);
                setStage('full');
                return;
            }
            const idle = now - lastKeyRef.current;
            if (idle >= BREAK_MS) breakRun();
            else setNudge(idle >= NUDGE_MS);
        }, 100);
        return () => window.clearInterval(id);
    }, [stage, goal, breakRun]);

    // Quitter l'onglet, c'est s'arrêter d'écrire.
    useEffect(() => {
        if (stage !== 'running') return;
        const onHide = () => { if (document.hidden) breakRun(); };
        document.addEventListener('visibilitychange', onHide);
        return () => document.removeEventListener('visibilitychange', onHide);
    }, [stage, breakRun]);

    // Fenêtre modale : défilement bloqué, focus gardé, Échap pour quitter.
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        const { overflow } = document.body.style;
        document.body.style.overflow = 'hidden';
        (areaRef.current ?? dialogRef.current)?.focus();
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

    useEffect(() => {
        if (!doubt) return;
        const id = window.setTimeout(() => setDoubt(null), 5000);
        return () => window.clearTimeout(id);
    }, [doubt]);

    useEffect(() => {
        if (stage === 'done') dialogRef.current?.focus();
    }, [stage]);

    const onType = (value: string) => {
        setText(value);
        const doubts = findDoubts(value);
        if (doubts.length > doubtCountRef.current) setDoubt(doubts[doubts.length - 1]);
        else if (doubts.length < doubtCountRef.current) setDoubt(null);
        doubtCountRef.current = doubts.length;
        lastKeyRef.current = performance.now();
        if (stage === 'ready' || stage === 'broken') {
            unlockAudio();
            start();
        } else if (nudge) setNudge(false);
    };

    const toggleSound = () => {
        const next = !sound;
        setSound(next);
        try { localStorage.setItem(SOUND_KEY, next ? 'on' : 'off'); } catch { /* préférence non gardée */ }
    };

    const tier = tierFor(seconds);
    const status = (() => {
        if (stage === 'ready') return `Écris du positif pendant ${goal} secondes, sans t’arrêter. Le chrono part à ta première lettre.`;
        if (stage === 'broken') {
            return kept > 0
                ? `Tu t’es arrêté, mais tu as tenu ${kept} secondes d’affilée. Garde-les, ou continue d’écrire pour retenter ${goal}.`
                : 'Tu t’es arrêté. Le chrono repart de zéro à ta prochaine lettre, ton texte reste.';
        }
        if (stage === 'full') return `${goal} secondes sans t’arrêter. Finis ta phrase, puis termine.`;
        if (nudge) return `Continue d’écrire ! Par exemple : « ${SENTENCE_STARTERS[starter]} »`;
        if (doubt) return `« ${doubt} » ramène le doute. Continue sur ce qui te fait du bien, par exemple : « ${SENTENCE_STARTERS[starter]} »`;
        if (tier === 0) return 'Écris comme ça vient, sans te corriger.';
        return tier === 3 ? 'Encore 17 secondes.' : `${TIERS[tier - 1]} secondes. Continue, ajoute un détail qui te fait du bien.`;
    })();

    const solid = (size: number) => (
        <PolyhedronVisual
            shape={shape}
            filledFaces={faces}
            currentFace={firstUnfilledFace(shape, faces)}
            faceProgress={Math.min(1, quarters / 4 + (stage === 'done' ? 0 : seconds / FULL_SECONDS))}
            milestone={stage === 'done' ? 0 : tier}
            size={size}
            autoRotate
            dark
            celebrating={stage === 'done' && !!saved?.shapeCompleted}
        />
    );

    const primary = 'px-6 min-h-[3rem] rounded-lg bg-white text-violet-950 font-semibold hover:bg-violet-100 transition-colors';
    const secondary = 'px-5 min-h-[3rem] rounded-lg bg-white/10 text-white font-medium hover:bg-white/20 transition-colors';
    // La vue reprend l'émotion d'arrivée comme nouveau départ : on compare à celle de cette séance.
    const started = saved?.session.before ?? null;
    const up = saved && after !== null ? stepsUp({ before: started, after }) : null;

    return createPortal(
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Focus 17/68 : ${thought}`} className="fixed inset-0 z-[70] bg-[#0d0a1c] text-white outline-none overflow-y-auto">
            <div className="min-h-full flex flex-col px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                <div className="flex items-center justify-end">
                    {stage !== 'done' && (
                        <button onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Couper le son des paliers' : 'Activer le son des paliers'} className="p-3 rounded-lg text-white/80 hover:bg-white/10">
                            {sound ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                        </button>
                    )}
                    <button onClick={onClose} aria-label="Quitter" className="p-3 rounded-lg text-white/80 hover:bg-white/10"><X className="w-5 h-5" /></button>
                </div>

                {stage !== 'done' ? (
                    <div className="w-full max-w-xl mx-auto flex-1 flex flex-col gap-5">
                        <p className="text-xl sm:text-2xl font-semibold leading-snug [text-wrap:balance]">{thought}</p>
                        <TierBar seconds={stage === 'broken' ? kept : seconds} goal={goal} />
                        <textarea
                            ref={areaRef}
                            value={text}
                            onChange={(e) => onType(e.target.value)}
                            rows={5}
                            aria-label="Écris du positif, sans t’arrêter"
                            placeholder={SENTENCE_STARTERS[starter]}
                            className={`w-full rounded-xl bg-white/10 px-4 py-3 text-lg leading-relaxed text-white placeholder:text-white/60 border-2 outline-none resize-none transition-colors ${nudge ? 'border-amber-300' : stage === 'running' ? 'border-violet-300' : 'border-white/30 focus:border-violet-300'}`}
                        />
                        <p role="status" className={`min-h-[3rem] ${nudge ? 'text-amber-200 font-medium' : doubt && stage === 'running' ? 'text-violet-200 font-medium' : 'text-white/85'}`}>{status}</p>
                        <div className="flex flex-wrap gap-3">
                            {stage === 'full' && <button onClick={() => finish(goal)} className={primary}>Terminer</button>}
                            {stage === 'broken' && kept > 0 && <button onClick={() => finish(kept)} className={primary}>Garder mes {kept} secondes</button>}
                        </div>
                        <div className="hidden sm:flex justify-center mt-auto">{solid(200)}</div>
                    </div>
                ) : saved && (
                    <div className="w-full max-w-xl mx-auto flex-1 flex flex-col justify-center gap-7">
                        <div className="text-center">
                            <div className="flex justify-center"><SolidHeart symbol={saved.shapeCompleted ? heart : null}>{solid(180)}</SolidHeart></div>
                            <p className="text-2xl font-semibold mt-2">{saved.session.seconds} secondes sans t’arrêter.</p>
                            <p className="text-white/80 mt-1">
                                {saved.shapeCompleted
                                    ? `Ton ${shape.name.toLowerCase()} est terminé. Le suivant commence à ta prochaine séance.`
                                    : faces.length === 0
                                        ? `${shape.name} : ${quarters} quart${quarters > 1 ? 's' : ''} de la première face.`
                                        : `${shape.name} : ${faces.length} face${faces.length > 1 ? 's' : ''} sur ${shape.faceCount}${quarters > 0 ? `, et ${quarters} quart${quarters > 1 ? 's' : ''} de la suivante` : ''}.`}
                            </p>
                            {keptDays > 0 && <p className="text-white/80 mt-1">{keptDays === 1 ? 'Premier jour' : `${keptDays}ᵉ jour`} avec cette pensée.</p>}
                        </div>

                        <FeelingPicker dark legend="Et maintenant, comment tu te sens ?" value={after} onChange={(score) => { setAfter(score); onAfter(saved.session.id, score); }} />

                        {after !== null && (
                            <p role="status" className="text-center text-lg [text-wrap:balance]">
                                {up === null
                                    ? 'C’est noté.'
                                    : up > 0
                                        ? `De « ${feelingLabel(started)} » à « ${feelingLabel(after)} » : ${up} cran${up > 1 ? 's' : ''} plus haut. Reste un instant avec cette sensation.`
                                        : up === 0
                                            ? 'Tu es resté stable, et tu as tenu. Un autre sujet te portera peut-être davantage.'
                                            : 'Ça arrive, et ta séance compte quand même. Essaie un sujet plus simple et plus doux.'}
                            </p>
                        )}

                        <div className="flex flex-wrap justify-center gap-3">
                            <button onClick={onClose} className={primary}>Terminer</button>
                            <button onClick={onAgain} className={secondary}>Recommencer</button>
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
};

export default FocusRunner;
