/** L'avis écrit de l'année, lu depuis la base (privé, jamais dans le code). */
import React from 'react';

type Point = { title: string; text: string };

export interface AnnualReview {
    verdict: string[];
    strengths: Point[];
    truths: Point[];
    secondOpinion?: (Point & { stance: 'accord' | 'nuance' | 'désaccord' })[];
    plan: Point[];
    limits?: string;
    author?: string;
}

const STANCE = {
    accord: 'bg-emerald-100 text-emerald-800',
    nuance: 'bg-amber-100 text-amber-800',
    désaccord: 'bg-rose-100 text-rose-800',
} as const;

const Points: React.FC<{ heading: string; points: Point[]; numbered?: boolean }> = ({ heading, points, numbered }) => (
    <section className="card">
        <h3 className="text-lg font-bold text-slate-800 mb-3">{heading}</h3>
        <ol className="space-y-4">
            {points.map((p, i) => (
                <li key={p.title}>
                    <p className="font-semibold text-slate-800">{numbered ? `${i + 1}. ` : ''}{p.title}</p>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{p.text}</p>
                </li>
            ))}
        </ol>
    </section>
);

const ReviewText: React.FC<{ review: AnnualReview }> = ({ review }) => (
    <div className="space-y-4">
        <section className="rounded-2xl bg-slate-900 text-white p-5 md:p-7">
            <h2 className="text-xl font-bold">Mon avis, sans détour</h2>
            {review.verdict.map((p) => <p key={p} className="mt-3 leading-relaxed text-slate-100">{p}</p>)}
            {review.author && <p className="mt-4 text-xs text-slate-400">{review.author}</p>}
        </section>
        <div className="grid md:grid-cols-2 gap-4">
            <Points heading="Ce qui est solide" points={review.strengths} />
            <Points heading="Ce que tu dois entendre" points={review.truths} />
        </div>
        {review.secondOpinion && review.secondOpinion.length > 0 && (
            <section className="card">
                <h3 className="text-lg font-bold text-slate-800 mb-3">L’analyse de l’autre agent, confrontée aux chiffres</h3>
                <ul className="space-y-4">
                    {review.secondOpinion.map((p) => (
                        <li key={p.title}>
                            <p className="font-semibold text-slate-800">
                                <span className={`text-xs font-medium rounded px-2 py-0.5 mr-2 ${STANCE[p.stance] ?? ''}`}>{p.stance}</span>
                                {p.title}
                            </p>
                            <p className="text-sm text-slate-600 mt-1 leading-relaxed">{p.text}</p>
                        </li>
                    ))}
                </ul>
            </section>
        )}
        <Points heading="Pour 2027" points={review.plan} numbered />
        {review.limits && <p className="text-xs text-slate-500 leading-relaxed">{review.limits}</p>}
    </div>
);

export default ReviewText;
