import { computeCosts, parseGermanNumber } from "../routing/costs";
import { optimizeOrder } from "../routing/optimize";
import { computeSchedule, formatClock } from "../routing/schedule";
import {
  buildTourStops,
  createStop,
  getOrderProblem,
  getTourFingerprint,
  insertStop,
  type TourSendung,
} from "../routing/stops";
import { estimateToll } from "../routing/toll";
import { TOLL_SECTIONS } from "../routing/tollTariffs";
import type { RoadSegment, Stop } from "../routing/types";
import { tollKnowledge } from "../ai/standard/maut";
import type { SendungRow } from "@/hooks/useSendungen";
import type { TruckSendung } from "@/hooks/useTruckSendungen";
import type { Truck } from "@/hooks/useTrucks";
import { getPlannedCosts, toTruckRoute } from "../routing/plannedRoute";
import { getSavedRouteStatus, type SavedRoute } from "../routing/savedRoute";
import {
  buildTours,
  describePlaces,
  groupByDay,
  matchesSearch,
} from "../routing/tours";

const HOUR = 3600;
const open = { day: 0, windowFrom: "", windowTo: "", serviceMinutes: 0 };
const at = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const sendung = (id: string, values: Partial<TourSendung> = {}): TourSendung => ({
  id,
  referenz: id,
  lade_plz: null,
  lade_ort: "Wien",
  lade_adresse: null,
  lade_land: "AT",
  ladedatum: "2026-12-31",
  ladezeit: null,
  entlade_plz: null,
  entlade_ort: "München",
  entlade_adresse: null,
  entlade_land: "DE",
  entladedatum: "2026-12-31",
  entladezeit: null,
  ...values,
});

describe("timetable", () => {
  it("plans the acceptance tour Wien – Eisenstadt – München", () => {
    // Driving times as limited to 80 km/h on 2026-12-28.
    const legs = [0.9 * HOUR, 5.82 * HOUR];
    const stops = [
      open,
      { ...open, serviceMinutes: 30 },
      { ...open, windowTo: "17:00", serviceMinutes: 30 },
    ];
    const { entries, breakMinutes, drivingStatus } = computeSchedule(
      at("08:00"),
      stops,
      legs,
    );
    expect(breakMinutes).toBe(45);
    expect(formatClock(entries[2].arrival)).toBe("15:58");
    expect(entries[2].lateMinutes).toBe(0);
    expect(drivingStatus).toBe("ok");
  });

  it("needs no break after exactly 4.5 hours, but one before driving on", () => {
    const once = computeSchedule(0, [open, open], [4.5 * HOUR]);
    expect(once.breakMinutes).toBe(0);
    const twice = computeSchedule(0, [open, open, open], [4.5 * HOUR, 60]);
    expect(twice.entries[1].breakMinutes).toBe(0);
    expect(twice.entries[2].breakMinutes).toBe(45);
  });

  it("takes several breaks on one long leg", () => {
    expect(computeSchedule(0, [open, open], [9.5 * HOUR]).breakMinutes).toBe(90);
  });

  it("does not count loading or waiting as a break", () => {
    const stops = [open, { ...open, serviceMinutes: 120 }, open];
    expect(computeSchedule(0, stops, [3 * HOUR, 3 * HOUR]).breakMinutes).toBe(45);
  });

  it("waits for a window to open and reports the delay in minutes", () => {
    const { entries } = computeSchedule(
      at("08:00"),
      [
        open,
        { ...open, windowFrom: "10:00", serviceMinutes: 30 },
        { ...open, windowTo: "11:00" },
      ],
      [HOUR, HOUR],
    );
    expect(entries[1]).toMatchObject({ waitingMinutes: 60, departure: at("10:30") });
    expect(entries[2].lateMinutes).toBe(30);
  });

  it("refers a window to its day", () => {
    const { entries } = computeSchedule(
      at("20:00"),
      [open, { ...open, day: 1, windowTo: "02:00" }],
      [4 * HOUR],
    );
    expect(entries[1].lateMinutes).toBe(0);
    expect(formatClock(entries[1].arrival)).toBe("00:00 (+1 Tag)");
  });

  it.each([
    [8.99, "ok"],
    [9, "warning"],
    [10, "warning"],
    [10.01, "exceeded"],
  ])("rates %s hours of driving as %s", (hours, status) => {
    expect(computeSchedule(0, [open, open], [hours * HOUR]).drivingStatus).toBe(
      status,
    );
  });
});

