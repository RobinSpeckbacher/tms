import {
  findBanConflicts,
  findNextBan,
  getAustrianNightMinutes,
  getBans,
  getEaster,
  getHoliday,
} from "../routing/drivingBans";
import { createRouteLine, pointAtKm, projectToLine } from "../routing/geo";
import {
  findCombinedOption,
  findRolaOptions,
  findTrain,
  ROLA_SERVICES,
} from "../routing/intermodal";
import { computeLoads } from "../routing/load";
import { toSuggestion } from "../routing/photon";
import { findRoadside } from "../routing/roadside";
import {
  getBreaks,
  keepReachable,
  placePauses,
} from "../routing/pauses";
import { computeSchedule, getLegPauses } from "../routing/schedule";
import {
  createStop,
  getRole,
  insertAtKm,
  replaceEndpoint,
  reverseStops,
} from "../routing/stops";
import { buildTimeline, kmAtMinute, minuteAtKm } from "../routing/timeline";
import type { Parking, StopType } from "../routing/types";
import { describeWeather, isRoughWeather } from "../routing/weatherText";

const stop = (values = {}) => ({
  day: 0,
  windowFrom: "",
  windowTo: "",
  serviceMinutes: 0,
  ...values,
});
const leg = (km: number) => ({ distance: km * 1000, duration: (km / 80) * 3600 });

describe("timeline", () => {
  const stops = [
    stop({ serviceMinutes: 30 }),
    stop({ windowFrom: "12:00", serviceMinutes: 20 }),
    stop(),
  ];
  const legs = [leg(100), leg(800)];
  const parts = buildTimeline(480, stops, legs);

  it("ends every leg exactly when the timetable does", () => {
    const { entries } = computeSchedule(480, stops, legs.map((l) => l.duration));
    const arrivals = [1, 2].map(
      (i) => parts.findLast((p) => p.kind === "drive" && p.stopIndex === i)!.to,
    );
    expect(arrivals[0]).toBeCloseTo(entries[1].arrival);
    expect(arrivals[1]).toBeCloseTo(entries[2].arrival);
  });

  it("knows the place for a time and back", () => {
    expect(kmAtMinute(parts, 480 + 30 + 37.5)).toBeCloseTo(50);
    expect(kmAtMinute(parts, 0)).toBe(0);
    expect(kmAtMinute(parts, 1e6)).toBeCloseTo(900);
    expect(minuteAtKm(parts, 50)).toBeCloseTo(480 + 30 + 37.5);
    // First break after 4.5 h, that is 360 km
    expect(parts.find((p) => p.kind === "break")?.fromKm).toBeCloseTo(360);
  });
});

describe("driving bans", () => {
  it("knows Easter and the holidays of both countries", () => {
    expect([2025, 2026, 2027].map(getEaster)).toEqual([
      "2025-04-20",
      "2026-04-05",
      "2027-03-28",
    ]);
    expect(getHoliday("DE", "2027-03-26")?.name).toBe("Karfreitag");
    expect(getHoliday("AT", "2027-03-26")).toBeNull();
    expect(getHoliday("AT", "2027-05-06")?.name).toBe("Christi Himmelfahrt");
    expect(getHoliday("AT", "2027-05-27")?.limitedTo).toBeUndefined();
    expect(getHoliday("DE", "2027-05-27")?.limitedTo).toContain("BY");
    expect(getHoliday("DE", "2027-12-08")).toBeNull();
  });

  it("follows the times of the laws", () => {
    // Saturday 2 January 2027
    expect(getBans("AT", "2027-01-02")).toMatchObject([{ from: 900, to: 1440 }]);
    expect(getBans("DE", "2027-01-02")).toEqual([]);
    expect(getBans("DE", "2027-07-03")).toMatchObject([{ from: 420, to: 1200 }]);
    expect(getBans("DE", "2027-01-03")).toMatchObject([{ from: 0, to: 1320 }]);
  });

  it("only reports driving inside the ban and the country", () => {
    // 22:00 on New Year's Eve, 4 h drive: 160 km in Austria, then Germany
    const parts = buildTimeline(22 * 60, [stop(), stop()], [leg(320)]);
    const countries = [
      { country: "AT", fromKm: 0, toKm: 240 },
      { country: "DE", fromKm: 240, toKm: 320 },
    ];
    expect(findBanConflicts(parts, countries, "2026-12-31")).toMatchObject([
      { country: "AT", reason: "Neujahr", drivingFrom: 1440, drivingTo: 1500 },
      { country: "DE", reason: "Neujahr", drivingFrom: 1500, drivingTo: 1560 },
    ]);
    expect(getAustrianNightMinutes(parts, countries)).toBeCloseTo(180);
    expect(
      findBanConflicts(parts, [{ country: "other", fromKm: 0, toKm: 320 }], "2026-12-31"),
    ).toEqual([]);
    expect(findNextBan("AT", 17 * 60, "2026-12-31")).toMatchObject({
      day: "2027-01-01",
    });
    expect(findNextBan("DE", 17 * 60, "2026-12-28")).toBeNull();
  });
});

