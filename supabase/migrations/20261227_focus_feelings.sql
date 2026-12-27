-- Focus 17/68 : garder ce qui a été écrit et l'émotion avant / après chaque séance.
-- Migration: 20261227_focus_feelings
-- Ajoute des colonnes facultatives : les séances existantes ne changent pas.

ALTER TABLE focus_holds
    ADD COLUMN IF NOT EXISTS written_text TEXT,
    ADD COLUMN IF NOT EXISTS before_level SMALLINT CHECK (before_level BETWEEN 1 AND 22),
    ADD COLUMN IF NOT EXISTS after_level SMALLINT CHECK (after_level BETWEEN 1 AND 22);

COMMENT ON COLUMN focus_holds.before_level IS 'Échelle émotionnelle 1 (joie) à 22 (peur), avant la séance';
COMMENT ON COLUMN focus_holds.after_level IS 'Échelle émotionnelle 1 (joie) à 22 (peur), après la séance';