describe("stops", () => {
  it("builds the tour from truck and shipments", () => {
    const stops = buildTourStops(
      { standort_ort: "Linz", standort_land: "AT" },
      [
        sendung("a", { ladezeit: "08:00:00", entladezeit: "17:00:00" }),
        sendung("b", { lade_ort: "Eisenstadt" }),
      ],
      "2026-12-31",
    );
    expect(stops.map((s) => `${s.type} ${s.lookup?.city}`)).toEqual([
      "start Linz",
      "load Wien",
      "load Eisenstadt",
      "unload München",
      "unload München",
    ]);
    expect(stops[1]).toMatchObject({ windowFrom: "08:00", windowTo: "" });
    expect(stops[3]).toMatchObject({ windowFrom: "", windowTo: "17:00" });
    expect(getOrderProblem(stops)).toBeNull();
  });

  it("never unloads a shipment before it is loaded", () => {
    const [load, unload] = buildTourStops({}, [sendung("S-1")], "2026-12-31");
    expect(getOrderProblem([unload, load])).toContain("S-1");
    // Even if the dates in the shipment are the wrong way round.
    const swapped = sendung("S-2", { ladedatum: "2027-01-02" });
    expect(
      getOrderProblem(buildTourStops({}, [swapped], "2026-12-31")),
    ).toBeNull();
  });

  it("keeps start and end in their places", () => {
    const [start, load, end] = [
      createStop("start"),
      createStop("load"),
      createStop("end"),
    ];
    expect(getOrderProblem([load, start, end])).not.toBeNull();
    expect(getOrderProblem([start, end, load])).not.toBeNull();
    expect(insertStop([end], load)).toEqual([load, end]);
    expect(insertStop([load, end], start)).toEqual([start, load, end]);
  });

  it("notices changed shipments, not their order", () => {
    const [a, b] = [sendung("a"), sendung("b")];
    const before = getTourFingerprint([a, b]);
    expect(getTourFingerprint([b, a])).toBe(before);
    expect(getTourFingerprint([a])).not.toBe(before);
    expect(getTourFingerprint([a, { ...b, entladezeit: "12:00" }])).not.toBe(before);
  });
});

describe("optimisation", () => {
  /** Stops on a line; the driving time is the distance between them. */
  const line = (positions: number[]) =>
    positions.map((a) => positions.map((b) => Math.abs(a - b) * 60));
  const pair = (id: string): Stop[] => [
    createStop("load", { sendungId: id, serviceMinutes: 0 }),
    createStop("unload", { sendungId: id, serviceMinutes: 0 }),
  ];
  const minutes = (order: number[], matrix: number[][]) =>
    order.slice(1).reduce((sum, to, i) => sum + matrix[order[i]][to], 0) / 60;

  it("finds the shortest order and loads before unloading", () => {
    const stops = [createStop("start"), ...pair("a"), ...pair("b"), createStop("end")];
    const matrix = line([0, 10, 40, 20, 30, 50]);
    const order = optimizeOrder(stops, matrix, 0);
    expect(order).toEqual([0, 1, 3, 4, 2, 5]);
    expect(getOrderProblem(order.map((i) => stops[i]))).toBeNull();
  });

  it("prefers punctuality over a shorter way", () => {
    const stops = [
      createStop("start"),
      createStop("unload", { serviceMinutes: 0 }),
      createStop("unload", { serviceMinutes: 0, windowTo: "00:30" }),
    ];
    // The near stop first would be shorter, but the far one is due.
    const matrix = line([0, 10, -25]);
    expect(optimizeOrder(stops, matrix, 0)).toEqual([0, 2, 1]);
  });

  it("improves long tours with the heuristic and keeps them valid", () => {
    const stops = Array.from({ length: 8 }, (_, i) => pair(String(i))).flat();
    // Loads at 0…7, unloads at 10…17, given in a zigzag.
    const matrix = line(stops.map((_, i) => (i % 2 === 0 ? i / 2 : 10 + (i - 1) / 2)));
    const order = optimizeOrder(stops, matrix, 0);
    expect([...order].sort((a, b) => a - b)).toEqual(stops.map((_, i) => i));
    expect(getOrderProblem(order.map((i) => stops[i]))).toBeNull();
    expect(minutes(order, matrix)).toBe(17);
  });
});

