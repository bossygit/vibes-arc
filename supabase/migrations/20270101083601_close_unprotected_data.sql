-- Ferme les données lisibles avec la seule clé publique de l'application.
-- Migration: 20270101083601_close_unprotected_data
-- Le serveur (API Vercel, fonctions Supabase) utilise la clé de service, qui n'est pas concernée.

-- La vue s'exécutait avec les droits de son propriétaire et ignorait la protection
-- de user_knowledge_base : elle applique désormais celle de la personne qui lit.
ALTER VIEW coach_full_context SET (security_invoker = true);
REVOKE ALL ON coach_full_context FROM anon;

ALTER TABLE habit_skips           ENABLE ROW LEVEL SECURITY;
ALTER TABLE gamification_state    ENABLE ROW LEVEL SECURITY;
ALTER TABLE rewards               ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenges            ENABLE ROW LEVEL SECURITY;
ALTER TABLE momentum_break_skips  ENABLE ROW LEVEL SECURITY;
-- Aucune règle : la liaison des appareils ne passe que par le serveur.
ALTER TABLE device_widgets        ENABLE ROW LEVEL SECURITY;

CREATE POLICY "habit_skips_own" ON habit_skips FOR ALL TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id
        AND EXISTS (SELECT 1 FROM habits h WHERE h.id = habit_id AND h.user_id = auth.uid()));
CREATE POLICY "gamification_state_own" ON gamification_state FOR ALL TO authenticated
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "rewards_own" ON rewards FOR ALL TO authenticated
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "challenges_own" ON challenges FOR ALL TO authenticated
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
-- Écrite par le serveur seulement.
CREATE POLICY "momentum_break_skips_read_own" ON momentum_break_skips FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

REVOKE ALL ON habit_skips, gamification_state, rewards, challenges, momentum_break_skips, device_widgets FROM anon;
REVOKE ALL ON device_widgets FROM authenticated;
