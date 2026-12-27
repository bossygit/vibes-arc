/** Dix-sept secondes pour ressentir la phrase : on lit, on respire, rien à écrire. */
import React, { useEffect, useState } from 'react';
import { FEEL_SECONDS, shownBy } from '@/utils/appreciation/appreciation';

const R = 46;
const LENGTH = 2 * Math.PI * R;

interface FeelTimerProps {
    text: string;
    quality: string;
    onDone: () => void;
}

const FeelTimer: React.FC<FeelTimerProps> = ({ text, quality, onDone }) => {
    const [elapsed, setElapsed] = useState(0);
    const finished = elapsed >= FEEL_SECONDS;

    useEffect(() => {
        const start = Date.now();
        const timer = window.setInterval(() => {
            const seconds = Math.min(FEEL_SECONDS, (Date.now() - start) / 1000);
            setElapsed(seconds);
            if (seconds >= FEEL_SECONDS) window.clearInterval(timer);
        }, 200);
        return () => window.clearInterval(timer);
    }, []);

    return (
        <section className="card text-center" aria-labelledby="ressentir">
            <h2 id="ressentir" className="text-lg font-semibold text-slate-900">{finished ? 'C’est à toi, et c’est vrai.' : 'Ressens-le, 17 secondes'}</h2>
            <p className="mt-4 text-xl text-slate-900 break-words">{text}</p>
            <p className="mt-1 text-lg text-emerald-800">{shownBy(quality)}</p>
            <div className="relative mx-auto my-5 h-28 w-28">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
                    <circle cx="50" cy="50" r={R} fill="none" strokeWidth="6" className="stroke-emerald-100" />
                    <circle cx="50" cy="50" r={R} fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-emerald-700" strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - elapsed / FEEL_SECONDS)} />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-2xl font-semibold tabular-nums text-slate-900" role="timer">{Math.ceil(FEEL_SECONDS - elapsed)}</span>
            </div>
            <p className="text-slate-600" role="status">{finished ? 'Gardé dans ton carnet.' : 'Relis la phrase lentement et respire. Revois le moment, comme si tu y étais.'}</p>
            <button type="button" onClick={onDone} className={`mt-5 w-full ${finished ? 'btn-primary' : 'btn-secondary'}`}>
                {finished ? 'Terminer' : 'Passer'}
            </button>
        </section>
    );
};

export default FeelTimer;
