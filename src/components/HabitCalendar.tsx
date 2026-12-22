import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, differenceInCalendarDays, format, getDaysInMonth, startOfMonth } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Habit } from '@/types';
import { getDateForDay, isFuture, isToday, startDate } from '@/utils/dateUtils';
import { useAppStore } from '@/store/useAppStore';
import { getCurrentDayIndex, getHabitStartDayIndex } from '@/utils/habitUtils';

interface HabitCalendarProps {
    habit: Habit;
    onToggleDay: (habitId: number, dayIndex: number) => void;
}

/** Un mois à la fois, ouvert sur le mois en cours (ou le dernier mois d'un signal terminé). */
const HabitCalendar: React.FC<HabitCalendarProps> = ({ habit, onToggleDay }) => {
    const { skipsByHabit } = useAppStore();
    const skips = skipsByHabit[habit.id] || [];
    const habitStartIdx = getHabitStartDayIndex(habit);

    const firstMonth = startOfMonth(getDateForDay(habitStartIdx));
    const lastDay = Math.max(habitStartIdx, Math.min(getCurrentDayIndex(), habit.progress.length - 1));
    const lastMonth = startOfMonth(getDateForDay(lastDay));

    const [month, setMonth] = useState(lastMonth);
    const isFirst = month <= firstMonth;
    const isLast = month >= lastMonth;

    const startDay = differenceInCalendarDays(month, startDate);
    const emptyCells = (month.getDay() + 6) % 7; // aligner lundi=0

    return (
        <div className="max-w-md">
            <div className="flex items-center justify-between mb-3">
                <button
                    onClick={() => setMonth((m) => addMonths(m, -1))}
                    disabled={isFirst}
                    aria-label="Mois précédent"
                    className="w-11 h-11 -ml-2 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                    <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="text-center" aria-live="polite">
                    <p className="font-semibold text-slate-800 first-letter:uppercase">{format(month, 'MMMM yyyy', { locale: fr })}</p>
                    {!isLast && (
                        <button onClick={() => setMonth(lastMonth)} className="text-sm text-indigo-600 hover:underline">
                            Revenir au dernier mois
                        </button>
                    )}
                </div>
                <button
                    onClick={() => setMonth((m) => addMonths(m, 1))}
                    disabled={isLast}
                    aria-label="Mois suivant"
                    className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                    <ChevronRight className="w-5 h-5" />
                </button>
            </div>

            <div className="habit-grid">
                {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((day, i) => (
                    <div key={i} className="text-center text-xs font-medium text-slate-500 py-1">
                        {day}
                    </div>
                ))}

                {Array.from({ length: emptyCells }, (_, i) => (
                    <div key={`empty-${i}`} />
                ))}

                {Array.from({ length: getDaysInMonth(month) }, (_, i) => {
                    const dayIndex = startDay + i;
                    const checked = habit.progress[dayIndex];
                    const date = getDateForDay(dayIndex);
                    const isFutureDate = isFuture(date);
                    const outOfRange = dayIndex < habitStartIdx || dayIndex < 0 || dayIndex >= habit.progress.length;

                    return (
                        <button
                            key={dayIndex}
                            onClick={() => onToggleDay(habit.id, dayIndex)}
                            disabled={isFutureDate || outOfRange}
                            aria-pressed={!!checked}
                            aria-label={format(date, 'd MMMM yyyy', { locale: fr })}
                            title={outOfRange ? 'Hors fenêtre du signal' : undefined}
                            className={`habit-day ${checked
                                ? 'habit-day-completed'
                                : outOfRange || isFutureDate
                                    ? 'bg-slate-50 text-slate-300 cursor-not-allowed'
                                    : skips.includes(dayIndex)
                                        ? 'bg-slate-200 text-slate-400 line-through'
                                        : 'habit-day-pending'
                                } ${isToday(date) ? 'ring-2 ring-indigo-300' : ''}`}
                        >
                            {i + 1}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default HabitCalendar;
