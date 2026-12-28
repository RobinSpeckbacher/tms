import { searchAddress, toHits } from "../routing/nominatim";
import { fetchMatrix, fetchRoutes, findCountry, RoutingError } from "../routing/osrm";

const signal = new AbortController().signal;
const coords = [
  { lon: 16.3725, lat: 48.2083 },
  { lon: 16.5233, lat: 47.8455 },
];
const answer = (body: unknown) =>
  (global.fetch as jest.Mock).mockResolvedValueOnce({
    ok: true,
    json: () => Promise.resolve(body),
  });
const osrmRoute = {
  distance: 2000,
  geometry: { coordinates: [[16.3725, 48.2083], [16.5233, 47.8455]] },
  legs: [
    {
      distance: 2000,
      // 1 km at 120 km/h and 1 km at 60 km/h
      annotation: { distance: [1000, 1000], duration: [30, 60] },
      steps: [
        { distance: 1000, ref: "A2; E 59", geometry: { coordinates: [[16.37, 48.2], [16.38, 48.1]] } },
        { distance: 900, ref: "A2", geometry: { coordinates: [[16.38, 48.1], [16.4, 48]] } },
        { distance: 100, geometry: { coordinates: [[16.4, 48], [16.5, 47.9]] } },
      ],
    },
  ],
};

beforeEach(() => {
  global.fetch = jest.fn();
});

describe("OSRM", () => {
  it("limits each segment to 80 km/h and joins roads", async () => {
    answer({ code: "Ok", routes: [osrmRoute], waypoints: [{ distance: 5 }, { distance: 5 }] });
    const [route] = await fetchRoutes(coords, true, signal);
    expect(route.duration).toBeCloseTo(45 + 60, 5);
    expect(route.roads).toMatchObject([{ country: "AT", road: "A2", km: 1.9 }]);

    const url = String((global.fetch as jest.Mock).mock.calls[0][0]);
    expect(url).toContain("/route/v1/driving/16.372500,48.208300;16.523300,47.845500?");
    expect(url).toContain("alternatives=true");
  });

  it("offers alternatives for two points only", async () => {
    answer({ code: "Ok", routes: [osrmRoute] });
    await fetchRoutes([...coords, coords[0]], true, signal);
    expect(String((global.fetch as jest.Mock).mock.calls[0][0])).toContain(
      "alternatives=false",
    );
  });

  it.each([
    [{ code: "NoRoute" }, "NoRoute", undefined],
    [
      { code: "NoSegment", message: "Could not find a matching segment for coordinate 1" },
      "NoSegment",
      1,
    ],
    // The server silently moves far-off points to the next road.
    [
      { code: "Ok", routes: [osrmRoute], waypoints: [{ distance: 3 }, { distance: 594_326 }] },
      "NoSegment",
      1,
    ],
    [{ code: "InvalidValue" }, "Unreachable", undefined],
  ])("reports %j", async (body, code, stopIndex) => {
    answer(body);
    const error = await fetchRoutes(coords, false, signal).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RoutingError);
    expect(error).toMatchObject({ code, stopIndex });
  });

  it("reports a server that does not answer", async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error("offline"));
    await expect(fetchRoutes(coords, false, signal)).rejects.toMatchObject({
      code: "Unreachable",
    });
  });

  it("limits the matrix by the average speed", async () => {
    answer({
      code: "Ok",
      durations: [[0, 1800], [4000, 0]],
      distances: [[0, 80_000], [80_000, 0]],
    });
    const { durations } = await fetchMatrix(coords, signal);
    expect(durations[0][1]).toBeCloseTo(3600, 5);
    expect(durations[1][0]).toBe(4000);
  });

  it.each([
    ["Wien", 16.37, 48.2, "AT"],
    ["Bregenz", 9.75, 47.5, "AT"],
    ["München", 11.57, 48.14, "DE"],
    ["Bad Reichenhall", 12.87, 47.72, "DE"],
    ["Verona", 10.99, 45.44, "other"],
  ])("knows the country of %s", (_name, lon, lat, country) => {
    expect(findCountry([lon, lat])).toBe(country);
  });
});

describe("Nominatim", () => {
  const item = (lat: number, place_rank: number, display_name = "Treffer") => ({
    lat: String(lat),
    lon: "11.5",
    display_name,
    place_rank,
  });

  it("merges matches in the same building, keeps different places", () => {
    const hits = toHits([item(48.1377, 30), item(48.1378, 30), item(49, 16)]);
    expect(hits.map((hit) => hit.precision)).toEqual(["address", "place"]);
  });

  it("falls back to the town and asks only once for the same address", async () => {
    const query = { street: "Gibtsnicht 1", city: "Testort", plz: "1234", country: "AT" };
    answer([]);
    answer([item(48, 16, "Testort")]);
    expect(await searchAddress(query)).toMatchObject([{ precision: "place" }]);
    await searchAddress(query);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it("sends at most one request per second, also for parallel searches", async () => {
    const times: number[] = [];
    (global.fetch as jest.Mock).mockImplementation(() => {
      times.push(Date.now());
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });
    await Promise.all([searchAddress({ q: "eins" }), searchAddress({ q: "zwei" })]);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(1000);
  });
});
