import { z } from "zod";
import { authorize } from "@/lib/access";
import { findRoadside } from "@/lib/routing/roadside";

const bodySchema = z.object({
  points: z
    .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
    .min(2)
    .max(2000),
  totalKm: z.number().positive().max(20_000),
  /** German motorways of the route */
  roads: z.array(z.string().regex(/^A\d{1,3}$/)).max(100),
  date: z.iso.date(),
});

/** Traffic and truck parking along a route. */
export async function POST(req: Request) {
  const auth = await authorize();
  if ("response" in auth) return auth.response;

  const input = bodySchema.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "InvalidInput" }, { status: 400 });
  const { points, totalKm, roads, date } = input.data;
  return Response.json(await findRoadside(points, totalKm, roads, date));
}
