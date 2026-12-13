/**
 * « Est-ce que je deviens cette personne ? » — en un écran : jours incarnés sur 30,
 * tendance, 12 semaines par identité, et les trois familles par lesquelles on construit.
 */
import React, { useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { HabitPillar, Habit } from '@/types';
import { getDateForDay, formatDate } from '@/utils/dateUtils';
import { getCurrentDayIndex, isHabitActiveOnDay } from '@/utils/habitUtils';
import { getIdentityColorStyle } from '@/utils/identityColors';
import { PERIOD_DAYS, progressOf, stageOf } from '@/utils/identityProgress';
import IdentityPillars from './IdentityPillars';

/** Une seule teinte, du clair au foncé : 0 à 7 jours dans la semaine. */
const RAMP = ['#eef0f2', '#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'];

const PILLARS: { key: HabitPillar; label: string }[] = [
    { key: 'action', label: 'Actions' },
    { key: 'organisation', label: 'Organisation' },
    { key: 'pensee', label: 'Pensées' },
];

const Delta: React.FC<{ current: number; previous: number }> = ({ current, previous }) => {
    const d = current - previous;
    if (d > 0) return <span className="block text-sm text-emerald-700">▲ {d} j de plus</span>;
    if (d < 0) return <span className="block text-sm text-rose-700">▼ {-d} j de moins</span>;
    return <span className="block text-sm text-slate-500">= stable</span>;
};

const Weeks: React.FC<{ name: string; weeks: ReturnType<typeof progressOf>['weeks'] }> = ({ name, weeks }) => (
    <ol className="grid grid-cols-12 gap-0.5" aria-label={`${name} : jours avec une preuve sur les 12 dernières semaines`}>
        {weeks.map((w) => {
            const label = `du ${formatDate(getDateForDay(w.from))} au ${formatDate(getDateForDay(w.to))} : ${w.days} jour(s) sur 7`;
            return (
                <li
                    key={w.to}
                    title={label}
                    aria-label={label}
                    className="h-8 rounded flex items-center justify-center text-xs font-semibold"
                    style={{ background: RAMP[w.days], color: w.days >= 4 ? '#fff' : '#0f172a' }}
                >
                    {w.days || ''}
                </li>
            );
        })}
    </ol>
);

/** Cases à cocher du jour : action, puis organisation, puis pensée. */
const TodayChecks: React.FC<{
    identityName: string;
    habits: Habit[];
    todayIdx: number;
    pending: number[];
    failed: number | null;
    onToggle: (habitId: number) => void;
}> = ({ identityName, habits, todayIdx, pending, failed, onToggle }) => {
    const rank = (h: Habit) => {
        const i = PILLARS.findIndex((p) => p.key === h.pillar);
        return i < 0 ? PILLARS.length : i;
    };
    const today = habits.filter((h) => isHabitActiveOnDay(h, todayIdx)).sort((a, b) => rank(a) - rank(b));
    if (today.length === 0) return null;
    const done = today.filter((h) => !!h.progress[todayIdx]).length;

    return (
        <fieldset className="col-span-3 lg:col-span-4 min-w-0">
            <legend className="text-xs font-semibold text-slate-600 mb-1">
                Fait aujourd’hui · {done}/{today.length}<span className="sr-only"> ({identityName})</span>
            </legend>
            <div className="flex flex-wrap gap-1.5">
                {today.map((h) => {
                    const checked = !!h.progress[todayIdx];
                    return (
                        <label
                            key={h.id}
                            className={`flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg border cursor-pointer ${checked ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'} ${pending.includes(h.id) ? 'opacity-50' : ''}`}
                        >
                            <input
                                type="checkbox"
                                checked={checked}
                                disabled={pending.includes(h.id)}
                                onChange={() => onToggle(h.id)}
                                className="w-4 h-4 accent-emerald-600"
                            />
                            {h.type === 'stop' ? '⛔ ' : ''}{h.name}
                        </label>
                    );
                })}
            </div>
            {failed !== null && today.some((h) => h.id === failed) && (
                <p role="status" className="text-xs text-amber-800 mt-1">Enregistrement impossible. Réessaie.</p>
            )}
        </fieldset>
    );
};

const IdentityProgress: React.FC = () => {
    const habits = useAppStore((s) => s.habits);
    const identities = useAppStore((s) => s.identities);
    const setView = useAppStore((s) => s.setView);
    const setHabitPillar = useAppStore((s) => s.setHabitPillar);

    const toggleHabitDay = useAppStore((s) => s.toggleHabitDay);
    // Partagé entre les lignes : une même habitude peut servir plusieurs identités.
    const [pending, setPending] = useState<number[]>([]);
    const [failed, setFailed] = useState<number | null>(null);

    const todayIdx = getCurrentDayIndex();
    const toggleToday = async (habitId: number) => {
        const isChecked = () => !!useAppStore.getState().habits.find((h) => h.id === habitId)?.progress[todayIdx];
        const before = isChecked();
        setPending((p) => [...p, habitId]);
        setFailed(null);
        await toggleHabitDay(habitId, todayIdx);
        // toggleHabitDay journalise ses erreurs sans les relancer : vérifier le résultat.
        if (isChecked() === before) setFailed(habitId);
        setPending((p) => p.filter((id) => id !== habitId));
    };
    const linkedTo = (id: number): Habit[] => habits.filter((h) => h.linkedIdentities.includes(id));
    const linked = habits.filter((h) => h.linkedIdentities.length > 0);
    const overall = progressOf(linked, todayIdx);

    const rows = identities
        .map((identity) => {
            const signals = linkedTo(identity.id);
            return { identity, signals: signals.length, ...progressOf(signals, todayIdx) };
        })
        .sort((a, b) => b.current - a.current);

    const unclassified = habits.filter((h) => !h.pillar).length;

    if (identities.length === 0) {
        return (
            <section className="card text-center">
                <p className="text-slate-600 mb-3">Nomme d’abord la personne que tu deviens pour voir ta progression.</p>
                <button onClick={() => setView('identities')} className="font-medium text-indigo-700 underline">Créer une identité</button>
            </section>
        );
    }

    return (
        <section aria-labelledby="progression" className="space-y-4">
            <h2 id="progression" className="text-lg font-bold text-slate-800">Est-ce que je deviens cette personne ?</h2>

            <div className="card flex items-center gap-5 flex-wrap">
                <strong className="text-6xl leading-none text-slate-900">{overall.current}</strong>
                <div className="flex-1 min-w-[14rem]">
                    <p className="text-slate-700">jours sur les {PERIOD_DAYS} derniers où tu as posé au moins un acte de la personne que tu deviens.</p>
                    <Delta current={overall.current} previous={overall.previous} />
                </div>
            </div>

            <div className="card">
                <ul className="divide-y divide-slate-100">
                    {rows.map(({ identity, signals, current, previous, weeks }) => (
                        <li key={identity.id} className="py-3 grid grid-cols-[1fr_auto_auto] lg:grid-cols-[12rem_5rem_8rem_1fr] gap-3 items-center">
                            <div className="min-w-0">
                                <p className="font-bold text-slate-800 flex items-center gap-2">
                                    <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${getIdentityColorStyle(identity.color).dot}`} aria-hidden />
                                    <span className="min-w-0 break-words leading-tight">{identity.name}</span>
                                </p>
                                <p className="text-xs text-slate-500">
                                    {signals === 0 ? 'Aucun signal relié' : `${signals} ${signals > 1 ? 'signaux reliés' : 'signal relié'}`}
                                </p>
                            </div>
                            <p className="text-center">
                                <strong className="block text-3xl text-slate-900">{current}</strong>
                                <span className="text-xs text-slate-500">jours sur {PERIOD_DAYS}</span>
                            </p>
                            <div>
                                <span className="inline-block text-sm border border-slate-300 rounded-full px-2.5">{stageOf(current)}</span>
                                <Delta current={current} previous={previous} />
                            </div>
                            <div className="col-span-3 lg:col-span-1">
                                <Weeks name={identity.name} weeks={weeks} />
                            </div>
                            <TodayChecks
                                identityName={identity.name}
                                habits={linkedTo(identity.id)}
                                todayIdx={todayIdx}
                                pending={pending}
                                failed={failed}
                                onToggle={toggleToday}
                            />
                            <details className="col-span-3 lg:col-span-4">
                                <summary className="cursor-pointer text-sm text-indigo-700">
                                    Action, organisation et pensée · {PILLARS.filter((p) => linkedTo(identity.id).some((h) => h.pillar === p.key)).length}/3
                                </summary>
                                <div className="mt-3 max-w-xl"><IdentityPillars identity={identity} /></div>
                            </details>
                        </li>
                    ))}
                </ul>
                <div className="flex items-center justify-end gap-0.5 mt-3 text-xs text-slate-500 flex-wrap">
                    <span className="mr-2">chaque case = 1 semaine · jours avec une preuve : 0</span>
                    {RAMP.map((c) => <span key={c} className="w-3.5 h-3.5 rounded-sm" style={{ background: c }} aria-hidden />)}
                    <span className="ml-2">7</span>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PILLARS.map(({ key, label }) => {
                    const own = habits.filter((h) => h.pillar === key);
                    const p = progressOf(own, todayIdx);
                    return (
                        <div key={key} className="card">
                            <h3 className="font-bold text-slate-800">{label}</h3>
                            <p><strong className="text-3xl text-slate-900">{p.current}</strong> <span className="text-xs text-slate-500">jours sur {PERIOD_DAYS}</span></p>
                            <div className="h-2 rounded-full my-2" style={{ background: RAMP[1] }}>
                                <div className="h-full rounded-full" style={{ width: `${(p.current / PERIOD_DAYS) * 100}%`, background: RAMP[5] }} />
                            </div>
                            {own.length > 0 ? <Delta current={p.current} previous={p.previous} /> : <span className="block text-sm text-amber-800">Aucune habitude</span>}
                            <p className="text-xs text-slate-500 mt-1">{own.length} {own.length > 1 ? 'habitudes' : 'habitude'}</p>
                        </div>
                    );
                })}
            </div>

            <details className="card">
                <summary className="cursor-pointer font-medium text-slate-700">
                    Classer mes habitudes{unclassified > 0 ? ` — ${unclassified} à classer` : ''}
                </summary>
                <ul className="mt-3 divide-y divide-slate-100">
                    {habits.map((h) => (
                        <li key={h.id} className="py-2 flex items-center justify-between gap-3">
                            <label htmlFor={`pillar-${h.id}`} className="text-sm text-slate-700 min-w-0 truncate">{h.name}</label>
                            <select
                                id={`pillar-${h.id}`}
                                value={h.pillar ?? ''}
                                onChange={(e) => setHabitPillar(h.id, (e.target.value || undefined) as HabitPillar | undefined)}
                                className="border border-slate-300 rounded-lg text-sm px-2 py-1 bg-white"
                            >
                                <option value="">À classer</option>
                                <option value="action">Action</option>
                                <option value="organisation">Organisation</option>
                                <option value="pensee">Pensée</option>
                            </select>
                        </li>
                    ))}
                </ul>
            </details>

            <p className="text-xs text-slate-500">
                Paliers sur {PERIOD_DAYS} jours : Graine 0–7, Pousse 8–14, S’installe 15–22, Ancrée 23–30. Comparaison avec les {PERIOD_DAYS} jours précédents.
            </p>
        </section>
    );
};

export default IdentityProgress;
