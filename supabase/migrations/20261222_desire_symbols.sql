-- Symbole & émotion (étape Vision) — un symbole simple par désir, associé à un état émotionnel.
-- Migration: 20261222_desire_symbols
--
-- 1. desire_symbols  : le symbole d'un désir, l'intention précise et les émotions associées.
--                      Changer la forme crée une nouvelle ligne (l'association repart de zéro).
--                      deleted_at : suppression douce, pour que la synchro entre appareils la propage.
-- 2. symbol_sessions : séances d'association et rappels ; alone_score = émotion venue
--                      à la vue du symbole seul (0–10, auto-évaluée).
--
-- Écrites par l'app (identifiants créés côté client). RLS propriétaire uniquement.
-- Sans cette migration, le module reste fonctionnel (données dans ce navigateur seulement).

CREATE TABLE IF NOT EXISTS desire_symbols (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    id TEXT NOT NULL CHECK (char_length(id) BETWEEN 1 AND 64),
    desire_id INTEGER NOT NULL,
    glyph JSONB NOT NULL CHECK (glyph->>'kind' IN ('letter', 'shape', 'drawing')),
    color TEXT NOT NULL,
    intentions TEXT[] NOT NULL DEFAULT '{}',
    emotions TEXT[] NOT NULL DEFAULT '{}',
    memory TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS symbol_sessions (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    id TEXT NOT NULL CHECK (char_length(id) BETWEEN 1 AND 64),
    symbol_id TEXT NOT NULL,
    desire_id INTEGER NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('association', 'recall')),
    cycles SMALLINT NOT NULL DEFAULT 0 CHECK (cycles BETWEEN 0 AND 20),
    before_score SMALLINT CHECK (before_score BETWEEN 0 AND 10),
    alone_score SMALLINT NOT NULL CHECK (alone_score BETWEEN 0 AND 10),
    note TEXT NOT NULL DEFAULT '',
    ended_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS symbol_sessions_user_ended_idx ON symbol_sessions (user_id, ended_at DESC);

ALTER TABLE desire_symbols ENABLE ROW LEVEL SECURITY;
ALTER TABLE symbol_sessions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'desire_symbols' AND policyname = 'Users manage own desire symbols') THEN
        CREATE POLICY "Users manage own desire symbols"
            ON desire_symbols FOR ALL
            USING (auth.uid() = user_id)
            WITH CHECK (auth.uid() = user_id);
    END IF;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'symbol_sessions' AND policyname = 'Users manage own symbol sessions') THEN
        CREATE POLICY "Users manage own symbol sessions"
            ON symbol_sessions FOR ALL
            USING (auth.uid() = user_id)
            WITH CHECK (auth.uid() = user_id);
    END IF;
END $$;

COMMENT ON TABLE desire_symbols IS 'Symbole & émotion (étape Vision) : le symbole de chaque désir, son intention et ses émotions';
COMMENT ON TABLE symbol_sessions IS 'Séances d''association symbole ↔ émotion ; alone_score = émotion venue à la vue du symbole seul (0–10)';
