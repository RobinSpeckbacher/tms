import { fetchRoutes } from "@/lib/routing/osrm";
import { createRoutingHandler } from "@/lib/routing/request";

export const POST = createRoutingHandler(
  async ({ coords, alternatives }, signal) => ({
    routes: await fetchRoutes(coords, alternatives, signal),
  }),
);
