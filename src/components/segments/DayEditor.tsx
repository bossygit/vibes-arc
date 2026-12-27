/** Choisir ses 3 à 5 moments habituels et leur heure. */
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { PREDEFINED_SEGMENTS } from '@/types';
import { MAX_SEGMENTS, USUAL_TIMES, sameSegment, sortDay, type DaySegment } from '@/utils/segments/segmentDay';

interface DayEditorProps {
    day: DaySegment[];
    onChange: (day: DaySegment[]) => void;
    onClose: () => void;
}

const DayEditor: React.FC<DayEditorProps> = ({ day, onChange, onClose }) => {
    const [name, setName] = useState('');
    const full = day.length >= MAX_SEGMENTS;
    const available = PREDEFINED_SEGMENTS.filter((p) => !day.some((s) => s.key === p.key));
    const add = (segment: DaySegment) => {
        if (!full && !day.some((s) => sameSegment(s, segment))) onChange(sortDay([...day, segment]));
    };

    return (
        <div className="mt-4 space-y-5">
            <ul className="divide-y divide-slate-200">
                {day.map((s) => (
                    <li key={`${s.key}-${s.label}`} className="flex items-center gap-3 py-2">
                        <input
                            type="time"
                            value={s.time}
                            aria-label={`Heure : ${s.label}`}
                            onChange={(e) => { if (e.target.value) onChange(day.map((x) => (x === s ? { ...x, time: e.target.value } : x))); }}
                            onBlur={() => onChange(sortDay(day))}
                            className="rounded-lg border border-slate-300 bg-white px-2 h-11 text-slate-800 tabular-nums"
                        />
                        <span className="flex-1 min-w-0 text-slate-800">{s.label}</span>
                        <button type="button" disabled={day.length === 1} onClick={() => onChange(day.filter((x) => x !== s))} aria-label={`Retirer ${s.label}`} className="p-3 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                            <X className="w-4 h-4" aria-hidden />
                        </button>
                    </li>
                ))}
            </ul>

            {full ? (
                <p className="text-sm text-slate-600">Cinq moments, c’est assez pour une journée. Retires-en un pour en ajouter un autre.</p>
            ) : (
                <div className="space-y-3">
                    <h3 className="text-sm font-medium text-slate-600">Ajouter un moment</h3>
                    <div className="flex flex-wrap gap-2">
                        {available.map((p) => (
                            <button key={p.key} type="button" onClick={() => add({ key: p.key, label: p.label, time: USUAL_TIMES[p.key] ?? '12:00' })} className="min-h-[2.75rem] rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-700 hover:border-slate-500 transition-colors">
                                {p.label}
                            </button>
                        ))}
                    </div>
                    <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!name.trim()) return;
                            add({ key: 'custom', label: name.trim(), time: '12:00' });
                            setName('');
                        }}
                    >
                        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Nom de ton moment" placeholder="Un moment à toi" className="input-field flex-1 min-w-0 placeholder:text-slate-500" />
                        <button type="submit" disabled={!name.trim()} className="btn-secondary px-4 disabled:opacity-50">Ajouter</button>
                    </form>
                </div>
            )}
            <button type="button" onClick={onClose} className="btn-primary w-full">C’est ma journée</button>
        </div>
    );
};

export default DayEditor;
