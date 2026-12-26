/**
 * Le chèque du jour, présenté comme un vrai chèque : montant en chiffres et en lettres,
 * bénéficiaire, lieu, date, signature. La banque est imaginaire et la bande du bas le dit,
 * à la place de la ligne magnétique d'un chèque bancaire.
 */
import React from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { amountInWords } from '@/utils/amountInWords';

const INK: React.CSSProperties = { fontFamily: '"Bradley Hand", "Segoe Print", "Noteworthy", "Comic Neue", cursive', color: '#1d2f8f' };
const SIGNATURE: React.CSSProperties = { fontFamily: '"Snell Roundhand", "Savoye LET", "Segoe Script", "Dancing Script", cursive', color: '#1d2f8f' };

/** Fond guilloché : des ondes fines et décalées, comme sur un papier de sécurité. */
const Guilloche: React.FC = () => (
    <svg aria-hidden className="absolute inset-0 w-full h-full" viewBox="0 0 800 360" preserveAspectRatio="xMidYMid slice" fill="none">
        {Array.from({ length: 26 }, (_, i) => {
            const y = i * 15 - 8;
            const a = 16 + 9 * Math.sin(i / 3);
            return <path key={i} d={`M-20 ${y} C 120 ${y - a}, 180 ${y + a}, 320 ${y} S 520 ${y - a}, 640 ${y} S 780 ${y + a}, 840 ${y}`} stroke={i % 2 ? '#7c5cd6' : '#d99a1c'} strokeOpacity={0.2} strokeWidth={0.9} />;
        })}
        {Array.from({ length: 18 }, (_, i) => (
            <ellipse key={`r${i}`} cx={430} cy={185} rx={120} ry={42} transform={`rotate(${i * 10} 430 185)`} stroke="#7c5cd6" strokeOpacity={0.12} strokeWidth={0.9} />
        ))}
    </svg>
);

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <span className="text-xs text-slate-600 whitespace-nowrap">{children}</span>
);

interface AbundanceChequeProps {
    day: number;
    date: string;
    amount: number;
    currency: string;
    holder: string;
    onHolderChange: (name: string) => void;
    received: boolean;
}

const AbundanceCheque: React.FC<AbundanceChequeProps> = ({ day, date, amount, currency, holder, onHolderChange, received }) => {
    const number = String(day).padStart(7, '0');
    const figures = Math.floor(amount).toLocaleString('fr-FR');
    return (
        <article aria-label={`Chèque imaginaire du jour ${day} : ${figures} ${currency}`} className="relative overflow-hidden rounded-md border border-violet-300 bg-[#f7f4ff] shadow-medium text-slate-800">
            <Guilloche />
            <div className="relative p-4 sm:p-6 sm:pb-4">
                {/* Banque, numéro, montant en chiffres */}
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="flex items-center gap-3">
                        <svg aria-hidden viewBox="0 0 48 30" className="w-12 h-auto flex-shrink-0">
                            <path d="M4 26a20 20 0 0 1 40 0" fill="none" stroke="#4c1d95" strokeWidth="5" strokeLinecap="round" />
                            <path d="M14 28a10 10 0 0 1 20 0z" fill="#d99a1c" />
                        </svg>
                        <div>
                            <p className="font-bold text-violet-950 leading-tight">BANQUE DE L’ABONDANCE</p>
                            <p className="text-xs text-slate-600">Agence Pleine Confiance</p>
                        </div>
                    </div>
                    <div className="sm:text-right">
                        <p className="text-xs text-slate-600">Chèque n° <span className="font-mono text-slate-800">{number}</span></p>
                        <p className="mt-1 inline-flex items-baseline gap-2 border-2 border-violet-900 bg-white px-3 py-1.5">
                            <span className="text-xs font-semibold text-slate-600">B.P.</span>
                            <span className="text-2xl font-bold tabular-nums whitespace-nowrap" style={INK}># {figures} #</span>
                            <span className="text-sm font-semibold">{currency}</span>
                        </p>
                    </div>
                </div>

                {/* Montant en lettres, sur deux lignes */}
                <div className="mt-5">
                    <Label>Payez contre ce chèque la somme de</Label>
                    <p
                        className="mt-0.5 min-h-[4.5rem] text-lg sm:text-xl leading-9 [&>span]:relative [&>span]:top-1"
                        style={{ ...INK, backgroundImage: 'linear-gradient(to bottom, transparent calc(2.25rem - 1px), #64748b 1px)', backgroundSize: '100% 2.25rem' }}
                    >
                        <span>{amountInWords(amount, currency)}</span>
                    </p>
                </div>

                <label className="mt-3 flex items-end gap-2">
                    <Label>À l’ordre de</Label>
                    <input
                        type="text"
                        value={holder}
                        onChange={(e) => onHolderChange(e.target.value)}
                        maxLength={60}
                        placeholder="Écris ton nom ici"
                        autoComplete="name"
                        className="flex-1 min-w-0 h-9 pt-2 bg-transparent border-0 border-b border-slate-500 px-1 text-lg sm:text-xl placeholder:text-slate-500 placeholder:text-base rounded-none focus:outline-none focus:border-violet-700 focus:bg-white/70"
                        style={INK}
                    />
                </label>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
                    <div className="text-xs text-slate-600 space-y-1 self-end">
                        <p>Payable <span className="font-semibold text-slate-800">partout, sans limite</span></p>
                        <p>Titulaire du compte : <span className="font-semibold text-slate-800">L’Univers</span></p>
                    </div>
                    <div>
                        <p className="flex items-end gap-2">
                            <Label>Le</Label>
                            <span className="flex-1 border-b border-slate-500 px-1 text-lg leading-8" style={INK}>{format(parseISO(date), 'd MMMM yyyy', { locale: fr })}</span>
                        </p>
                        <div className="mt-2 flex items-end gap-3 h-14">
                            <Label>Signature</Label>
                            <span className="text-4xl leading-none -rotate-6 origin-left pb-2" style={SIGNATURE}>L’Univers</span>
                        </div>
                    </div>
                </div>

                {received && (
                    <p className="sm:absolute sm:left-[40%] sm:bottom-6 mt-3 sm:mt-0 w-fit mx-auto -rotate-6 rounded border-[3px] border-rose-700 px-3 py-1 text-center font-bold leading-tight text-rose-700 sm:-translate-x-1/2">
                        REÇU AVEC<br />GRATITUDE
                    </p>
                )}
            </div>
            <p className="relative bg-white border-t border-violet-300 px-4 sm:px-6 py-2.5 text-xs sm:text-sm font-mono text-slate-700">
                VISUALISATION VIBES ARC, JOUR {day}. SANS VALEUR BANCAIRE.
            </p>
        </article>
    );
};

export default AbundanceCheque;