describe("costs", () => {
  it("adds kilometres, fixed costs and toll", () => {
    expect(
      computeCosts({ km: 500, pricePerKm: 1.2, fixedCosts: 100, toll: 200 }),
    ).toEqual({ distanceCosts: 600, total: 900 });
  });

  it("stays open while a value is missing, but accepts zero", () => {
    const input = { km: 500, pricePerKm: 1.2, fixedCosts: 0, toll: 0 };
    expect(computeCosts(input).total).toBe(600);
    expect(computeCosts({ ...input, toll: null }).total).toBeNull();
    expect(computeCosts({ ...input, pricePerKm: null })).toEqual({
      distanceCosts: null,
      total: null,
    });
  });

  it("reads German numbers only", () => {
    expect(parseGermanNumber("1.234,56")).toBe(1234.56);
    expect(parseGermanNumber("0,95")).toBe(0.95);
    expect(parseGermanNumber("")).toBeNull();
    expect(parseGermanNumber("1.5")).toBeNull();
    expect(parseGermanNumber("abc")).toBeNull();
  });
});

describe("toll", () => {
  const road = (
    country: string,
    name: string,
    km: number,
    coordinates: [number, number][] = [[14, 48.1], [15, 48.2]],
  ): RoadSegment => ({ country, road: name, km, coordinates });

  it("charges the roads of each country by its own rules", () => {
    const roads = [
      road("AT", "A1", 100),
      road("AT", "B50", 50),
      road("DE", "A 94", 100),
      road("DE", "B 12", 10),
      road("DE", "St 2550", 10),
    ];
    const toll = estimateToll(roads, "2026-12-31")!;
    expect(toll.total).toBeCloseTo(100 * 0.5724 + 110 * 0.348, 5);
    expect(toll.lines).toHaveLength(3);
    // New Austrian rates on the next day.
    expect(estimateToll(roads, "2027-01-01")!.total).toBeCloseTo(
      100 * 0.5927 + 110 * 0.348,
      5,
    );
  });

  it("uses the special tariff inside a toll section", () => {
    const tauern = TOLL_SECTIONS.find((s) => s.id === "a10-tauern")!;
    const [lon, lat] = tauern.marker;
    const toll = estimateToll(
      [road("AT", "A10", 47, [[lon, lat], [lon, lat + 0.01]])],
      "2026-12-31",
    )!;
    expect(toll.items).toHaveLength(1);
    expect(toll.total).toBeCloseTo(49.74, 5);
  });

  it("names countries without a tariff and dates without a rate", () => {
    const abroad = estimateToll([road("other", "A22", 80)], "2026-12-31")!;
    expect(abroad.missingCountries).toEqual(["other"]);
    expect(estimateToll([road("AT", "A1", 1)], "2025-06-01")).toBeNull();
  });

  it("gives the assistant the same amounts", () => {
    const { content } = tollKnowledge[0];
    for (const section of TOLL_SECTIONS) {
      expect(content).toContain(section.name);
      expect(content).toContain(
        `${section.rates[0].amount.toFixed(2).replace(".", ",")} €`,
      );
    }
  });
});

