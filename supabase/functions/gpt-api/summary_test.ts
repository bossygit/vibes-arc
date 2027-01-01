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

Deno.test("identifiant masqué inconnu : échoue au lieu de tout montrer", () => {
  assertThrows(() => run(new Set([12]))); // "1,2" mal tapé en "12"
  assertThrows(() => run(new Set([2, 99])));
});

Deno.test("identité liée seulement à une habitude masquée : absente", () => {
  const identity = (id: number, name: string) => ({ id, name, description: null });
  const s = buildSummary({
    ...rows,
    identities: [identity(9, "Lecteur"), identity(10, "Discrète"), identity(11, "Libre"), identity(12, "Partagée")],
    links: [
      { habit_id: 1, identity_id: 9 },
      { habit_id: 2, identity_id: 10 },
      { habit_id: 1, identity_id: 12 },
      { habit_id: 2, identity_id: 12 },
    ],
  }, { period: "weekly", now, hidden: new Set([2]) });
  assertEquals(s.identities.map((i) => i.name), ["Lecteur", "Libre", "Partagée"]);
});
