/** Cocher un signal sans chercher dans le calendrier : aujourd'hui en un geste, et les 7 derniers jours. */
import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { formatDateFull, getDateForDay } from '@/utils/dateUtils';
import { getCurrentDayIndex, getHabitStartDayIndex, isHabitActiveOnDay } from '@/utils/habitUtils';

interface HabitQuickCheckProps {
    habit: Habit;
    onToggleDay: (habitId: number, dayIndex: number) => Promise<void>;
}

const HabitQuickCheck: React.FC<HabitQuickCheckProps> = ({ habit, onToggleDay }) => {
    const { skipsByHabit, toggleSkipDay } = useAppStore();
    const [busyDay, setBusyDay] = useState<number | null>(null);
    const today = getCurrentDayIndex();
    const skips = skipsByHabit[habit.id] || [];

    if (!isHabitActiveOnDay(habit, today)) {
        const start = getHabitStartDayIndex(habit);
        return (
            <p className="mt-5 text-sm text-slate-600">
                {today < start
                    ? `Ce signal commence le ${formatDateFull(getDateForDay(start))}.`
                    : `Ce signal s'est terminé le ${formatDateFull(getDateForDay(habit.progress.length - 1))}.`}
            </p>
        );
    }

    const done = !!habit.progress[today];
    const skipped = skips.includes(today);

    // Un second appui avant la réponse du serveur annulerait le premier.
    const toggle = async (day: number) => {
        if (busyDay !== null) return;
        setBusyDay(day);
        try {
            await onToggleDay(habit.id, day);
        } finally {
            setBusyDay(null);
        }
    };

    return (
        <div className="mt-5 space-y-4">
            <button
                onClick={() => void toggle(today)}
                aria-pressed={done}
                disabled={busyDay !== null}
                className={`w-full min-h-[56px] px-5 rounded-xl flex items-center justify-center gap-3 text-lg font-semibold transition-colors ${done
                    ? 'bg-green-100 text-green-800 hover:bg-green-200'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                    }`}
            >
                <span className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${done ? 'bg-green-700 text-white' : 'border-2 border-white'}`}>
                    {done && <Check className="w-4 h-4" strokeWidth={3} aria-hidden />}
                </span>
                {done ? 'Fait aujourd’hui' : 'Cocher aujourd’hui'}
            </button>

            <div className="grid grid-cols-7 gap-1.5 max-w-md" role="group" aria-label="7 derniers jours">
                {Array.from({ length: 7 }, (_, i) => today - 6 + i).map((day) => {
                    const date = getDateForDay(day);
                    const checked = !!habit.progress[day];
                    const active = isHabitActiveOnDay(habit, day);
                    return (
                        <button
                            key={day}
                            onClick={() => void toggle(day)}
                            disabled={!active || busyDay !== null}
                            aria-pressed={checked}
                            aria-label={format(date, 'EEEE d MMMM', { locale: fr })}
                            className={`h-14 rounded-lg flex flex-col items-center justify-center text-sm font-semibold transition-colors ${checked
                                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                                : !active
                                    ? 'bg-slate-50 text-slate-300 cursor-not-allowed'
                                    : skips.includes(day)
                                        ? 'bg-slate-200 text-slate-500 line-through'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                } ${day === today ? 'ring-2 ring-indigo-300 ring-offset-1' : ''}`}
                        >
                            <span className="text-xs font-medium opacity-80">{format(date, 'EEEEEE', { locale: fr })}</span>
                            {format(date, 'd')}
                        </button>
                    );
                })}
            </div>

            {!done && (
                <button
                    onClick={() => toggleSkipDay(habit.id, today)}
                    aria-pressed={skipped}
                    className="text-sm text-slate-600 underline underline-offset-2 hover:text-slate-900 py-1"
                >
                    {skipped ? 'Annuler le jour d’intégration' : 'Marquer aujourd’hui comme jour d’intégration'}
                </button>
            )}
        </div>
    );
};

export default HabitQuickCheck;
