/**
 * Segment Intending (Process #11 — Esther Hicks, Ask and It Is Given).
 * Avant chaque moment de la journée, décider comment on veut le vivre.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Check } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import DayEditor from '@/components/segments/DayEditor';
import OutcomeButtons from '@/components/segments/OutcomeButtons';
import SegmentComposer from '@/components/segments/SegmentComposer';
import { entryDay, loadDay, readyForOutcome, sameSegment, saveDay, stillFresh, summarizeWeek, viewDay, type DaySegment } from '@/utils/segments/segmentDay';
import { todayLocalISO } from '@/utils/dateUtils';

/** Le moment ouvert : un segment de la journée, ou un moment libre. */
type Open = { segment: DaySegment | null } | null;

const SegmentIntendingView: React.FC = () => {
    const entries = useAppStore((s) => s.segmentIntendingEntries);
    const load = useAppStore((s) => s.loadSegmentIntendingEntries);
    const [day, setDay] = useState(loadDay);
    const [editing, setEditing] = useState(false);
    const [open, setOpen] = useState<Open>(null);
    /** Change à chaque ouverture : un formulaire neuf, sauf pendant l'écran de confirmation */
    const [visit, setVisit] = useState(0);
    const [now, setNow] = useState(() => new Date());
    const [shown, setShown] = useState(5);
    const composer = useRef<HTMLElement>(null);

    useEffect(() => { void load(); }, [load]);
    useEffect(() => { saveDay(day); }, [day]);
    useEffect(() => {
        const tick = () => setNow(new Date());
        const id = window.setInterval(tick, 60_000);
        document.addEventListener('visibilitychange', tick);
        return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
    }, []);

    const view = useMemo(() => viewDay(day, entries, now), [day, entries, now]);
    const week = useMemo(() => summarizeWeek(entries, now), [entries, now]);
    const past = useMemo(() => entries.filter((e) => entryDay(e) !== todayLocalISO(now)), [entries, now]);

    // Le prochain moment s'ouvre tout seul ; il reste ouvert tant qu'on n'en choisit pas un autre.
    useEffect(() => {
        if (open === null && view.next) setOpen({ segment: view.next });
    }, [open, view.next]);

    const pick = (segment: DaySegment | null) => {
        setOpen({ segment });
        setVisit((v) => v + 1);
        composer.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
    const done = () => {
        setOpen(null);
        setVisit((v) => v + 1);
        setNow(new Date());
    };

    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Segment Intending</h1>
                <p className="text-slate-600 mt-2 max-w-2xl">Avant chaque moment de ta journée, décide comment tu veux le vivre. Une phrase suffit.</p>
                <p className="text-sm text-slate-600 mt-1">Inspiré d’Abraham-Hicks.</p>
            </header>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] items-start">
                <section ref={composer} className="card scroll-mt-20" aria-labelledby="segment-ouvert">
                    {open ? (
                        <>
                            <h2 id="segment-ouvert" className="mb-5 text-xl font-bold text-slate-900">
                                {open.segment ? open.segment.label : 'Un autre moment'}
                                {open.segment && <span className="ml-2 font-normal text-slate-600 tabular-nums">{open.segment.time}</span>}
                            </h2>
                            <SegmentComposer key={visit} segment={open.segment} onDone={done} />
                        </>
                    ) : (
                        <>
                            <h2 id="segment-ouvert" className="text-xl font-bold text-slate-900">{view.rows.some((r) => r.entry) ? 'Ta journée est posée.' : 'Rien d’autre de prévu aujourd’hui.'}</h2>
                            <p className="mt-2 text-slate-700">Un appel, une visite, un trajet ? Tu peux préparer n’importe quel moment.</p>
                            <button type="button" onClick={() => pick(null)} className="btn-primary mt-4">Préparer un autre moment</button>
                        </>
                    )}
                </section>

                <section className="card" aria-labelledby="ma-journee">
                    <div className="flex items-center justify-between gap-3">
                        <h2 id="ma-journee" className="text-lg font-semibold text-slate-900">Ta journée</h2>
                        {!editing && <button type="button" onClick={() => setEditing(true)} className="min-h-[2.75rem] px-3 -mr-3 rounded-lg text-sm font-medium text-violet-800 hover:bg-violet-50">Changer les moments</button>}
                    </div>
                    {editing ? (
                        <DayEditor day={day} onChange={setDay} onClose={() => { setEditing(false); setOpen(null); setVisit((v) => v + 1); }} />
                    ) : (
                        <>
                            <ol className="mt-2 divide-y divide-slate-200">
                                {view.rows.map(({ segment, entry }) => {
                                    const isNext = !!view.next && sameSegment(segment, view.next);
                                    const isOpen = !!open?.segment && sameSegment(segment, open.segment);
                                    return (
                                        <li key={`${segment.key}-${segment.label}`} className="py-1">
                                            {entry ? (
                                                <div className="flex gap-3 py-2.5">
                                                    <span className="w-12 flex-shrink-0 text-sm leading-6 text-slate-600 tabular-nums">{segment.time}</span>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="flex items-center gap-1.5 font-medium text-slate-900">{segment.label}<Check aria-label="intention posée" className="w-4 h-4 text-violet-700" /></p>
                                                        <p className="text-slate-700">{entry.chosenIntention}</p>
                                                        {(entry.outcome || readyForOutcome(entry, entries, now)) && <OutcomeButtons entry={entry} />}
                                                    </div>
                                                </div>
                                            ) : (
                                                <button type="button" aria-current={isOpen ? 'true' : undefined} onClick={() => pick(segment)} className={`flex w-full gap-3 -mx-3 px-3 py-2.5 rounded-lg text-left transition-colors ${isOpen ? 'bg-violet-50' : 'hover:bg-slate-50'}`} style={{ width: 'calc(100% + 1.5rem)' }}>
                                                    <span className="w-12 flex-shrink-0 text-sm leading-6 text-slate-600 tabular-nums">{segment.time}</span>
                                                    <span className="min-w-0 flex-1 font-medium text-slate-900">{segment.label}</span>
                                                    {isNext && <span className="text-sm leading-6 font-medium text-violet-800">Prochain</span>}
                                                </button>
                                            )}
                                        </li>
                                    );
                                })}
                                {view.extras.map((entry) => (
                                    <li key={entry.id} className="flex gap-3 py-3.5">
                                        <span className="w-12 flex-shrink-0 text-sm leading-6 text-slate-600 tabular-nums">{format(new Date(entry.createdAt), 'HH:mm')}</span>
                                        <div className="min-w-0 flex-1">
                                            <p className="flex items-center gap-1.5 font-medium text-slate-900">{entry.segmentLabel}<Check aria-label="intention posée" className="w-4 h-4 text-violet-700" /></p>
                                            <p className="text-slate-700">{entry.chosenIntention}</p>
                                            {(entry.outcome || readyForOutcome(entry, entries, now)) && <OutcomeButtons entry={entry} />}
                                        </div>
                                    </li>
                                ))}
                            </ol>
                            <button type="button" onClick={() => pick(null)} className="btn-secondary mt-3 w-full">Un autre moment</button>
                        </>
                    )}
                </section>
            </div>

            {past.length > 0 && (
                <section className="card" aria-labelledby="segments-passes">
                    <h2 id="segments-passes" className="text-lg font-semibold text-slate-900">Les jours d’avant</h2>
                    {week.segments > 0 && (
                        <p className="mt-1 text-slate-700">
                            Ces 7 derniers jours : {week.segments} moment{week.segments > 1 ? 's' : ''} préparé{week.segments > 1 ? 's' : ''}.
                            {week.rated >= 3 && ` ${week.wanted} sur ${week.rated} comme voulu, ou mieux.`}
                        </p>
                    )}
                    <ul className="mt-2 divide-y divide-slate-200">
                        {past.slice(0, shown).map((entry) => (
                            <li key={entry.id} className="py-3.5">
                                <p className="text-sm text-slate-600">{format(new Date(entry.createdAt), 'EEEE d MMMM', { locale: fr })}, {entry.segmentLabel}</p>
                                <p className="mt-0.5 text-slate-900">{entry.chosenIntention ?? 'Sans intention notée'}</p>
                                {(entry.outcome || stillFresh(entry, now)) && <OutcomeButtons entry={entry} />}
                            </li>
                        ))}
                    </ul>
                    {past.length > shown && <button type="button" onClick={() => setShown((n) => n + 10)} className="btn-secondary mt-3">Voir plus</button>}
                </section>
            )}
        </div>
    );
};

export default SegmentIntendingView;
