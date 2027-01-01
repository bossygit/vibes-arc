/**
 * Étape 4 · Évolution — le rapport 2026 : les signaux et les identités de l'année
 * en images, puis l'avis écrit (table annual_reviews).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAppStore } from '@/store/useAppStore';
import SupabaseDatabaseClient from '@/database/supabase-client';
import { buildYearReport, GAP_DAYS } from '@/utils/report/yearReport';
import { Columns, Legend, MONTHS, MONTH_NAMES, MonthStrip, YearHeatmap } from './charts';
import ReviewText, { AnnualReview } from './ReviewText';

const YEAR = 2026;
const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const percent = (v: number) => `${Math.round(v * 100)} %`;
const oneDecimal = (v: number) => v.toFixed(1).replace('.', ',');

const Section: React.FC<{ title: string; hint: string; children: React.ReactNode }> = ({ title, hint, children }) => (
    <section className="card">
        <h2 className="text-lg font-bold text-slate-800">{title}</h2>
        <p className="text-sm text-slate-500 mb-4">{hint}</p>
        {children}
    </section>
);

const Report2026View: React.FC = () => {
    const habits = useAppStore((s) => s.habits);
    const identities = useAppStore((s) => s.identities);
    const [review, setReview] = useState<AnnualReview | null>(null);
    const [reviewError, setReviewError] = useState(false);

    useEffect(() => {
        SupabaseDatabaseClient.getInstance()
            .getAnnualReview(YEAR)
            .then((content) => setReview(content as AnnualReview | null))
            .catch((error) => {
                console.error('Rapport annuel : avis illisible', error);
                setReviewError(true);
            });
    }, []);

    const report = useMemo(() => buildYearReport(habits, identities, YEAR), [habits, identities]);

    if (habits.length === 0) {
        return <p className="card text-sm text-slate-500">Aucun signal à analyser pour le moment.</p>;
    }

    const best = report.habits.reduce((a, b) => (b.bestRun > a.bestRun ? b : a), report.habits[0]);
    const tiles = [
        { label: 'Jours avec au moins un signal', value: `${report.activeDays}`, hint: `sur ${report.days.length}` },
        { label: 'Signaux cochés', value: `${report.totalChecks}`, hint: `${oneDecimal(report.totalChecks / Math.max(1, report.days.length))} par jour en moyenne` },
        { label: 'Plus longue série', value: `${best?.bestRun ?? 0} j`, hint: best?.name },
        { label: `Vides de ${GAP_DAYS} jours ou plus`, value: `${report.gaps.length}`, hint: report.gaps.length ? `le plus long : ${Math.max(...report.gaps.map((g) => g.length))} jours` : 'aucun' },
    ];

    return (
        <div className="space-y-4">
            <header>
                <h1 className="text-3xl font-bold text-slate-900">Mon année {YEAR}</h1>
                <p className="text-slate-600">Ce que j’ai réellement pratiqué, et qui cela commence à faire de moi.</p>
            </header>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {tiles.map((t) => (
                    <div key={t.label} className="bg-white rounded-2xl border border-slate-200 shadow-soft p-4">
                        <p className="text-xs font-medium text-slate-500">{t.label}</p>
                        <p className="text-3xl font-bold text-slate-900 mt-1">{t.value}</p>
                        <p className="text-xs text-slate-500">{t.hint}</p>
                    </div>
                ))}
            </div>

            <Section title="Chaque jour de l’année" hint="Plus la case est foncée, plus tu as coché de signaux. Les plages claires sont les vides.">
                <YearHeatmap days={report.days} max={Math.max(1, ...report.days.map((d) => d.count))} />
                {report.gaps.length > 0 && (
                    <p className="text-xs text-slate-600 mt-3">
                        Vides : {report.gaps.map((g) => `${g.length} j à partir du ${format(g.from, 'd MMMM', { locale: fr })}`).join(' · ')}
                    </p>
                )}
            </Section>

            <div className="grid lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                    <Section title="Le rythme, mois par mois" hint="Signaux cochés par jour, en moyenne.">
                        <Columns values={report.monthly} labels={MONTHS} titles={MONTH_NAMES} format={oneDecimal} />
                    </Section>
                </div>
                <Section title="Les jours de la semaine" hint="Même mesure, par jour.">
                    <Columns values={report.weekdays} labels={WEEKDAYS.map((d) => d.slice(0, 2))} titles={WEEKDAYS} format={oneDecimal} />
                </Section>
            </div>

            <Section title="Mes habitudes" hint="Part des jours tenus depuis le début de chaque signal, puis le détail de janvier à décembre.">
                <div className="mb-3"><Legend low="0 %" high="70 % et plus" /></div>
                <ul className="space-y-3">
                    {report.habits.map((h) => (
                        <li key={h.id} className="grid grid-cols-1 md:grid-cols-[14rem_1fr_11rem] gap-1 md:gap-4 md:items-center">
                            <p className="text-sm font-semibold text-slate-800">{h.type === 'stop' ? '⛔ ' : ''}{h.name}</p>
                            <MonthStrip months={h.months} name={h.name} />
                            <p className="text-xs text-slate-500 tabular-nums">
                                <strong className="text-sm text-slate-900">{percent(h.rate)}</strong> · {h.done}/{h.possible} j · série {h.bestRun} j
                            </p>
                        </li>
                    ))}
                </ul>
            </Section>

            <Section title="Mes identités" hint="Un jour compte dès qu’un seul des signaux liés est coché. Une identité avec beaucoup de signaux monte donc plus facilement.">
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {report.identities.map((identity) => (
                        <article key={identity.id} className="rounded-xl border border-slate-200 p-4">
                            <h3 className="font-semibold text-slate-800">{identity.name}</h3>
                            <p className="mt-1">
                                <span className="text-2xl font-bold text-slate-900">{identity.done}</span>
                                <span className="text-xs text-slate-500"> jours de preuve sur {report.days.length}</span>
                            </p>
                            <div className="my-2"><MonthStrip months={identity.months} name={identity.name} /></div>
                            <p className="text-xs text-slate-500">
                                {identity.signals.length} {identity.signals.length > 1 ? 'signaux' : 'signal'} : {identity.signals.join(', ') || 'aucun'}
                            </p>
                        </article>
                    ))}
                </div>
            </Section>

            {review && <ReviewText review={review} />}
            {reviewError && <p className="card text-sm text-rose-700">L’avis écrit n’a pas pu être chargé. Recharge la page pour réessayer.</p>}
        </div>
    );
};

export default Report2026View;
