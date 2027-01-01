# Accès en lecture pour un GPT personnalisé — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un GPT personnalisé lit les signaux du jour, les habitudes et les identités, sans pouvoir écrire ni voir le reste.

**Architecture:** Nouvelle fonction Supabase `gpt-api`, indépendante de `coach-api`. Calcul pur (`summary.ts`), HTTP et authentification (`handler.ts`), accès à la base (`index.ts`). Le GPT l'appelle via une Action décrite en OpenAPI.

**Tech Stack:** Deno (Supabase Edge Functions), `@supabase/supabase-js@2.49.1`, `deno test`, OpenAPI 3.1.

**Spec:** `docs/superpowers/specs/2027-01-01-chatgpt-acces-lecture-design.md`

## Global Constraints

- Lecture seule : aucun `insert`, `update`, `upsert`, `delete` ni `rpc`.
- Seule route : `GET /summary?period=daily|weekly|monthly|quarterly`, défaut `weekly`.
- Clé dans l'en-tête `x-api-key` uniquement, comparée à `GPT_API_KEY`.
- Compte fixé par `GPT_USER_ID`. Aucun paramètre `user_id`.
- Tables lues : `habits`, `habit_progress`, `identities`, `habit_identities`. Aucune autre.
- Dépôt public : ni clé, ni identifiant de compte, ni nom d'habitude réel dans un fichier.
- Ne pas modifier ni redéployer `coach-api`.
- Travailler sur la branche `feat/gpt-api`. Ajouter les fichiers par chemin (le dépôt a des fichiers non suivis).

## Review Focus

- Liste de masquage absente ou mal saisie : la requête échoue, elle ne montre pas tout.
- Plus de 1000 lignes de progression : séries et taux restent justes (limite par défaut de Supabase).
- Erreur de base : réponse 500, jamais une liste vide présentée comme vraie.
- Aujourd'hui pas encore coché : la série d'hier est conservée.
- Habitude terminée ou pas encore commencée : absente de `today`, `active: false`.

---

### Task 1: Calcul du résumé

**Files:**
- Create: `supabase/functions/gpt-api/summary.ts`
- Test: `supabase/functions/gpt-api/summary_test.ts`

**Interfaces:**
- Consumes: `windowLength(totalDays, todayIdx)` de `../_shared/habitWindow.ts`.
- Produces:

```ts
export type Period = "daily" | "weekly" | "monthly" | "quarterly";
export interface HabitRow { id: number; name: string; type: "start" | "stop"; total_days: number; created_at: string }
export interface ProgressRow { habit_id: number; day_index: number } // lignes complétées seulement
export interface IdentityRow { id: number; name: string; description: string | null }
export interface LinkRow { habit_id: number; identity_id: number }
export interface Rows { habits: HabitRow[]; progress: ProgressRow[]; identities: IdentityRow[]; links: LinkRow[] }
export interface Summary {
  period: { type: Period; start: string; end: string };
  today: { date: string; total: number; completed: number; habits: Array<{ name: string; type: "start" | "stop"; completed: boolean }> };
  habits: Array<{ name: string; type: "start" | "stop"; active: boolean; currentStreak: number; periodCompletionRate: number; trend: number | null; identities: string[] }>;
  identities: Array<{ name: string; description: string | null }>;
}
export function parseHiddenIds(raw: string | undefined): Set<number>;
export function buildSummary(rows: Rows, opts: { period: Period; now: Date; hidden: Set<number> }): Summary;
```

Règles (identiques à `coach-api`) :
- Jour 0 = 1er octobre 2025, calculé en UTC.
- Périodes de 1, 7, 30 et 90 jours finissant aujourd'hui. La précédente a la même longueur, juste avant.
- `periodCompletionRate` = jours complétés / jours de la période × 100, arrondi à une décimale. `trend` = taux − taux précédent, arrondi à une décimale, `null` si la période précédente commence avant le jour 0.
- Série : compte à rebours depuis aujourd'hui, ou depuis hier si aujourd'hui n'est pas coché.
- `active` : jour de création ≤ aujourd'hui < `windowLength(total_days, aujourd'hui)`.

- [ ] **Step 1: Créer la branche** : `git switch -c feat/gpt-api`

- [ ] **Step 2: Écrire les tests qui échouent** (données fictives, `now = 2027-01-01T12:00:00Z`, jour 457)

```ts
import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildSummary, parseHiddenIds, type Rows } from "./summary.ts";

const now = new Date("2027-01-01T12:00:00Z");
const habit = (id: number, name: string, total_days = 500, created_at = "2026-01-01") =>
  ({ id, name, type: "start" as const, total_days, created_at });
