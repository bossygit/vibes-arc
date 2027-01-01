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
