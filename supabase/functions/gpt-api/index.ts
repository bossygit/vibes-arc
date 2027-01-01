import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { createHandler, fetchAll } from "./handler.ts";
import type { HabitRow, IdentityRow, LinkRow, ProgressRow, Rows } from "./summary.ts";

const env = (name: string) => Deno.env.get(name);

async function load(userId: string): Promise<Rows> {
  const db = createClient(env("SUPABASE_URL")!, env("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const habits = await fetchAll<HabitRow>((from, to) =>
    db.from("habits").select("id, name, type, total_days, created_at")
      .eq("user_id", userId).order("id").range(from, to)
  );
  const identities = await fetchAll<IdentityRow>((from, to) =>
    db.from("identities").select("id, name, description")
      .eq("user_id", userId).order("id").range(from, to)
  );
  const ids = habits.map((h) => h.id);
  if (ids.length === 0) return { habits, identities, progress: [], links: [] };

  const progress = await fetchAll<ProgressRow>((from, to) =>
    db.from("habit_progress").select("habit_id, day_index")
      .in("habit_id", ids).eq("completed", true).order("habit_id").order("day_index").range(from, to)
  );
  const links = await fetchAll<LinkRow>((from, to) =>
    db.from("habit_identities").select("habit_id, identity_id")
      .in("habit_id", ids).order("habit_id").order("identity_id").range(from, to)
  );
  return { habits, identities, progress, links };
}

serve(createHandler({ env, load, now: () => new Date() }));