const days = (habit_id: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ habit_id, day_index: from + i }));
const rows: Rows = {
  habits: [habit(1, "Lecture"), habit(2, "Secret"), habit(3, "Fini", 21)],
  progress: [...days(1, 450, 456), ...days(2, 450, 457)],
  identities: [{ id: 9, name: "Lecteur", description: null }],
  links: [{ habit_id: 1, identity_id: 9 }],
};
const run = (hidden = new Set([2])) => buildSummary(rows, { period: "weekly", now, hidden });

Deno.test("habitude masquée absente, y compris des totaux", () => {
  const s = run();
  assertEquals(JSON.stringify(s).includes("Secret"), false);
  assertEquals(s.today.total, 1);
  assertEquals(s.today.completed, 0);
});

Deno.test("la série d'hier survit tant qu'aujourd'hui n'est pas coché", () => {
  const h = run().habits.find((x) => x.name === "Lecture")!;
  assertEquals(h.currentStreak, 7);
  assertEquals(h.periodCompletionRate, 85.7);
  assertEquals(h.trend, 71.4); // précédente : 1 jour sur 7
  assertEquals(h.identities, ["Lecteur"]);
});

Deno.test("habitude terminée : inactive et hors du jour", () => {
  const s = run();
  assertEquals(s.habits.find((x) => x.name === "Fini")!.active, false);
  assertEquals(s.today.habits.map((x) => x.name), ["Lecture"]);
});

Deno.test("aucun champ hors liste", () => {
  const s = run();
  assertEquals(Object.keys(s), ["period", "today", "habits", "identities"]);
  assertEquals(Object.keys(s.habits[0]), ["name", "type", "active", "currentStreak", "periodCompletionRate", "trend", "identities"]);
  assertEquals(Object.keys(s.identities[0]), ["name", "description"]);
});

Deno.test("liste de masquage : échoue si absente ou mal saisie", () => {
  assertEquals(parseHiddenIds("12, 34"), new Set([12, 34]));
  assertEquals(parseHiddenIds("none"), new Set());
  for (const bad of [undefined, "", "12,abc", "abc"]) assertThrows(() => parseHiddenIds(bad));
});
```

- [ ] **Step 3: Vérifier l'échec** : `deno test supabase/functions/gpt-api/` → FAIL, `summary.ts` introuvable.
- [ ] **Step 4: Implémenter** `parseHiddenIds` et `buildSummary` selon les signatures et règles ci-dessus. Filtrer les habitudes masquées avant tout calcul.
- [ ] **Step 5: Vérifier** : `deno test supabase/functions/gpt-api/` → 5 tests passent.
- [ ] **Step 6: Commit**

```bash
git add supabase/functions/gpt-api/summary.ts supabase/functions/gpt-api/summary_test.ts
git commit -m "feat(gpt-api): résumé en lecture avec habitudes masquées"
```

### Task 2: Fonction HTTP et lecture de la base

**Files:**
- Create: `supabase/functions/gpt-api/handler.ts`, `supabase/functions/gpt-api/index.ts`
- Test: `supabase/functions/gpt-api/handler_test.ts`

**Interfaces:**
- Consumes: `Rows`, `Period`, `buildSummary`, `parseHiddenIds`.
- Produces:

```ts
export interface Deps { env: (name: string) => string | undefined; load: (userId: string) => Promise<Rows>; now: () => Date }
export function createHandler(deps: Deps): (req: Request) => Promise<Response>;
export function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, size?: number): Promise<T[]>; // size = 1000
```

Ordre des contrôles : configuration (`GPT_API_KEY` et `GPT_USER_ID`, sinon 500) → clé (401) → méthode (405) → chemin finissant par `/summary` (404) → `period` (400) → masquage et lecture (500). Réponses JSON avec `Cache-Control: no-store`. Les 500 disent `{"error":"internal"}` sans détail. Pas d'en-têtes CORS (appel serveur à serveur).

- [ ] **Step 1: Écrire les tests qui échouent**

```ts
import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createHandler, fetchAll } from "./handler.ts";

const env: Record<string, string> = { GPT_API_KEY: "k", GPT_USER_ID: "u", GPT_HIDDEN_HABIT_IDS: "none" };
const empty = { habits: [], progress: [], identities: [], links: [] };
const call = async (path: string, init: RequestInit = { headers: { "x-api-key": "k" } }, over = {}, load = async (_: string) => empty) => {
  const e = { ...env, ...over } as Record<string, string | undefined>;
  const h = createHandler({ env: (n) => e[n], load, now: () => new Date("2027-01-01T12:00:00Z") });
  const res = await h(new Request(`http://x/gpt-api${path}`, init));
  return { status: res.status, body: await res.json() };
};

Deno.test("contrôles d'accès", async () => {
  assertEquals((await call("/summary", {})).status, 401);
  assertEquals((await call("/summary?api_key=k", {})).status, 401);
  assertEquals((await call("/summary", { method: "POST", headers: { "x-api-key": "k" } })).status, 405);
  assertEquals((await call("/habits")).status, 404);
  assertEquals((await call("/summary?period=yearly")).status, 400);
  assertEquals((await call("/summary", undefined, { GPT_API_KEY: undefined })).status, 500);
});