describe("tours of the dashboard", () => {
  const truck = (id: string, ladedatum = "2026-12-31") =>
    ({ id, kennzeichen: `W-${id}`, ladedatum }) as Truck;
  const row = (id: string, values: Partial<SendungRow> = {}) =>
    ({ ...sendung(id), status: "geplant", ...values }) as SendungRow;
  const link = (truck_id: string, sendung_id: string) =>
    ({ truck_id, sendung_id }) as TruckSendung;

  it("puts the assigned shipments on their truck, without cancelled ones", () => {
    const tours = buildTours(
      [truck("1"), truck("2")],
      [row("a"), row("b", { status: "storniert" }), row("c")],
      [link("1", "a"), link("1", "b"), link("1", "unknown")],
    );
    expect(tours.map((t) => t.sendungen.map((s) => s.id))).toEqual([["a"], []]);
  });

  it("finds tours by plate, place and shipment", () => {
    const tour = { truck: truck("1"), sendungen: [row("S-7")] };
    expect(matchesSearch(tour, "w-1 münchen")).toBe(true);
    expect(matchesSearch(tour, "s-7")).toBe(true);
    expect(matchesSearch(tour, "linz")).toBe(false);
    expect(matchesSearch(tour, "")).toBe(true);
  });

  it("groups by loading day, earliest first", () => {
    const tours = ["2027-01-02", "2026-12-31", "2027-01-02"].map((day, i) => ({
      truck: truck(String(i), day),
      sendungen: [],
    }));
    expect(
      groupByDay(tours).map(([day, list]) => [day, list.length]),
    ).toEqual([
      ["2026-12-31", 1],
      ["2027-01-02", 2],
    ]);
  });

  it("describes the places", () => {
    expect(describePlaces([])).toBe("Noch keine Sendungen");
    expect(describePlaces([row("a"), row("b", { lade_ort: "Linz" })])).toBe(
      "Wien +1 → München",
    );
  });

  it("notices when the shipments changed after saving", () => {
    const saved = {
      date: "2026-12-31",
      fingerprint: getTourFingerprint([sendung("a")]),
    } as SavedRoute;
    expect(getSavedRouteStatus(null, "2026-12-31", [])).toBe("none");
    expect(getSavedRouteStatus(saved, "2026-12-31", [sendung("a")])).toBe("saved");
    expect(getSavedRouteStatus(saved, "2027-01-01", [sendung("a")])).toBe("none");
    expect(
      getSavedRouteStatus(saved, "2026-12-31", [sendung("a"), sendung("b")]),
    ).toBe("outdated");
  });
});

describe("planned route in the dashboard", () => {
  const stop = (type: Stop["type"], address: string) => ({ type, address }) as Stop;
  const leg = (km: number) => ({ distance: km * 1000, duration: km * 60 });
  const saved = {
    date: "2026-12-31",
    stops: [
      stop("start", "4020 Linz, AT"),
      stop("load", "1010 Wien, AT"),
      stop("unload", "80331 München, DE"),
      stop("end", "4020 Linz, AT"),
    ],
    route: {
      distance: 900_000,
      duration: 54_000,
      legs: [leg(200), leg(450), leg(250)],
      geometry: [],
      roads: [],
    },
    costs: { pricePerKm: "1,20", fixedCosts: "", toll: "100" },
  } as unknown as SavedRoute;

  it("shows the planned order and marks empty legs", () => {
    const route = toTruckRoute(saved);
    expect(route.legs.map((l) => [l.from, l.to, l.isDeadhead])).toEqual([
      ["4020 Linz", "1010 Wien", true],
      ["1010 Wien", "80331 München", false],
      ["80331 München", "4020 Linz", true],
    ]);
    expect(route.deadheadKm).toBe(450);
    expect(route.totalKm).toBe(900);
  });

  it("uses the typed toll and keeps missing fixed costs open", () => {
    const costs = getPlannedCosts(saved);
    expect(costs.distanceCosts).toBeCloseTo(1080);
    expect(costs).toMatchObject({ toll: 100, fixedCosts: null, total: null });
  });
});
