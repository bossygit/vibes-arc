/** Dix repères de l'échelle émotionnelle, du plus lourd au plus léger. */
import React from 'react';
import { FEELINGS } from '@/utils/focus/focusSession';

interface FeelingPickerProps {
    legend: string;
    value: number | null;
    onChange: (score: number) => void;
    dark?: boolean;
}

const FeelingPicker: React.FC<FeelingPickerProps> = ({ legend, value, onChange, dark = false }) => (
    <fieldset>
        <legend className={`font-semibold ${dark ? 'text-xl text-white text-center w-full' : 'text-lg text-slate-900'}`}>{legend}</legend>
        <div className={`mt-3 flex flex-wrap gap-2 ${dark ? 'justify-center' : ''}`}>
            {FEELINGS.map((f) => {
                const active = value === f.score;
                const look = dark
                    ? active ? 'bg-white text-violet-950' : 'bg-white/10 text-white hover:bg-white/20'
                    : active ? 'bg-violet-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200';
                return (
                    <button key={f.score} type="button" aria-pressed={active} onClick={() => onChange(f.score)} className={`min-h-[2.75rem] rounded-lg px-3.5 text-sm font-medium transition-colors ${look}`}>
                        {f.label}
                    </button>
                );
            })}
        </div>
    </fieldset>
);

export default FeelingPicker;
