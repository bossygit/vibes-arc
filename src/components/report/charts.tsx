/** Graphiques du rapport : une seule teinte, du clair (peu) au foncé (beaucoup). */
import React, { useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { YearReport } from '@/utils/report/yearReport';

export const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
export const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const RAMP = ['#eef0f4', '#c7d2fe', '#818cf8', '#4f46e5', '#312e81'];
const level = (share: number) => (share <= 0 ? 0 : share < 0.2 ? 1 : share < 0.45 ? 2 : share < 0.7 ? 3 : 4);
export const shade = (share: number) => RAMP[level(share)];

export const Legend: React.FC<{ low: string; high: string }> = ({ low, high }) => (
    <div className="flex items-center gap-1.5 text-xs text-slate-500">
        {low}
        {RAMP.map((color) => <span key={color} className="w-3 h-3 rounded-sm" style={{ background: color }} />)}
        {high}
    </div>
);

/** L'année en un regard : une case par jour, une colonne par semaine. */
export const YearHeatmap: React.FC<{ days: YearReport['days']; max: number }> = ({ days, max }) => {
    const [picked, setPicked] = useState<number | null>(null);
    if (days.length === 0) return null;
    const offset = (days[0].date.getDay() + 6) % 7;
    const day = picked === null ? null : days[picked];
    const label = (d: YearReport['days'][number]) =>
        `${format(d.date, 'EEEE d MMMM', { locale: fr })} : ${d.count} ${d.count > 1 ? 'signaux' : 'signal'}`;

    return (
        <div>
            <div className="overflow-x-auto pb-2">
                <div className="grid grid-flow-col gap-[3px] w-max" style={{ gridTemplateRows: 'repeat(7, 12px)', gridAutoColumns: '12px' }}>
                    {Array.from({ length: offset }, (_, i) => <span key={`vide-${i}`} />)}
                    {days.map((d, i) => (
                        <button
                            key={i}
                            type="button"
                            tabIndex={-1}
                            title={label(d)}
                            aria-label={label(d)}
                            onClick={() => setPicked(i)}
                            onMouseEnter={() => setPicked(i)}
                            className={`rounded-[3px] ${picked === i ? 'ring-2 ring-slate-800' : ''}`}
                            style={{ background: shade(d.count / Math.max(1, max)) }}
                        />
                    ))}
                </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                <p className="text-xs text-slate-600" aria-live="polite">{day ? label(day) : 'Touche une case pour voir le jour.'}</p>
                <Legend low="0" high={`${max} signaux`} />
            </div>
        </div>
    );
};

export const Columns: React.FC<{ values: number[]; labels: string[]; titles: string[]; format: (v: number) => string }> = ({ values, labels, titles, format: show }) => {
    const max = Math.max(...values, 0.0001);
    return (
        <div className="flex items-end gap-0.5 sm:gap-1.5 h-40">
            {values.map((v, i) => (
                <div key={i} className="flex-1 h-full flex flex-col justify-end items-center gap-1" title={`${titles[i]} : ${show(v)}`}>
                    <span className="text-[10px] sm:text-xs text-slate-600 tabular-nums">{show(v)}</span>
                    <div className="w-full max-w-9 rounded-t bg-indigo-600" style={{ height: `${(v / max) * 75}%` }} />
                    <span className="text-xs text-slate-500">{labels[i]}</span>
                </div>
            ))}
        </div>
    );
};

/** Douze cases, une par mois ; hachuré tant que le signal n'existait pas. */
export const MonthStrip: React.FC<{ months: (number | null)[]; name: string }> = ({ months, name }) => (
    <div className="grid grid-cols-12 gap-0.5" role="img" aria-label={`${name}, mois par mois : ${months.map((m, i) => `${MONTH_NAMES[i]} ${m === null ? 'pas commencé' : `${Math.round(m * 100)} %`}`).join(', ')}`}>
        {months.map((m, i) => (
            <span
                key={i}
                className="h-6 rounded-sm"
                title={`${MONTH_NAMES[i]} : ${m === null ? 'pas encore commencé' : `${Math.round(m * 100)} % des jours`}`}
                style={{ background: m === null ? 'repeating-linear-gradient(45deg,#fff 0 3px,#e2e8f0 3px 4px)' : shade(m) }}
            />
        ))}
    </div>
);
