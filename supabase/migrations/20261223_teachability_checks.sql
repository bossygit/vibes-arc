-- Teachability Index (widget iOS) — volonté d'apprendre × volonté d'accepter le changement.
-- Migration: 20261223_teachability_checks
--
-- Une ligne par jour et par désir ; desire_id = 0 : l'indice « en général ».
-- learn / change : 0–10, NULL tant que la note n'est pas donnée. Score = learn × change (0–100),
-- calculé à la lecture. date : jour local du téléphone.
-- Écrite par /api/widgets/check (op = teachability). RLS propriétaire uniquement.

CREATE TABLE IF NOT EXISTS teachability_checks (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    desire_id INTEGER NOT NULL DEFAULT 0 CHECK (desire_id >= 0),
    date DATE NOT NULL,
    learn SMALLINT CHECK (learn BETWEEN 0 AND 10),
    change SMALLINT CHECK (change BETWEEN 0 AND 10),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, desire_id, date)
);

ALTER TABLE teachability_checks ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'teachability_checks' AND policyname = 'Users manage own teachability checks') THEN
        CREATE POLICY "Users manage own teachability checks"
            ON teachability_checks FOR ALL
            USING (auth.uid() = user_id)
            WITH CHECK (auth.uid() = user_id);
    END IF;
END $$;

COMMENT ON TABLE teachability_checks IS 'Teachability Index : volonté d''apprendre × volonté de changer, par jour et par désir (0 = en général)';
