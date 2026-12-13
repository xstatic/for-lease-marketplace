import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireDomainSession } from "./domain-session.middleware";

const point = z.object({
  label: z.string().trim().min(1).max(100),
  lng: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
});

/** Adds a synthetic point as the signed-in user. The database rejects points outside the market boundary. */
export const addTestPoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireDomainSession])
  .inputValidator((d) => point.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("test_points")
      .insert({ label: data.label, location: `SRID=4326;POINT(${data.lng} ${data.lat})` });
    if (!error) return { ok: true, message: "Point saved." };
    if (error.code === "23514") return { ok: false, message: "That location is outside this market." };
    console.error("addTestPoint failed", error.code, error.message);
    return { ok: false, message: "Point could not be saved here." };
  });
