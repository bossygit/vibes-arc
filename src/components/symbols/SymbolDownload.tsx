/** Télécharger le symbole, fond transparent. L'aperçu montre le fichier lui-même, déjà prêt quand on appuie. */
import React, { useEffect, useMemo, useState } from 'react';
import { Download, Share } from 'lucide-react';
import type { DesireSymbol } from '@/types/desireSymbol';
import { GIF_SIZE, PNG_SIZE, exportFileName, exportSymbol, type ExportFormat, type ExportOptions, type ExportTone } from '@/utils/symbols/symbolExport';

const FORMATS: { value: ExportFormat; label: string }[] = [{ value: 'png', label: 'PNG, image fixe' }, { value: 'gif', label: 'GIF, animé' }];
const TONES: { value: ExportTone; label: string }[] = [{ value: 'blanc', label: 'Blanc' }, { value: 'clair', label: 'Couleur claire' }, { value: 'fonce', label: 'Couleur foncée' }];
const OPACITIES = [{ value: 1, label: 'Plein' }, { value: 0.6, label: 'Léger' }, { value: 0.3, label: 'Très léger' }];
const FIELDS = [{ value: true, label: 'Avec les cercles' }, { value: false, label: 'Symbole seul' }];

function Choice<T extends string | number | boolean>({ legend, options, value, onChange }: { legend: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
    return (
        <fieldset>
            <legend className="text-sm font-medium text-slate-700">{legend}</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
                {options.map((o) => (
                    <button key={o.label} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={`min-h-[2.75rem] rounded-lg px-3.5 text-sm font-medium transition-colors ${value === o.value ? 'bg-violet-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                        {o.label}
                    </button>
                ))}
            </div>
        </fieldset>
    );
}

const sizeLabel = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} Ko` : `${(bytes / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);

const SymbolDownload: React.FC<{ symbol: DesireSymbol; title: string }> = ({ symbol, title }) => {
    const [options, setOptions] = useState<ExportOptions>({ format: 'png', tone: 'blanc', field: true, opacity: 1 });
    const [file, setFile] = useState<File | null>(null);
    const [failed, setFailed] = useState(false);
    const { glyph, color } = symbol;
    const set = <K extends keyof ExportOptions>(key: K) => (value: ExportOptions[K]) => setOptions((o) => ({ ...o, [key]: value, ...(key === 'format' && value === 'gif' ? { field: true } : {}) }));

    useEffect(() => {
        let cancelled = false;
        setFile(null);
        setFailed(false);
        exportSymbol(glyph, color, options, () => cancelled)
            .then((blob) => { if (blob && !cancelled) setFile(new File([blob], exportFileName(title, options.format), { type: blob.type })); })
            .catch(() => { if (!cancelled) setFailed(true); });
        return () => { cancelled = true; };
    }, [glyph, color, options, title]);

    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!file) { setUrl(null); return; }
        const next = URL.createObjectURL(file);
        setUrl(next);
        return () => URL.revokeObjectURL(next);
    }, [file]);

    // Sur téléphone, seul le menu de partage permet de ranger l'image dans Photos.
    const shareable = useMemo(() => !!file && window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] }), [file]);
    const gif = options.format === 'gif';
    const size = gif ? GIF_SIZE : PNG_SIZE;

    return (
        <div id="telecharger-symbole" className="mt-5 grid gap-6 border-t border-slate-100 pt-5 md:grid-cols-[16rem_minmax(0,1fr)]">
            <div>
                <div className={`flex aspect-square w-full max-w-[16rem] mx-auto items-center justify-center rounded-lg ${options.tone === 'fonce' ? 'bg-slate-100' : 'bg-slate-800'}`}>
                    {url
                        ? <img src={url} alt="Aperçu du fichier" className="h-[85%] w-[85%]" />
                        : <p role="status" className={`px-4 text-center text-sm ${options.tone === 'fonce' ? 'text-slate-700' : 'text-white'}`}>{failed ? 'Ce navigateur n’a pas pu préparer l’image. Essaie l’autre format.' : gif ? 'Préparation du GIF…' : 'Préparation…'}</p>}
                </div>
                <p className="mt-2 text-center text-sm text-slate-600">
                    {file ? `${size} × ${size} pixels, ${sizeLabel(file.size)}. ` : ''}Le fond du fichier est transparent.
                </p>
            </div>
            <div className="space-y-5">
                <Choice legend="Format" options={FORMATS} value={options.format} onChange={set('format')} />
                <Choice legend="Couleur" options={TONES} value={options.tone} onChange={set('tone')} />
                {gif
                    ? <p className="text-sm text-slate-600">Les cercles respirent, en boucle de 10 secondes. Un GIF est toujours plein : pour un filigrane léger, baisse son opacité dans ton logiciel de montage, ou choisis le PNG.</p>
                    : (
                        <>
                            <Choice legend="Autour" options={FIELDS} value={options.field} onChange={set('field')} />
                            <Choice legend="Transparence du symbole" options={OPACITIES} value={options.opacity} onChange={set('opacity')} />
                        </>
                    )}
                <div className="flex flex-col gap-3 sm:flex-row">
                    {shareable && file && (
                        <button type="button" onClick={() => { void navigator.share({ files: [file] }).catch(() => undefined); }} className="btn-primary flex items-center justify-center gap-2">
                            <Share className="h-4 w-4" aria-hidden /> Enregistrer ou partager
                        </button>
                    )}
                    {url && file
                        ? <a href={url} download={file.name} className={`${shareable ? 'btn-secondary' : 'btn-primary'} flex items-center justify-center gap-2`}><Download className="h-4 w-4" aria-hidden /> Télécharger le {gif ? 'GIF' : 'PNG'}</a>
                        : <button type="button" disabled className="btn-primary">Télécharger le {gif ? 'GIF' : 'PNG'}</button>}
                </div>
            </div>
        </div>
    );
};

export default SymbolDownload;
