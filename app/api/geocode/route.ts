import { z } from "zod";
import { authorize } from "@/lib/access";
import { reverseGeocode, searchAddress } from "@/lib/routing/nominatim";

const text = z.string().trim().max(200).optional();
const searchSchema = z
  .object({ q: text, street: text, plz: text, city: text, country: text })
  .refine(({ q, plz, city }) => Boolean(q) || Boolean(plz) || Boolean(city));
const reverseSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

/** Address search, or with `lat` and `lon` the address of a point. */
export async function GET(req: Request) {
  const auth = await authorize();
  if ("response" in auth) return auth.response;

  const params = Object.fromEntries(new URL(req.url).searchParams);
  const reverse = "lat" in params ? reverseSchema.safeParse(params) : null;
  const search = reverse === null ? searchSchema.safeParse(params) : null;
  try {
    if (reverse?.success) {
      const hit = await reverseGeocode(reverse.data);
      return Response.json({ hits: hit === null ? [] : [hit] });
    }
    if (search?.success)
      return Response.json({ hits: await searchAddress(search.data) });
  } catch (error) {
    console.error("Geocoding failed:", error);
    return Response.json({ error: "Unreachable" }, { status: 502 });
  }
  return Response.json({ error: "InvalidInput" }, { status: 400 });
}
