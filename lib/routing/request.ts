import { z } from "zod";
import { authorize } from "@/lib/access";
import { ROUTING_CONFIG } from "./config";
import { RoutingError } from "./osrm";
import type { RoutingErrorBody } from "./types";

const STATUS = {
  NoRoute: 422,
  NoSegment: 422,
  InvalidInput: 400,
  Unreachable: 502,
} as const;

const coordSchema = z.object({
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
});
const bodySchema = z.object({
  coords: z.array(coordSchema).min(2).max(ROUTING_CONFIG.maxStops),
  alternatives: z.boolean().default(false),
});

/** Shared frame of the routing endpoints: access, validation and errors. */
export function createRoutingHandler(
  handle: (
    input: z.infer<typeof bodySchema>,
    signal: AbortSignal,
  ) => Promise<unknown>,
) {
  return async (req: Request): Promise<Response> => {
    const auth = await authorize();
    if ("response" in auth) return auth.response;

    const input = bodySchema.safeParse(await req.json().catch(() => null));
    if (!input.success) return fail({ error: "InvalidInput" });
    try {
      return Response.json(await handle(input.data, req.signal));
    } catch (error) {
      if (!(error instanceof RoutingError)) throw error;
      return fail({ error: error.code, stopIndex: error.stopIndex });
    }
  };
}

const fail = (body: RoutingErrorBody) =>
  Response.json(body, { status: STATUS[body.error] });
