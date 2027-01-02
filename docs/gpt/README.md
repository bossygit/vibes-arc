# Vibes Arc dans ChatGPT (lecture seule)

La fonction `supabase/functions/gpt-api` donne à ChatGPT les signaux du jour, les habitudes et les identités.

## Mise en ligne

1. Noter les identifiants des habitudes à masquer (`none` s'il n'y en a pas).
2. Créer les secrets. La clé (`openssl rand -hex 32`) se garde hors du dépôt.

       supabase secrets set --project-ref knpvbwlfdriavrebvzdy GPT_API_KEY=... GPT_USER_ID=... GPT_HIDDEN_HABIT_IDS=...

3. Déployer :

       supabase functions deploy gpt-api --no-verify-jwt --project-ref knpvbwlfdriavrebvzdy

4. Vérifier : sans clé → 401 ; avec clé → 200 ; aucun texte masqué dans la réponse
   (identités comprises) ; listes non vides ; séries égales à celles de `coach-api/habits` ; réponse de moins de 100 000 caractères.

## Dans ChatGPT : plugin privé hébergé par un Site

Les GPT personnalisés ont été retirés le 11 décembre 2026, et leurs actions ne passent pas dans les
plugins. Le chemin est désormais :

    ChatGPT → plugin privé → Site ChatGPT (garde la clé) → gpt-api → Supabase

1. En mode Work, demander un Site privé (« Just me ») avec un serveur MCP et un seul outil en lecture,
   `get_summary(period)`, qui appelle `GET /summary` avec l'en-tête `x-api-key` lu dans le secret
   `GPT_API_KEY`, sans stocker ni journaliser la réponse. `openapi.yaml` décrit la route et les champs.
2. Demander une vérification de l'identité de l'appelant dans l'outil, en plus du partage du Site.
3. Tester avec des données fictives, publier en privé.
4. **Avant d'ajouter la clé :** vérifier qu'un appel anonyme au serveur MCP est refusé.
5. Ajouter `GPT_API_KEY` dans les réglages du Site (secrets), jamais dans une conversation.
   Republier si le Site le demande.
6. Installer le plugin, terminer la connexion, demander « Où j'en suis aujourd'hui ? » et comparer
   avec l'application.

Référence : <https://help.openai.com/en/articles/20001547>. L'hébergement des Sites est annoncé gratuit
jusqu'au 31 janvier 2027.

## Masquer une habitude, révoquer

- Si un identifiant masqué ne correspond à aucune habitude (faute de frappe, habitude supprimée
  ou recréée), la fonction répond 500 jusqu'à la mise à jour de `GPT_HIDDEN_HABIT_IDS`.
- Une identité liée seulement à des habitudes masquées est retirée. Une identité partagée ou sans
  lien reste visible : relire la réponse avant de connecter ChatGPT.
- Révoquer : `supabase secrets set --project-ref knpvbwlfdriavrebvzdy GPT_API_KEY=<nouvelle clé>`.
