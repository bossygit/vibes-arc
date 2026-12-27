/** Les jours difficiles : on ne cherche rien de nouveau, on relit ses propres preuves, puis on se parle comme à un ami. */
import React, { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { proofsForHardDay, shownBy, type Proof } from '@/utils/appreciation/appreciation';

interface HardDayProps {
    proofs: Proof[];
    onFriendWords: (text: string) => Promise<boolean>;
    onBack: () => void;
}

const HardDay: React.FC<HardDayProps> = ({ proofs, onFriendWords, onBack }) => {
    const shown = useMemo(() => proofsForHardDay(proofs), [proofs]);
    const [words, setWords] = useState('');
    const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

    return (
        <section className="card" aria-labelledby="jour-difficile">
            <h2 id="jour-difficile" className="text-lg font-semibold text-slate-900">Aujourd’hui, tu n’as rien à prouver</h2>
            {shown.length > 0 ? (
                <>
                    <p className="mt-1 text-slate-600">Voici ce que tu as déjà écrit sur toi. C’est toujours vrai aujourd’hui.</p>
                    <ul className="mt-4 space-y-3">
                        {shown.map((p) => (
                            <li key={p.id} className="rounded-lg bg-emerald-50 p-4">
                                <p className="text-lg text-slate-900 break-words">{p.text}</p>
                                <p className="mt-1 text-sm text-emerald-900">
                                    {p.friend ? 'Tes mots d’ami.' : shownBy(p.quality)} {format(parseISO(p.date), 'd MMMM', { locale: fr })}
                                </p>
                            </li>
                        ))}
                    </ul>
                </>
            ) : (
                <p className="mt-1 text-slate-600">Ton carnet est encore vide, alors commence par ces quelques mots. Tu les retrouveras ici un autre jour.</p>
            )}

            {state === 'saved' ? (
                <p role="status" className="mt-6 text-slate-900">Gardé. Relis-les une fois, lentement, comme si un ami te les disait.</p>
            ) : (
                <form
                    className="mt-6"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setState('saving');
                        void onFriendWords(words.trim()).then((ok) => setState(ok ? 'saved' : 'failed'));
                    }}
                >
                    <label htmlFor="mots-ami" className="block font-medium text-slate-900">Qu’est-ce que tu dirais à un ami qui vit la même chose ?</label>
                    <textarea id="mots-ami" rows={3} maxLength={600} value={words} onChange={(e) => setWords(e.target.value)} placeholder="Écris-le comme si tu lui parlais" className="input-field mt-2 placeholder:text-slate-500" />
                    {state === 'failed' && <p role="alert" className="mt-2 text-sm text-red-700">Pas enregistré. Tes mots sont toujours là : vérifie ta connexion et réessaie.</p>}
                    <button type="submit" disabled={!words.trim() || state === 'saving'} className="btn-primary mt-3 w-full">Garder ces mots pour moi</button>
                </form>
            )}
            <button type="button" onClick={onBack} className="btn-secondary mt-3 w-full">Écrire un fait du jour</button>
        </section>
    );
};

export default HardDay;
