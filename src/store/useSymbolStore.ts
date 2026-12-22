/** Symboles des désirs et séances d'association — partagés entre le module et la page Vision. */
import { create } from 'zustand';
import {
    readLocalSymbols,
    syncSymbols,
    writeLocalSymbols,
    type SymbolCloudState,
    type SymbolData,
} from '@/services/desireSymbolService';
import { mergeSymbols, mergeSymbolSessions, sameGlyph, symbolForDesire } from '@/utils/symbols/symbolModel';
import type { DesireSymbol, SymbolSession } from '@/types/desireSymbol';

export type SymbolDraft = Pick<DesireSymbol, 'glyph' | 'color' | 'intentions' | 'emotions' | 'memory'>;

interface SymbolStore extends SymbolData {
    cloud: SymbolCloudState | 'idle' | 'syncing';
    /** Le navigateur a refusé la dernière écriture locale */
    localWriteFailed: boolean;
    /** Désir à ouvrir en arrivant dans le module (depuis la page Vision) */
    focusDesireId: number | null;
    setFocusDesire: (id: number | null) => void;
    sync: () => Promise<void>;
    /** Changer la forme crée un nouveau symbole : l'association repart de zéro. */
    saveSymbol: (desireId: number, draft: SymbolDraft) => void;
    removeSymbol: (id: string) => void;
    addSession: (session: Omit<SymbolSession, 'id' | 'endedAt'>) => SymbolSession;
}

function newId(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const useSymbolStore = create<SymbolStore>((set, get) => {
    let again = false;

    const commit = (data: Partial<SymbolData>) => {
        const next = { symbols: data.symbols ?? get().symbols, sessions: data.sessions ?? get().sessions };
        set({ ...next, localWriteFailed: !writeLocalSymbols(next) });
        void get().sync();
    };

    return {
        ...readLocalSymbols(),
        cloud: 'idle',
        localWriteFailed: false,
        focusDesireId: null,
        setFocusDesire: (id) => set({ focusDesireId: id }),

        sync: async () => {
            if (get().cloud === 'syncing') {
                again = true;
                return;
            }
            set({ cloud: 'syncing' });
            const { data, cloud } = await syncSymbols(() => ({ symbols: get().symbols, sessions: get().sessions }));
            // Ce qui a changé pendant l'envoi reste prioritaire sur le résultat de la synchro.
            const merged = {
                symbols: mergeSymbols(get().symbols, data.symbols),
                sessions: mergeSymbolSessions(get().sessions, data.sessions),
            };
            set({ ...merged, cloud, localWriteFailed: !writeLocalSymbols(merged) });
            if (again) {
                again = false;
                await get().sync();
            }
        },

        saveSymbol: (desireId, draft) => {
            const now = new Date().toISOString();
            const { symbols } = get();
            const current = symbolForDesire(desireId, symbols);
            if (current && sameGlyph(current.glyph, draft.glyph)) {
                commit({ symbols: symbols.map((s) => (s.id === current.id ? { ...s, ...draft, updatedAt: now } : s)) });
                return;
            }
            const retired = symbols.map((s) => (s.id === current?.id ? { ...s, updatedAt: now, deletedAt: now } : s));
            commit({
                symbols: [...retired, { id: newId(), desireId, ...draft, createdAt: now, updatedAt: now, deletedAt: null }],
            });
        },

        removeSymbol: (id) => {
            const now = new Date().toISOString();
            commit({ symbols: get().symbols.map((s) => (s.id === id ? { ...s, updatedAt: now, deletedAt: now } : s)) });
        },

        addSession: (session) => {
            const record: SymbolSession = { ...session, id: newId(), endedAt: new Date().toISOString() };
            commit({ sessions: [...get().sessions, record] });
            return record;
        },
    };
});
