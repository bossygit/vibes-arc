-- Famille d'une habitude : par quoi elle construit l'identité.
ALTER TABLE habits ADD COLUMN IF NOT EXISTS pillar TEXT
    CHECK (pillar IN ('action', 'organisation', 'pensee'));
