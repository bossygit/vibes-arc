/**
 * Symbole & émotion (étape Vision) — associer un symbole simple à un désir et à
 * l'émotion de le vivre, pour le retrouver dans la méditation « Tuning In to New Potentials ».
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSymbolStore } from '@/store/useSymbolStore';
import type { Desire } from '@/types';
import type { DesireSymbol, SymbolSessionMode } from '@/types/desireSymbol';
import {
    ANCHORED_DAYS,
    ANCHORED_STRENGTH,
    buildTimeline,
    colorOf,
    linkStats,
    sessionsOf,
    symbolForDesire,
    timelineDuration,
    type LinkState,
} from '@/utils/symbols/symbolModel';
import { formatShortDate } from '@/components/arc/format';
import { todayLocalISO } from '@/utils/dateUtils';
import SymbolDownload from './SymbolDownload';
import SymbolEditor from './SymbolEditor';
import SymbolGlyph from './SymbolGlyph';
import SymbolSession from './SymbolSession';

const CYCLE_OPTIONS = [3, 5, 7];
const STATE_LABEL: Record<LinkState, string> = { new: 'À associer', building: 'Association en cours', anchored: 'Ancré' };

const minutes = (cycles: number) => Math.round(timelineDuration(buildTimeline('association', cycles)) / 60000);
const decimal = (n: number) => n.toLocaleString('fr-FR');
const dayOf = (iso: string) => formatShortDate(todayLocalISO(new Date(iso)));

/** Notes « symbole seul », de la plus ancienne à la plus récente. */
const LinkHistory: React.FC<{ symbol: DesireSymbol }> = ({ symbol }) => {
    const sessions = useSymbolStore((s) => s.sessions);
    const own = useMemo(() => sessionsOf(symbol.id, sessions), [symbol.id, sessions]);
    const stats = linkStats(symbol.id, sessions);
    const notes = own.filter((s) => s.note).slice(-3).reverse();

    return (
        <section className="card" aria-labelledby="force-du-lien">
            <h2 id="force-du-lien" className="text-lg font-bold text-slate-800">La force du lien</h2>
            {own.length === 0 ? (
                <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                    Chaque séance se termine par le symbole seul. La note que tu lui donnes montre, jour après jour, s’il rappelle l’émotion sans aide.
                </p>
            ) : (
                <>
                    <p className="text-sm text-slate-600 mt-1">
                        <strong className="text-slate-800">{decimal(stats.strength ?? 0)} sur 10</strong> {own.length === 1 ? 'à ta première note' : `en moyenne sur tes ${Math.min(3, own.length)} dernières notes`}
                        {stats.change !== null && `, ${stats.change > 0 ? '+' : ''}${decimal(stats.change)} depuis tes débuts`}.
                    </p>
                    <div className="flex items-end gap-1.5 h-28 mt-5 border-b border-slate-200" role="img" aria-label={`Notes du symbole seul : ${own.slice(-20).map((s) => s.alone).join(', ')}`}>
                        {own.slice(-20).map((s) => (
                            <div key={s.id} className="flex-1 max-w-[28px] h-full flex flex-col justify-end items-center" title={`${dayOf(s.endedAt)} · ${s.mode === 'association' ? 'Association' : 'Rappel'} · ${s.alone}/10`}>
                                <span className="text-[11px] text-slate-600 tabular-nums mb-0.5">{s.alone}</span>
                                <div
                                    className="w-full rounded-t"
                                    style={{ height: `${Math.max(2, s.alone * 8)}%`, backgroundColor: colorOf(symbol.color).ink, opacity: s.mode === 'association' ? 1 : 0.45 }}
                                />
                            </div>
                        ))}
                    </div>
                    <div className="flex justify-between text-xs text-slate-500 mt-1.5">
                        <span>{dayOf(own.slice(-20)[0].endedAt)}</span>
                        <span>Plein : association. Clair : rappel.</span>
                    </div>
                    <p className="text-sm text-slate-600 mt-4">
                        {stats.state === 'anchored'
                            ? 'Ancré : le symbole rappelle l’émotion de lui-même. Un rappel de temps en temps suffit à l’entretenir.'
                            : `Ancré à partir de ${ANCHORED_STRENGTH} de moyenne, après ${ANCHORED_DAYS} jours de pratique. Tu en es à ${stats.days} jour${stats.days > 1 ? 's' : ''}.`}
                    </p>
                    {notes.length > 0 && (
                        <ul className="mt-4 pt-4 border-t border-slate-100 space-y-2">
                            {notes.map((s) => (
                                <li key={s.id} className="text-sm text-slate-700 break-words"><span className="text-slate-500">{dayOf(s.endedAt)} : </span>{s.note}</li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </section>
    );
};

const SymbolCard: React.FC<{ desire: Desire; symbol: DesireSymbol; onEdit: () => void; onStart: (mode: SymbolSessionMode, cycles: number) => void }> = ({ desire, symbol, onEdit, onStart }) => {
    const sessions = useSymbolStore((s) => s.sessions);
    const removeSymbol = useSymbolStore((s) => s.removeSymbol);
    const [cycles, setCycles] = useState(CYCLE_OPTIONS[0]);
    const [confirming, setConfirming] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const stats = linkStats(symbol.id, sessions);

    return (
        <section className="card" aria-labelledby="symbole-actuel">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <h2 id="symbole-actuel" className="text-lg font-bold text-slate-800 break-words">{desire.title}</h2>
                    <p className="text-sm text-slate-500">{STATE_LABEL[stats.state]}</p>
                </div>
                <div className="flex -mr-2">
                    <button onClick={onEdit} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">
                        <Pencil className="w-4 h-4" aria-hidden /> Modifier
                    </button>
                    <button onClick={() => setConfirming(true)} aria-label="Supprimer ce symbole" className="p-2.5 rounded-lg text-slate-500 hover:bg-slate-100">
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {confirming && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm bg-rose-50 border border-rose-200 rounded-lg px-3 py-2" role="alert">
                    <span className="text-rose-900 flex-1 min-w-[12rem]">Supprimer ce symbole et son suivi ? Le désir reste.</span>
                    <button onClick={() => removeSymbol(symbol.id)} className="px-3 py-2 rounded-lg bg-rose-700 text-white font-medium">Supprimer</button>
                    <button onClick={() => setConfirming(false)} className="px-3 py-2 rounded-lg text-slate-700 hover:bg-white">Garder</button>
                </div>
            )}

            {/* Disposition à mémoriser avant de fermer les yeux : l'intention, le symbole, l'émotion */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-5 md:gap-8 my-6">
                <div className="order-2 md:order-1 md:text-right">
                    <h3 className="text-sm font-semibold text-violet-700">Ce que je veux</h3>
                    {symbol.intentions.length > 0 ? (
                        <ul className="mt-1.5 space-y-1.5">
                            {symbol.intentions.map((t) => <li key={t} className="text-slate-700 break-words">{t}</li>)}
                        </ul>
                    ) : (
                        <p className="text-sm text-slate-500 mt-1.5">Aucune condition précisée.</p>
                    )}
                </div>
                <SymbolGlyph glyph={symbol.glyph} color={symbol.color} alive title={`Symbole de « ${desire.title} »`} className="order-1 md:order-2 w-52 h-52 md:w-60 md:h-60 mx-auto" />
                <div className="order-3">
                    <h3 className="text-sm font-semibold text-violet-700">Ce que je ressens</h3>
                    <ul className="mt-1.5 space-y-1.5">
                        {symbol.emotions.map((t) => <li key={t} className="text-slate-700">{t}</li>)}
                    </ul>
                    {symbol.memory && <p className="text-sm text-slate-500 mt-2 break-words">{symbol.memory}</p>}
                </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-5 border-t border-slate-100">
                <button onClick={() => onStart('association', cycles)} className="flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-violet-600 text-white font-medium hover:bg-violet-700 transition">
                    <Play className="w-4 h-4" aria-hidden /> Associer
                </button>
                <div className="flex p-1 bg-slate-100 rounded-lg" role="group" aria-label="Durée de la séance">
                    {CYCLE_OPTIONS.map((c) => (
                        <button
                            key={c}
                            aria-pressed={cycles === c}
                            aria-label={`${c} répétitions, environ ${minutes(c)} minutes`}
                            onClick={() => setCycles(c)}
                            className={`flex-1 px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition ${cycles === c ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                        >
                            {minutes(c)} min
                        </button>
                    ))}
                </div>
                <button onClick={() => onStart('recall', 0)} className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition sm:ml-auto">
                    <Eye className="w-4 h-4" aria-hidden /> Rappel de 15 s
                </button>
            </div>

            <button type="button" aria-expanded={downloading} aria-controls="telecharger-symbole" onClick={() => setDownloading((v) => !v)} className="mt-3 flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-violet-800 hover:bg-violet-50 transition">
                <Download className="w-4 h-4" aria-hidden /> {downloading ? 'Fermer le téléchargement' : 'Télécharger mon symbole'}
            </button>
            {downloading && <SymbolDownload symbol={symbol} title={desire.title} />}
        </section>
    );
};

const SymbolsView: React.FC = () => {
    const { desires, setView } = useAppStore();
    const { symbols, sessions, cloud, localWriteFailed, focusDesireId, setFocusDesire, sync, saveSymbol } = useSymbolStore();
    const [selectedId, setSelectedId] = useState<number | null>(focusDesireId);
    const [editing, setEditing] = useState(false);
    const [session, setSession] = useState<{ mode: SymbolSessionMode; cycles: number } | null>(null);

    useEffect(() => {
        void sync();
        setFocusDesire(null);
    }, [sync, setFocusDesire]);

    // Sur mobile, le désir choisi peut être hors de la rangée visible.
    const activeChip = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        activeChip.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [selectedId]);

    // Désirs actifs, plus ceux déjà réalisés qui ont gardé un symbole.
    const listed = desires.filter((d) => d.status !== 'closed' || symbolForDesire(d.id, symbols));
    const desire = listed.find((d) => d.id === selectedId) ?? listed.find((d) => symbolForDesire(d.id, symbols)) ?? listed[0] ?? null;
    const symbol = desire ? symbolForDesire(desire.id, symbols) : null;

    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Symbole & émotion</h1>
                <p className="text-slate-600 mt-2 max-w-2xl">
                    Donne à un désir un symbole simple, puis montre-le-toi chaque fois que l’émotion monte. À force, le symbole seul la rappelle, et tu l’emmènes dans ta méditation Tuning In.
                </p>
                <p className="text-sm text-slate-500 mt-1">Inspiré de Joe Dispenza.</p>
            </header>

            {(localWriteFailed || cloud === 'local-only' || cloud === 'error') && (
                <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2" role="status">
                    {localWriteFailed
                        ? 'Ce navigateur refuse d’enregistrer : tes changements seront perdus si la synchronisation échoue aussi.'
                        : cloud === 'local-only'
                            ? 'Tes symboles restent dans ce navigateur. Pour les retrouver sur tous tes appareils, applique la migration 20261222_desire_symbols.'
                            : 'Synchronisation impossible pour l’instant. Tout est gardé ici et sera renvoyé à la prochaine ouverture.'}
                </p>
            )}

            {!desire ? (
                <section className="card text-center">
                    <p className="font-medium text-slate-800">Il te faut d’abord un désir.</p>
                    <p className="text-sm text-slate-500 mt-1">Déclare ce que tu veux vivre au Tribunal de la Vie, puis reviens lui donner son symbole.</p>
                    <button onClick={() => setView('tribunal')} className="btn-primary mt-4">Déclarer un désir</button>
                </section>
            ) : (
                <>
                    {listed.length > 1 && (
                        <nav aria-label="Mes désirs" className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                            {listed.map((d) => {
                                const own = symbolForDesire(d.id, symbols);
                                const active = d.id === desire.id;
                                return (
                                    <button
                                        key={d.id}
                                        ref={active ? activeChip : undefined}
                                        aria-current={active ? 'true' : undefined}
                                        onClick={() => { setSelectedId(d.id); setEditing(false); }}
                                        className={`flex items-center gap-2.5 pl-2 pr-4 py-2 rounded-xl border text-left flex-shrink-0 max-w-[15rem] transition ${active ? 'border-violet-500 bg-violet-50' : 'border-slate-200 bg-white hover:border-slate-400'}`}
                                    >
                                        {own ? (
                                            <SymbolGlyph glyph={own.glyph} color={own.color} field={false} className="w-10 h-10 flex-shrink-0" />
                                        ) : (
                                            <span className="w-10 h-10 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center flex-shrink-0"><Plus className="w-4 h-4 text-slate-400" aria-hidden /></span>
                                        )}
                                        <span className="min-w-0">
                                            <span className="block text-sm font-medium text-slate-800 truncate">{d.title}</span>
                                            <span className="block text-xs text-slate-500">{own ? STATE_LABEL[linkStats(own.id, sessions).state] : 'Sans symbole'}</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </nav>
                    )}

                    {!symbol || editing ? (
                        <SymbolEditor
                            key={`${desire.id}-${symbol?.id ?? 'new'}`}
                            desire={desire}
                            symbol={symbol}
                            hasSessions={!!symbol && sessions.some((s) => s.symbolId === symbol.id)}
                            onSave={(draft) => { saveSymbol(desire.id, draft); setSelectedId(desire.id); setEditing(false); }}
                            onCancel={symbol ? () => setEditing(false) : undefined}
                        />
                    ) : (
                        <>
                            <SymbolCard key={symbol.id} desire={desire} symbol={symbol} onEdit={() => setEditing(true)} onStart={(mode, cycles) => setSession({ mode, cycles })} />
                            <LinkHistory symbol={symbol} />
                        </>
                    )}
                </>
            )}

            {session && symbol && desire && (
                <SymbolSession symbol={symbol} desireTitle={desire.title} mode={session.mode} cycles={session.cycles} onClose={() => setSession(null)} />
            )}
        </div>
    );
};

export default SymbolsView;
