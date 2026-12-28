import { fetchMatrix } from "@/lib/routing/osrm";
import { createRoutingHandler } from "@/lib/routing/request";

export const POST = createRoutingHandler(({ coords }, signal) =>
  fetchMatrix(coords, signal),
);
