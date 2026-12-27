import { useAppStore } from '@/store/useAppStore';
import { getCurrentDayIndex } from '@/utils/habitUtils';
import { totalDays } from '@/utils/dateUtils';

const SEGMENT_HABIT_NAME = 'Segment Intending';

/** Coche le signal « Segment Intending » du jour dès qu'une intention est enregistrée. */
export async function syncSegmentHabit(): Promise<void> {
    const today = getCurrentDayIndex();
    if (today < 0 || today >= totalDays) return;
    try {
        const { habits, addHabit, toggleHabitDay } = useAppStore.getState();
        const habit = habits.find((h) => h.name === SEGMENT_HABIT_NAME)
            ?? await addHabit({ name: SEGMENT_HABIT_NAME, type: 'start', totalDays, linkedIdentities: [] });
        if (habit && !habit.progress[today]) await toggleHabitDay(habit.id, today);
    } catch {
        // L'intention est déjà enregistrée : la coche est un plus
    }
}
