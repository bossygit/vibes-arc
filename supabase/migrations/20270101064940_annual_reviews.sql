-- Rapport annuel : l'avis écrit qui accompagne les graphiques d'une année.
-- Migration: 20270101064940_annual_reviews
-- Les chiffres ne sont pas stockés ici : la page les recalcule depuis les signaux.

CREATE TABLE IF NOT EXISTS annual_reviews (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    year SMALLINT NOT NULL,
    content JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, year)
);

ALTER TABLE annual_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "annual_reviews_own" ON annual_reviews
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