describe("load", () => {
  it("adds and removes shipments and compares with the truck", () => {
    const goods = new Map([
      ["a", { gewicht: 9000, lademeter: 5, anzahl: 10 }],
      ["b", { gewicht: null, lademeter: 9, anzahl: null }],
    ]);
    const loads = computeLoads(
      [
        { type: "load", sendungId: "a" },
        { type: "load", sendungId: "b" },
        { type: "unload", sendungId: "a" },
        { type: "unload", sendungId: "b" },
      ],
      goods,
    );
    expect(loads.map((l) => [l.count, l.kg, l.ldm])).toEqual([
      [1, 9000, 5],
      [2, 9000, 14],
      [1, 0, 9],
      [0, 0, 0],
    ]);
    expect(loads[1].isWeightMissing).toBe(true);
  });
});

describe("intermodal", () => {
  // Munich, Wörgl, Innsbruck, Brenner, Bolzano, Trento, Verona
  const line = createRouteLine(
    [
      [11.58, 48.14], [12.04, 47.49], [11.4, 47.26], [11.5, 47.0],
      [11.35, 46.49], [11.1, 46.1], [10.95, 45.42],
    ],
    430,
  );
  const parts = buildTimeline(360, [stop(), stop()], [leg(430)]);

  it("offers the trains on the way, in the right direction only", () => {
    // Monday 11 January 2027
    const options = findRolaOptions(line, parts, "2027-01-11");
    expect(options.map((o) => `${o.from}–${o.to}`)).toEqual([
      "Wörgl–Brenner",
      "Wörgl–Trento",
    ]);
    for (const option of options) {
      expect(option.closing).toBeGreaterThanOrEqual(option.reachedAt + 30);
      expect(option.ready).toBeGreaterThan(option.closing);
    }
  });

  it("finds the next running day and respects the timetable period", () => {
    const { trains } = ROLA_SERVICES.find((s) => s.from === "Trento")!;
    // Friday 22:00: the Friday train is gone, next one Saturday 10:50
    expect(findTrain(trains, 22 * 60, "2027-01-15")).toEqual({
      closing: 1440 + 650,
      ready: 1440 + 1050,
    });
    expect(findTrain(trains, 0, "2028-01-15")).toBeNull();
  });

  it("suggests combined transport for long tours only", () => {
    const hamburg = { lon: 10, lat: 53.55 };
    const vienna = { lon: 16.37, lat: 48.2 };
    const option = findCombinedOption(hamburg, vienna, 970);
    expect(option?.start.name).toBe("Hamburg-Billwerder");
    expect(option?.saving).toBeGreaterThan(0.6);
    expect(findCombinedOption(vienna, vienna, 970)).toBeNull();
    expect(findCombinedOption(vienna, { lon: 15.5, lat: 47 }, 200)).toBeNull();
  });
});