Deno.test("le user_id de la requête est ignoré", async () => {
  let seen = "";
  await call("/summary?user_id=autre", undefined, {}, async (id) => (seen = id, empty));
  assertEquals(seen, "u");
});

Deno.test("masquage absent ou erreur de base : 500 sans détail", async () => {
  assertEquals((await call("/summary", undefined, { GPT_HIDDEN_HABIT_IDS: undefined })).status, 500);
  const r = await call("/summary", undefined, {}, async () => { throw new Error("detail"); });
  assertEquals(r, { status: 500, body: { error: "internal" } });
});

Deno.test("fetchAll lit toutes les pages et propage les erreurs", async () => {
  const all = Array.from({ length: 2300 }, (_, i) => i);
  assertEquals((await fetchAll(async (f, t) => ({ data: all.slice(f, t + 1), error: null }))).length, 2300);
  await assertRejects(() => fetchAll(async () => ({ data: null, error: new Error("x") })));
});
```

- [ ] **Step 2: Vérifier l'échec** : `deno test supabase/functions/gpt-api/` → FAIL, `handler.ts` introuvable.
- [ ] **Step 3: Implémenter** `handler.ts`, puis `index.ts` : `serve(createHandler(...))` avec un client `SUPABASE_SERVICE_ROLE_KEY`. `load` filtre `habits` et `identities` par `user_id`, puis `habit_progress` (`completed = true`) et `habit_identities` par les identifiants d'habitudes. Chaque requête passe par `fetchAll` avec `.order` stable et `.range(from, to)`.
- [ ] **Step 4: Vérifier** : `deno test supabase/functions/gpt-api/` → 9 tests passent ; `deno check supabase/functions/gpt-api/index.ts` → aucune erreur ; `grep -nE "\.(insert|update|upsert|delete|rpc)\(" supabase/functions/gpt-api/*.ts` → rien.
- [ ] **Step 5: Commit**

```bash
git add supabase/functions/gpt-api
git commit -m "feat(gpt-api): point d'accès en lecture seule avec clé dédiée"
```

### Task 3: Description OpenAPI, déploiement et GPT

**Files:**
- Create: `docs/gpt/openapi.yaml`, `docs/gpt/README.md`

**Interfaces:**
- Consumes: la route et le type `Summary`.

- [ ] **Step 1: Écrire `openapi.yaml`** : OpenAPI 3.1.0, serveur `https://knpvbwlfdriavrebvzdy.supabase.co/functions/v1/gpt-api`, une opération `getSummary` (`GET /summary`, paramètre `period`), réponse reprenant `Summary`, sécurité `apiKey` dans l'en-tête `x-api-key`.
- [ ] **Step 2: Écrire `README.md`** : les étapes 4 à 7, plus la révocation (`supabase secrets set GPT_API_KEY=<nouvelle clé>`). Commit :

```bash
git add docs/gpt docs/superpowers/specs/2027-01-01-chatgpt-acces-lecture-design.md docs/superpowers/plans/2027-01-01-chatgpt-acces-lecture.md
git commit -m "docs(gpt-api): description OpenAPI et configuration du GPT"
```

- [ ] **Step 3: Obtenir l'accord** de l'utilisateur avant de toucher au projet Supabase en ligne.
- [ ] **Step 4: Trouver l'identifiant de l'habitude à masquer** (celle que l'utilisateur a désignée) avec `GET coach-api/habits` et les variables du `.env` du bot. N'afficher que `id` et `name`. S'il y a plusieurs correspondances, les masquer toutes.
- [ ] **Step 5: Créer les secrets et déployer.** La clé (`openssl rand -hex 32`) est écrite dans `~/.config/vibes-arc/gpt-api.env` (droits 600), hors du dépôt, sans être affichée.

```bash
supabase secrets set --project-ref knpvbwlfdriavrebvzdy GPT_API_KEY=... GPT_USER_ID=... GPT_HIDDEN_HABIT_IDS=...
supabase functions deploy gpt-api --no-verify-jwt --project-ref knpvbwlfdriavrebvzdy
```

- [ ] **Step 6: Vérifier en ligne** : sans clé → 401 ; avec clé → 200 ; le nom masqué n'apparaît nulle part dans la réponse (noms et descriptions d'identités compris) ; les séries concordent avec `coach-api/review-context` ; la réponse fait moins de 100 000 caractères.
- [ ] **Step 7: Configurer le GPT** (par l'utilisateur) : créer le GPT, ajouter une Action, coller `openapi.yaml`, authentification « API Key » → « Custom », en-tête `x-api-key`, visibilité « moi seulement ». Demander « Où j'en suis aujourd'hui ? » et comparer avec l'application.
