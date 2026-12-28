import { z } from "zod";
import { authorize } from "@/lib/access";
import { suggest } from "@/lib/routing/photon";

const schema = z.object({
  q: z.string().trim().min(2).max(200),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
});

/** Places and addresses while typing, those near `lat` and `lon` first. */
export async function GET(req: Request) {
  const auth = await authorize();
  if ("response" in auth) return auth.response;

  const input = schema.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!input.success)
    return Response.json({ error: "InvalidInput" }, { status: 400 });
  const { q, lat, lon } = input.data;
  try {
    const near = lat === undefined || lon === undefined ? null : { lat, lon };
    return Response.json({ hits: await suggest(q, near, req.signal) });
  } catch (error) {
    if (!req.signal.aborted) console.error("Suggestions failed:", error);
    return Response.json({ error: "Unreachable" }, { status: 502 });
  }
}
