/** Bilan Focus 17/68 : ce que la pratique change, plutôt qu'un record de secondes. */
import React, { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { feelingLabel, type FocusSession, type FocusSummary } from '@/utils/focus/focusSession';

const duration = (seconds: number): string => {
    const total = Math.round(seconds);
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return min === 0 ? `${sec} s` : `${min} min${sec ? ` ${String(sec).padStart(2, '0')}` : ''}`;
};

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

const shade = (tiers: number): string => (tiers === 0 ? 'bg-slate-100' : tiers < 4 ? 'bg-violet-300' : tiers < 12 ? 'bg-violet-500' : 'bg-violet-700');

interface FocusDashboardProps {
    sessions: FocusSession[];
    summary: FocusSummary;
    onPick: (thought: string) => void;
}

const FocusDashboard: React.FC<FocusDashboardProps> = ({ sessions, summary, onPick }) => {
    const [shown, setShown] = useState(5);
    const held = sessions.filter((s) => s.milestoneReached > 0);
    const { week, rated, lifting } = summary;

    return (
        <section className="card space-y-7" aria-labelledby="focus-bilan">
            <div>
                <h2 id="focus-bilan" className="text-lg font-semibold text-slate-900">Ce que ça change</h2>
                <p className="text-slate-700 mt-1">
                    {week.sessions > 0
                        ? `Ces 7 derniers jours : ${plural(week.sessions, 'séance')}, ${duration(week.seconds)} d’écriture positive.`
                        : `Pas de séance ces 7 derniers jours. Tes ${plural(summary.total, 'séance')} restent acquises, 17 secondes suffisent pour reprendre.`}
                    {rated.sessions > 0 && ` Tu as fini plus haut ${rated.lifted} fois sur ${rated.sessions}.`}
                </p>
            </div>

            <div>
                <h3 className="text-sm font-semibold text-slate-800">{plural(summary.activeDays, 'jour')} de pratique sur 28</h3>
                <div className="mt-2 grid grid-cols-[repeat(14,minmax(0,1fr))] sm:grid-cols-[repeat(28,minmax(0,1fr))] gap-1">
                    {summary.days.map((d) => {
                        const label = `${format(parseISO(d.date), 'd MMMM', { locale: fr })} : ${d.tiers === 0 ? 'pas de séance' : plural(d.tiers, 'palier')}`;
                        return <span key={d.date} role="img" aria-label={label} title={label} className={`aspect-square rounded ${shade(d.tiers)}`} />;
                    })}
                </div>
            </div>

            {lifting.length > 0 && (
                <div>
                    <h3 className="text-sm font-semibold text-slate-800">Les sujets qui te font monter</h3>
                    <ul className="mt-2 divide-y divide-slate-200">
                        {lifting.map((t) => (
                            <li key={t.thought} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                                <span className="w-full sm:w-auto sm:flex-1 min-w-0 text-slate-800">{t.thought}</span>
                                <span className="flex-1 sm:flex-none text-sm text-slate-600 whitespace-nowrap">+{t.averageSteps.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} cran{t.averageSteps >= 2 ? 's' : ''}</span>
                                <button onClick={() => onPick(t.thought)} className="min-h-[2.75rem] px-3 rounded-lg text-sm font-medium text-violet-800 bg-violet-50 hover:bg-violet-100 transition-colors">Reprendre</button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <div>
                <h3 className="text-sm font-semibold text-slate-800">Tes séances</h3>
                <ul className="mt-2 divide-y divide-slate-200">
                    {held.slice(0, shown).map((s) => {
                        const from = feelingLabel(s.before);
                        const to = feelingLabel(s.after);
                        return (
                            <li key={s.id} className="py-3">
                                <p className="text-slate-800">{s.thought || 'Sans sujet'}</p>
                                <p className="text-sm text-slate-600 mt-0.5">
                                    {format(new Date(s.startedAt), 'd MMMM à HH:mm', { locale: fr })}, {Math.round(s.seconds)} s
                                    {from && to && `, de « ${from} » à « ${to} »`}
                                </p>
                                {s.text && (
                                    <details className="mt-1">
                                        <summary className="cursor-pointer text-sm font-medium text-violet-800 py-1">Relire</summary>
                                        <p className="mt-1 whitespace-pre-wrap text-slate-700 bg-slate-50 rounded-lg p-3">{s.text}</p>
                                    </details>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {held.length > shown && <button onClick={() => setShown((n) => n + 10)} className="btn-secondary mt-3">Voir plus</button>}
            </div>
        </section>
    );
};

export default FocusDashboard;
