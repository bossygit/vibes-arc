# GPT personnalisé « Vibes Arc » (lecture seule)

La fonction `supabase/functions/gpt-api` donne à un GPT les signaux du jour, les habitudes et les identités.

## Mise en ligne

1. Noter les identifiants des habitudes à masquer (`none` s'il n'y en a pas).
2. Créer les secrets. La clé (`openssl rand -hex 32`) se garde hors du dépôt.

       supabase secrets set --project-ref knpvbwlfdriavrebvzdy GPT_API_KEY=... GPT_USER_ID=... GPT_HIDDEN_HABIT_IDS=...

3. Déployer :

       supabase functions deploy gpt-api --no-verify-jwt --project-ref knpvbwlfdriavrebvzdy

4. Vérifier : sans clé → 401 ; avec clé → 200 ; aucun texte masqué dans la réponse
   (identités comprises) ; listes non vides ; séries égales à celles de `coach-api/habits` ; réponse de moins de 100 000 caractères.

## Dans ChatGPT

Créer un GPT, ajouter une Action, coller `openapi.yaml`, authentification « API Key » → « Custom »,
en-tête `x-api-key`, visibilité « moi seulement ».

## Masquer une habitude, révoquer

- Si un identifiant masqué ne correspond à aucune habitude (faute de frappe, habitude supprimée
  ou recréée), la fonction répond 500 jusqu'à la mise à jour de `GPT_HIDDEN_HABIT_IDS`.
- Une identité liée seulement à des habitudes masquées est retirée. Une identité partagée ou sans
  lien reste visible : relire la réponse avant de connecter le GPT.
- Révoquer : `supabase secrets set --project-ref knpvbwlfdriavrebvzdy GPT_API_KEY=<nouvelle clé>`.
