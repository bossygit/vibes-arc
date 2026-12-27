/** Le carnet : les qualités, avec leurs preuves. */
import React, { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { NotebookSummary, Proof } from '@/utils/appreciation/appreciation';

const PAGE = 8;

const Notebook: React.FC<{ proofs: Proof[]; summary: NotebookSummary }> = ({ proofs, summary }) => {
    const [quality, setQuality] = useState<string | null>(null);
    const [all, setAll] = useState(false);
    const list = quality ? proofs.filter((p) => p.quality === quality) : proofs;
    const visible = all ? list : list.slice(0, PAGE);

    return (
        <section className="card" aria-labelledby="le-carnet">
            <h2 id="le-carnet" className="text-lg font-semibold text-slate-900">Ce que tu as déjà montré</h2>
            <p className="mt-1 text-slate-600">
                {summary.total} page{summary.total > 1 ? 's' : ''} dans ton carnet, {summary.daysThisWeek} jour{summary.daysThisWeek > 1 ? 's' : ''} sur les 7 derniers.
            </p>
            {summary.qualities.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Voir une qualité">
                    {summary.qualities.map((q) => {
                        const on = quality === q.label;
                        return (
                            <button key={q.label} type="button" aria-pressed={on} onClick={() => { setQuality(on ? null : q.label); setAll(false); }} className={`min-h-[2.75rem] rounded-lg px-3.5 text-sm font-medium transition-colors ${on ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100'}`}>
                                {q.label} <span className="tabular-nums">{q.count}</span>
                            </button>
                        );
                    })}
                </div>
            )}
            <ul className="mt-4 divide-y divide-slate-200">
                {visible.map((p) => (
                    <li key={p.id} className="py-3">
                        <p className="text-slate-900 break-words">{p.text}</p>
                        <p className="mt-0.5 text-sm text-slate-600">{p.quality}, {format(parseISO(p.date), 'd MMMM', { locale: fr })}</p>
                    </li>
                ))}
            </ul>
            {list.length > PAGE && !all && (
                <button type="button" onClick={() => setAll(true)} className="btn-secondary mt-2 w-full">Voir les {list.length}</button>
            )}
        </section>
    );
};

export default Notebook;
