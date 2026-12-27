/** Le solide en cours et l'enregistrement d'une séance : partagé par Focus 17/68 et Segment Intending. */
import { useCallback, useEffect, useState } from 'react';
import { useFocusStore } from '@/store/useFocusStore';
import { getPolyhedron } from '@/data/focusPolyhedra';
import { engrave, type FocusSession } from '@/utils/focus/focusSession';
import { syncFocusHabitOnSession } from '@/utils/focusHabitSync';
import { loadFocusShapeData, saveFocusShapeData } from '@/utils/focusShapeStore';

export function useFocusPractice() {
    const add = useFocusStore((s) => s.add);
    const [solid, setSolid] = useState(loadFocusShapeData);
    useEffect(() => { saveFocusShapeData(solid); }, [solid]);

    const shape = getPolyhedron(solid.selected);
    const faces = solid.shapes[shape.id] ?? [];
    const quarters = solid.quarters[shape.id] ?? 0;

    const onHeld = useCallback((session: Omit<FocusSession, 'id'>) => {
        const result = engrave(faces, quarters, session.milestoneReached, shape.faceCount);
        setSolid((d) => ({
            ...d,
            shapes: { ...d.shapes, [shape.id]: result.faces },
            quarters: { ...d.quarters, [shape.id]: result.quarters },
            completions: result.completed ? { ...d.completions, [shape.id]: (d.completions[shape.id] ?? 0) + 1 } : d.completions,
        }));
        void syncFocusHabitOnSession();
        return { session: add(session), shapeCompleted: result.completed };
    }, [add, faces, quarters, shape]);

    return { solid, setSolid, shape, faces, quarters, onHeld };
}
