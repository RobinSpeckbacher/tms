import { z } from "zod";
import { authorize } from "@/lib/access";
import { getWeather } from "@/lib/routing/weather";

const bodySchema = z.object({
  points: z
    .array(
      z.object({
        lon: z.number().min(-180).max(180),
        lat: z.number().min(-90).max(90),
        time: z.iso.datetime(),
      }),
    )
    .min(1)
    .max(50),
});

/** Forecast for places at the time the truck gets there. */
export async function POST(req: Request) {
  const auth = await authorize();
  if ("response" in auth) return auth.response;

  const input = bodySchema.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "InvalidInput" }, { status: 400 });
  try {
    const weather = await Promise.all(
      input.data.points.map(({ time, ...coord }) => getWeather(coord, time)),
    );
    return Response.json({ weather });
  } catch (error) {
    console.error("Weather failed:", error);
    return Response.json({ error: "Unreachable" }, { status: 502 });
  }
}
