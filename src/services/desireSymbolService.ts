/**
 * Symbole & émotion — sauvegarde locale + Supabase.
 *
 * Même logique que la cohérence cardiaque : le navigateur garde une copie qui
 * fonctionne hors-ligne ; à chaque synchro on fusionne avec Supabase et on envoie
 * ce qui n'existait qu'ici. Sans la migration 20261222_desire_symbols, tout reste
 * local (cloud = 'local-only').
 */
import SupabaseDatabaseClient from '@/database/supabase-client';
import { isMissingTable } from '@/services/innerWorldService';
import type { DesireSymbol, SymbolSession } from '@/types/desireSymbol';
import {
    mergeSymbols,
    mergeSymbolSessions,
    rowToSession,
    rowToSymbol,
    sessionToRow,
    symbolToRow,
} from '@/utils/symbols/symbolModel';

const CACHE_KEY = 'vibes-arc-desire-symbols';

export type SymbolCloudState = 'synced' | 'local-only' | 'error';

export interface SymbolData {
    symbols: DesireSymbol[];
    sessions: SymbolSession[];
}

const present = <T,>(value: T | null): value is T => value !== null;

export function readLocalSymbols(): SymbolData {
    try {
        const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as
            { symbols?: Record<string, unknown>[]; sessions?: Record<string, unknown>[] } | null;
        return {
            symbols: (parsed?.symbols ?? []).map(rowToSymbol).filter(present),
            sessions: (parsed?.sessions ?? []).map(rowToSession).filter(present),
        };
    } catch {
        return { symbols: [], sessions: [] };
    }
}

/** Renvoie false si le navigateur refuse d'écrire (quota, navigation privée). */
export function writeLocalSymbols(data: SymbolData): boolean {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({
            symbols: data.symbols.map(symbolToRow),
            sessions: data.sessions.map(sessionToRow),
        }));
        return true;
    } catch {
        return false;
    }
}

/**
 * Fusionne avec Supabase et envoie ce qui manque là-bas.
 * `current` est relu APRÈS la réponse du réseau : une séance terminée entre-temps n'est pas perdue.
 */
export async function syncSymbols(current: () => SymbolData): Promise<{ data: SymbolData; cloud: SymbolCloudState }> {
    try {
        const db = SupabaseDatabaseClient.getInstance();
        const [symbolRows, sessionRows] = await Promise.all([db.getDesireSymbolRows(), db.getSymbolSessionRows()]);
        const remoteSymbols = symbolRows.map(rowToSymbol).filter(present);
        const remoteSessions = sessionRows.map(rowToSession).filter(present);

        const local = current();
        const data: SymbolData = {
            symbols: mergeSymbols(remoteSymbols, local.symbols),
            sessions: mergeSymbolSessions(local.sessions, remoteSessions),
        };

        const remoteVersion = new Map(remoteSymbols.map((s) => [s.id, Date.parse(s.updatedAt)]));
        const remoteSessionIds = new Set(remoteSessions.map((s) => s.id));
        await db.upsertDesireSymbolRows(
            data.symbols.filter((s) => (remoteVersion.get(s.id) ?? 0) < Date.parse(s.updatedAt)).map(symbolToRow),
        );
        await db.upsertSymbolSessionRows(data.sessions.filter((s) => !remoteSessionIds.has(s.id)).map(sessionToRow));
        return { data, cloud: 'synced' };
    } catch (error) {
        if (isMissingTable(error)) return { data: current(), cloud: 'local-only' };
        console.warn('Symboles : synchronisation impossible', error);
        return { data: current(), cloud: 'error' };
    }
}