describe("route line", () => {
  it("finds places on the route and next to it", () => {
    const line = createRouteLine([[10, 48], [11, 48], [11, 49]], 200);
    expect(pointAtKm(line, 0)).toMatchObject({ position: [10, 48] });
    expect(pointAtKm(line, 200).position).toEqual([11, 49]);
    expect(pointAtKm(line, 10).bearing).toBeCloseTo(90);
    const { offKm } = projectToLine(line, { lon: 10.5, lat: 48.01 });
    expect(offKm).toBeCloseTo(1.11, 1);
  });
});

describe("roadside", () => {
  const item = (values: object) => ({
    title: "A8 | Test",
    subtitle: " West -> Ost",
    future: false,
    isBlocked: "false",
    description: ["Beginn: 01.12.26 um 05:00 Uhr", "Ende: 31.01.27 um 00:00 Uhr"],
    coordinate: { lat: 48, long: 10.5 },
    ...values,
  });

  it("keeps what is on the route, in its direction, on that day", async () => {
    const roadworks = [
      item({
        identifier: "same",
        display_type: "ROADWORKS",
        geometry: { type: "LineString", coordinates: [[10.5, 48], [10.6, 48]] },
        description: [
          "Beginn: 01.12.26 um 05:00 Uhr",
          "Ende: 31.01.27 um 00:00 Uhr",
          "Länge: 1 km | Maximale Durchfahrtsbreite: 3.25 m",
        ],
      }),
      item({
        identifier: "opposite",
        display_type: "ROADWORKS",
        coordinate: { lat: 48, long: 10.8 },
        geometry: { type: "LineString", coordinates: [[10.8, 48], [10.7, 48]] },
      }),
      item({
        identifier: "far",
        display_type: "ROADWORKS",
        coordinate: { lat: 48.2, long: 10.5 },
      }),
      item({
        identifier: "over",
        display_type: "ROADWORKS",
        coordinate: { lat: 48, long: 10.2 },
        description: ["Beginn: 01.12.26 um 05:00 Uhr", "Ende: 02.12.26 um 00:00 Uhr"],
      }),
    ];
    global.fetch = jest.fn((url: string) => {
      const service = url.split("/").at(-1)!;
      if (service === "closure") return Promise.reject(new Error("down"));
      const items = service === "roadworks" ? roadworks : [];
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ [service]: items }),
      });
    }) as unknown as typeof fetch;
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await findRoadside([[10, 48], [11, 48]], 75, ["A8"], "2027-01-10");
    expect(result.traffic).toMatchObject([
      { id: "same", kind: "roadworks", maxWidth: 3.25, direction: "West → Ost" },
    ]);
    expect(result.isIncomplete).toBe(true);
  });
});

it("names suggestions without repeating the town", () => {
  const base = { geometry: { coordinates: [11.58, 48.14] as [number, number] } };
  expect(
    toSuggestion({
      ...base,
      properties: { type: "city", name: "München", city: "München", country: "Deutschland" },
    }).label,
  ).toBe("München, Deutschland");
  expect(
    toSuggestion({
      ...base,
      properties: { type: "house", street: "Hafenstraße", housenumber: "3", postcode: "4020", city: "Linz", country: "Österreich" },
    }),
  ).toMatchObject({ label: "Hafenstraße 3, 4020 Linz, Österreich", precision: "address" });
});

describe("editing stops", () => {
  const make = (type: StopType, id: string) => createStop(type, { id });
  const tour = [make("start", "a"), make("via", "b"), make("end", "c")];
  const ids = (stops: { id: string }[]) => stops.map((s) => s.id).join("");

  it("inserts a stop into the leg at a kilometre", () => {
    const legs = [leg(100), leg(50)];
    const x = make("via", "x");
    expect(ids(insertAtKm(tour, legs, 40, x))).toBe("axbc");
    expect(ids(insertAtKm(tour, legs, 120, x))).toBe("abxc");
    expect(ids(insertAtKm(tour, legs, 999, x))).toBe("abxc");
  });
  it("reverses the way and swaps start and end", () => {
    const back = reverseStops(tour);
    expect(ids(back)).toBe("cba");
    expect(back.map((s) => s.type)).toEqual(["start", "via", "end"]);
  });
  it("replaces the start or end", () => {
    expect(ids(replaceEndpoint(tour, make("start", "x")))).toBe("xbc");
    expect(ids(replaceEndpoint(tour, make("end", "x")))).toBe("abx");
  });
  it("knows the first and last stop by their role", () => {
    const loads = [make("load", "a"), make("unload", "b")];
    expect([getRole(loads, 0), getRole(loads, 1)]).toEqual(["start", "end"]);
    expect(getRole(loads.slice(0, 1), 0)).toBeNull();
    expect(getRole(tour, 1)).toBeNull();
  });
});

