/**
 * Séances Focus 17/68 : le navigateur garde une copie qui marche hors-ligne, fusionnée avec
 * Supabase à chaque synchro. Sans la migration 20261227_focus_feelings, le texte et les
 * émotions restent dans ce navigateur (cloud = 'partial').
 */
import { create } from 'zustand';
import SupabaseDatabaseClient from '@/database/supabase-client';
import { mergeSessions, rowToSession, sessionToBaseRow, sessionToRow, sessionsToPush, type FocusSession } from '@/utils/focus/focusSession';

const CACHE_KEY = 'vibes-arc-focus-holds';

type CloudState = 'idle' | 'syncing' | 'synced' | 'partial' | 'error';

interface FocusStore {
    sessions: FocusSession[];
    cloud: CloudState;
    /** Le navigateur a refusé la dernière écriture locale */
    localWriteFailed: boolean;
    sync: () => Promise<void>;
    add: (session: Omit<FocusSession, 'id'>) => FocusSession;
    setAfter: (id: string, after: number) => void;
}

function readLocal(): FocusSession[] {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]');
        return Array.isArray(parsed) ? (parsed as FocusSession[]).filter((s) => s && typeof s.id === 'string' && typeof s.startedAt === 'string') : [];
    } catch {
        return [];
    }
}

function writeLocal(sessions: FocusSession[]): boolean {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(sessions));
        return true;
    } catch {
        return false;
    }
}

function newId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
    // La colonne id est un uuid : on en fabrique un même hors contexte sécurisé.
    return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

export const useFocusStore = create<FocusStore>((set, get) => {
    let again = false;

    const commit = (sessions: FocusSession[]) => {
        set({ sessions, localWriteFailed: !writeLocal(sessions) });
        void get().sync();
    };

    return {
        sessions: readLocal(),
        cloud: 'idle',
        localWriteFailed: false,

        sync: async () => {
            if (get().cloud === 'syncing') {
                again = true;
                return;
            }
            set({ cloud: 'syncing' });
            let cloud: CloudState = 'synced';
            try {
                const db = SupabaseDatabaseClient.getInstance();
                const { rows, hasDetails } = await db.getFocusHoldRows();
                const remote = rows.map(rowToSession).filter((s): s is FocusSession => s !== null);
                const missing = sessionsToPush(get().sessions, remote, hasDetails);
                await db.upsertFocusHoldRows(missing.map(hasDetails ? sessionToRow : sessionToBaseRow));
                if (!hasDetails) cloud = 'partial';
                const merged = mergeSessions(get().sessions, remote);
                set({ sessions: merged, localWriteFailed: !writeLocal(merged) });
            } catch {
                cloud = 'error';
            }
            set({ cloud });
            if (again) {
                again = false;
                await get().sync();
            }
        },

        add: (session) => {
            const record: FocusSession = { ...session, id: newId() };
            commit(mergeSessions([record], get().sessions));
            return record;
        },

        setAfter: (id, after) => commit(get().sessions.map((s) => (s.id === id ? { ...s, after } : s))),
    };
});
