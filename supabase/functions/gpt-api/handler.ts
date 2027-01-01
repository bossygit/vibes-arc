// HTTP et authentification de gpt-api. Lecture seule, un seul compte, une clé dédiée.
import { buildSummary, parseHiddenIds, type Period, type Rows } from "./summary.ts";

export interface Deps {
  env: (name: string) => string | undefined;
  load: (userId: string) => Promise<Rows>;
  now: () => Date;
}

const PERIODS: readonly string[] = ["daily", "weekly", "monthly", "quarterly"];

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

export function createHandler(deps: Deps): (req: Request) => Promise<Response> {
  return async (req) => {
    const key = deps.env("GPT_API_KEY");
    const userId = deps.env("GPT_USER_ID");
    if (!key || !userId) return json({ error: "internal" }, 500);
    if (req.headers.get("x-api-key") !== key) return json({ error: "unauthorized" }, 401);
    if (req.method !== "GET") return json({ error: "method not allowed" }, 405);

    const url = new URL(req.url);
    if (!url.pathname.endsWith("/summary")) return json({ error: "not found" }, 404);
    const period = url.searchParams.get("period") ?? "weekly";
    if (!PERIODS.includes(period)) return json({ error: `period must be one of: ${PERIODS.join(", ")}` }, 400);

    try {
      const hidden = parseHiddenIds(deps.env("GPT_HIDDEN_HABIT_IDS"));
      const rows = await deps.load(userId);
      return json(buildSummary(rows, { period: period as Period, now: deps.now(), hidden }));
    } catch (error) {
      console.error("gpt-api:", error);
      return json({ error: "internal" }, 500);
    }
  };
}

/** Supabase coupe à 1000 lignes : on lit page par page jusqu'à la dernière. */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  size = 1000,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    all.push(...(data ?? []));
    if ((data?.length ?? 0) < size) return all;
  }
}