describe("weather text", () => {
  const at = (symbol: string, temperature = 5, windKmh = 10) => ({
    symbol,
    temperature,
    windKmh,
  });
  it("names the weather in German", () => {
    expect(describeWeather(at("heavysnow", -2, 35))).toBe(
      "-2 °C, starker Schneefall, Wind 35 km/h",
    );
    expect(describeWeather(at("lightrainshowersandthunder"))).toContain(
      "leichter Schauer mit Gewitter",
    );
    expect(describeWeather(at("cloudy"))).toContain("bewölkt");
  });
  it("flags what matters to a truck", () => {
    expect(isRoughWeather(at("cloudy"))).toBe(false);
    expect(isRoughWeather(at("rain", 0))).toBe(true);
    expect(isRoughWeather(at("fair", 5, 70))).toBe(true);
  });
});

describe("planned breaks", () => {
  const stops = [stop(), stop()];
  const legs = [leg(500)];
  const line = createRouteLine([[10, 48], [16, 48]], 500);
  const area = (id: string, km: number, north = -0.001): Parking => ({
    id,
    name: id,
    position: { lon: 10 + (6 * km) / 500, lat: 48 + north },
    km,
    truckSpaces: 10,
  });

  it("takes the chosen break instead of the one that is due", () => {
    const parts = buildTimeline(480, stops, legs, [300]);
    const pauses = parts.filter((p) => p.kind === "break");
    expect(pauses).toHaveLength(1);
    expect(pauses[0]).toMatchObject({ isPlanned: true });
    expect(pauses[0].fromKm).toBeCloseTo(300);
    const schedule = computeSchedule(
      480,
      stops,
      legs.map((l) => l.duration),
      undefined,
      getLegPauses(legs, [300]),
    );
    expect(parts.at(-1)?.to).toBeCloseTo(schedule.entries[1].arrival);
    expect(schedule.breakMinutes).toBe(45);
  });
  it("still adds a break if the chosen one is too early", () => {
    const parts = buildTimeline(480, stops, legs, [50]);
    expect(parts.filter((p) => p.kind === "break").map((p) => p.isPlanned)).toEqual([
      true,
      false,
    ]);
  });
  it("offers areas before the break, the latest first", () => {
    const parts = buildTimeline(480, stops, legs);
    const areas = [area("a", 100), area("b", 300), area("c", 350), area("d", 400)];
    const [due] = getBreaks(parts, areas, []);
    expect(due.km).toBeCloseTo(360);
    expect(due.spots.map((s) => s.parking.id)).toEqual(["c", "b"]);
    expect(due.spots[0].minutesEarly).toBeCloseTo(7.5);
  });
  it("leaves out the other side of the motorway", () => {
    const both = [area("right", 100), area("left", 100, 0.001)];
    expect(keepReachable(line, both).map((a) => a.id)).toEqual(["right"]);
  });
  it("finds an area on the way back over the same road", () => {
    const back = createRouteLine([[10, 48], [16, 48], [10, 48]], 1000);
    const areas = [area("there", 100), area("back", 100, 0.001)];
    const found = keepReachable(back, areas).map((a) => [a.id, Math.round(a.km)]);
    expect(found).toEqual([["there", 100], ["back", 900]]);
    expect(placePauses(back, [{ ...areas[1], km: 900 }])[0].km).toBeCloseTo(900);
  });
  it("drops a chosen area that is no longer on the way", () => {
    const placed = placePauses(line, [area("a", 100), area("far", 100, 0.1)]);
    expect(placed.map((p) => p.parking.id)).toEqual(["a"]);
  });
});
