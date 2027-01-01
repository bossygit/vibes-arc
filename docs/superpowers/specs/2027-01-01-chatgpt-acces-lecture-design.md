# Accès en lecture pour un GPT personnalisé — design

Statut : à valider

## But
Permettre à un GPT personnalisé « Vibes Arc » de lire les signaux du jour, les habitudes et les identités, pour en parler avec des données à jour.

## Objectifs
- Lecture seule, un seul compte, une clé propre à ChatGPT, révocable sans toucher au coach.
- Rien d'autre que les données listées ci-dessous.

## Hors périmètre
Journal, profil, psychologie, anxiété, graphe de connaissances, cohérence cardiaque, rêves. Aucune écriture. Pas de serveur MCP.

## Approches
- **A. GPT personnalisé avec Action (choisie)** : peu de code, données à jour, limité à ce GPT.
- B. Serveur MCP : réutilisable ailleurs, mais nouveau serveur et authentification à construire.
- C. Export à coller : rien d'exposé, mais manuel.

## Design
Nouvelle fonction Supabase `gpt-api`, séparée de `coach-api` (qui n'est ni modifiée ni redéployée).

- `GET /summary?period=daily|weekly|monthly|quarterly` (défaut : `weekly`).
- Clé dans l'en-tête `x-api-key`, comparée au secret `GPT_API_KEY`. Pas de clé dans l'URL.
- Compte fixé par le secret `GPT_USER_ID` : aucun paramètre `user_id`.
- Déployée sans vérification JWT (la clé fait l'authentification).
- Toute autre méthode que GET est refusée.

Réponse :
- `period` : début et fin ;
- `today` : signaux actifs du jour, faits ou non ;
- `habits` : nom, type, active ou terminée, série en cours, taux sur la période, écart avec la période précédente, identités liées ;
- `identities` : nom et description.

Les taux, séries et fenêtres d'habitudes suivent les mêmes règles que `coach-api`.

### Habitudes masquées
Le secret `GPT_HIDDEN_HABIT_IDS` (liste d'identifiants) retire des habitudes intimes de la réponse, y compris des totaux.

## Livrables
1. La fonction `gpt-api` et ses tests (refus sans clé, aucune écriture, habitude masquée absente, aucun champ hors liste).
2. Le fichier OpenAPI à coller dans le GPT.
3. Les étapes : créer les secrets, déployer, configurer le GPT (visibilité « moi seulement »).

## Contraintes
- Dépôt public : ni clé, ni identifiant de compte, ni nom d'habitude dans les fichiers.
- Les données lues sont envoyées à OpenAI.

## Laissé à la réalisation
Organisation du code et messages d'erreur.
