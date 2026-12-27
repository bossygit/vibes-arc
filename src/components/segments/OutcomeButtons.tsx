/** « Comment c'était ? » : un geste suffit, un mot si on veut. */
import React, { useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import type { SegmentIntendingEntry } from '@/types';
import { OUTCOMES, composeOutcome, readOutcome, type Outcome } from '@/utils/segments/segmentDay';

const OutcomeButtons: React.FC<{ entry: SegmentIntendingEntry }> = ({ entry }) => {
    const setSegmentOutcome = useAppStore((s) => s.setSegmentOutcome);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [note, setNote] = useState<string | null>(null);
    const current = readOutcome(entry.outcome);

    const save = async (value: string) => {
        setBusy(true);
        setFailed(false);
        await setSegmentOutcome(entry.id, value);
        const stored = useAppStore.getState().segmentIntendingEntries.find((e) => e.id === entry.id)?.outcome;
        setFailed(stored !== value);
        setBusy(false);
        return stored === value;
    };

    const error = failed && <p role="alert" className="mt-2 text-sm text-red-700">Pas enregistré. Vérifie ta connexion et réessaie.</p>;

    if (!entry.outcome) {
        return (
            <div className="mt-2">
                <p className="text-sm text-slate-600">Comment c’était ?</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                    {OUTCOMES.map((o) => (
                        <button key={o} type="button" disabled={busy} onClick={() => void save(o)} className="min-h-[2.75rem] rounded-lg bg-slate-100 px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-200 disabled:opacity-50 transition-colors">
                            {o}
                        </button>
                    ))}
                </div>
                {error}
            </div>
        );
    }

    return (
        <div className="mt-1.5">
            <p className="text-sm text-slate-700">
                {current.outcome && <span className="font-medium text-violet-900">{current.outcome}</span>}
                {current.outcome && current.note && ', '}
                {current.note}
                {current.outcome && !current.note && note === null && (
                    <button type="button" onClick={() => setNote('')} className="ml-1 min-h-[2.75rem] px-2 text-violet-800 underline underline-offset-2 hover:text-violet-950">Ajouter un mot</button>
                )}
            </p>
            {note !== null && (
                <form
                    className="mt-1 flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void save(composeOutcome(current.outcome as Outcome, note)).then((ok) => { if (ok) setNote(null); });
                    }}
                >
                    <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} aria-label="Un mot sur ce moment" className="input-field flex-1 min-w-0 py-2" />
                    <button type="submit" disabled={busy || !note.trim()} className="btn-secondary px-4 py-2 disabled:opacity-50">Garder</button>
                </form>
            )}
            {error}
        </div>
    );
};

export default OutcomeButtons;
