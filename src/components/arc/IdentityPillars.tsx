/**
 * Pour une identité : une action, une habitude d'organisation et une pensée.
 * Chaque saisie est un vrai signal quotidien, relié à l'identité et classé.
 */
import React, { useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import type { HabitPillar, Identity } from '@/types';
import { totalDays } from '@/utils/dateUtils';
import { planEntry } from '@/utils/identityEntry';

export const PILLAR_SLOTS: { key: HabitPillar; label: string; plural: string; placeholder: string }[] = [
    { key: 'action', label: 'Action', plural: 'Actions', placeholder: 'Ex. : marcher 20 minutes' },
    { key: 'organisation', label: 'Organisation', plural: 'Organisation', placeholder: 'Ex. : préparer demain avant 21 h' },
    { key: 'pensee', label: 'Pensée', plural: 'Pensées', placeholder: 'Ex. : je termine ce que je commence' },
];

const Slot: React.FC<{ identity: Identity; slot: (typeof PILLAR_SLOTS)[number] }> = ({ identity, slot }) => {
    const habits = useAppStore((s) => s.habits);
    const addHabit = useAppStore((s) => s.addHabit);
    const linkHabitToIdentity = useAppStore((s) => s.linkHabitToIdentity);
    const setHabitPillar = useAppStore((s) => s.setHabitPillar);
    const [value, setValue] = useState('');
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    const own = habits.filter((h) => h.pillar === slot.key && h.linkedIdentities.includes(identity.id));
    const suggestions = habits.filter((h) => (!h.pillar || h.pillar === slot.key) && !own.some((o) => o.id === h.id));
    const inputId = `entry-${identity.id}-${slot.key}`;
    const showInput = open || own.length === 0;

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const plan = planEntry(habits, value, identity.id, slot.key);
        if (plan.kind === 'empty' || busy) return;
        if (plan.kind === 'already') return setMessage(`« ${plan.name} » est déjà là.`);
        if (plan.kind === 'conflict') {
            const other = PILLAR_SLOTS.find((s) => s.key === plan.pillar)!.plural;
            return setMessage(`« ${plan.name} » est déjà classée dans ${other}.`);
        }
        setBusy(true);
        setMessage(null);
        try {
            if (plan.kind === 'create') {
                await addHabit({ name: plan.name, type: 'start', totalDays, linkedIdentities: [identity.id], pillar: slot.key });
            } else {
                if (plan.needsPillar) await setHabitPillar(plan.habitId, slot.key);
                if (plan.needsLink) await linkHabitToIdentity(plan.habitId, identity.id);
                // Ces deux actions journalisent leurs erreurs sans les relancer : vérifier le résultat.
                const after = useAppStore.getState().habits.find((h) => h.id === plan.habitId);
                if (after?.pillar !== slot.key || !after.linkedIdentities.includes(identity.id)) throw new Error('non enregistré');
            }
            setValue('');
            setOpen(false);
        } catch {
            setMessage('Enregistrement impossible. Réessaie.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div>
            <label htmlFor={inputId} className="text-xs font-semibold text-slate-600">{slot.label}</label>
            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {own.map((h) => (
                    <span key={h.id} className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {h.type === 'stop' ? '⛔ ' : ''}{h.name}
                    </span>
                ))}
                {!showInput && (
                    <button type="button" onClick={() => setOpen(true)} className="text-xs font-medium text-indigo-700 underline">
                        + Ajouter<span className="sr-only"> ({slot.label}, {identity.name})</span>
                    </button>
                )}
            </div>
            {showInput && (
                <form onSubmit={submit} className="flex gap-2 mt-1">
                    <input
                        id={inputId}
                        list={`${inputId}-list`}
                        value={value}
                        onChange={(e) => { setValue(e.target.value); setMessage(null); }}
                        placeholder={slot.placeholder}
                        maxLength={120}
                        className="flex-1 min-w-0 text-sm border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                    />
                    <datalist id={`${inputId}-list`}>
                        {suggestions.map((h) => <option key={h.id} value={h.name.trim()} />)}
                    </datalist>
                    <button type="submit" disabled={busy || !value.trim()} className="text-sm font-medium px-3 rounded-lg bg-indigo-600 text-white disabled:opacity-40">
                        {busy ? '…' : 'Ajouter'}
                    </button>
                </form>
            )}
            {message && <p role="status" className="text-xs text-amber-800 mt-1">{message}</p>}
        </div>
    );
};

const IdentityPillars: React.FC<{ identity: Identity }> = ({ identity }) => {
    const habits = useAppStore((s) => s.habits);
    const unclassified = habits.filter((h) => !h.pillar && h.linkedIdentities.includes(identity.id));
    return (
        <div className="space-y-3">
            {PILLAR_SLOTS.map((slot) => <Slot key={slot.key} identity={identity} slot={slot} />)}
            {unclassified.length > 0 && (
                <p className="text-xs text-slate-500">À classer : {unclassified.map((h) => h.name).join(' · ')}</p>
            )}
        </div>
    );
};

export default IdentityPillars;
