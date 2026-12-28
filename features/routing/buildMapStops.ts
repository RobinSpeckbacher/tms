import type { SendungRow } from "@/hooks/useSendungen";
import type { LoadState } from "@/lib/routing/load";
import { formatClock, type Schedule } from "@/lib/routing/schedule";
import { getRole } from "@/lib/routing/stops";
import { STOP_TYPE_LABELS, type Stop, type WeatherAt } from "@/lib/routing/types";
import { describeWeather } from "@/lib/routing/weatherText";
import { formatDecimal, formatMinutes, formatWeight } from "@/utils/formatters";
import type { MapStop } from "./StopPin";

const join = (parts: (string | number | null | undefined)[], separator = " ") =>
  parts.filter((part) => part != null && part !== "").join(separator);

/** "12,4 t, 8 ldm"; "" if nothing is known */
const describeLoad = ({ kg, ldm }: LoadState) =>
  join(
    [
      kg > 0 && formatWeight(kg).replace(".", ","),
      ldm > 0 && `${formatDecimal(ldm, ldm % 1 === 0 ? 0 : 1)} ldm`,
    ].map((part) => part || null),
    ", ",
  );

/** The stops with everything the map shows about them. */
export function buildMapStops({
  stops,
  schedule,
  sendungen,
  loads,
  weather,
  getDayLabel,
}: {
  stops: Stop[];
  schedule: Schedule | null;
  sendungen: SendungRow[];
  /** null for a route without a truck */
  loads: LoadState[] | null;
  weather: (WeatherAt | null)[] | null;
  getDayLabel: (day: number) => string;
}): MapStop[] {
  return stops.flatMap((stop, i): MapStop[] => {
    if (stop.coord === null) return [];
    const entry = schedule?.entries[i];
    const sendung = sendungen.find((s) => s.id === stop.sendungId);
    const load = loads?.[i];
    const forecast = weather?.[i];
    const isLast = i === stops.length - 1;
    return [
      {
        id: stop.id,
        number: i + 1,
        type: stop.type,
        role: getRole(stops, i),
        coord: stop.coord,
        card: {
          address: stop.address,
          typeLabel: STOP_TYPE_LABELS[stop.type],
          time:
            entry === undefined
              ? null
              : i === 0
                ? `Abfahrt ${formatClock(entry.departure)}`
                : isLast || stop.type === "end" || entry.departure === entry.arrival
                  ? `Ankunft ${formatClock(entry.arrival)}`
                  : `Ankunft ${formatClock(entry.arrival)}, weiter ${formatClock(entry.departure)}`,
          window:
            stop.windowFrom === "" && stop.windowTo === ""
              ? null
              : join([
                  "Zeitfenster",
                  stop.day > 0 ? getDayLabel(stop.day) : null,
                  stop.windowFrom && `ab ${stop.windowFrom}`,
                  stop.windowTo && `bis ${stop.windowTo}`,
                  "Uhr",
                ]),
          late:
            entry !== undefined && entry.lateMinutes > 0
              ? `${formatMinutes(entry.lateMinutes)} zu spät`
              : null,
          isApproximate: stop.isApproximate,
          shipment:
            stop.sendungId === null
              ? null
              : {
                  reference: stop.sendungRef ?? "",
                  customer: sendung?.kunde?.name ?? null,
                  goods:
                    sendung === undefined
                      ? null
                      : join(
                          [
                            sendung.anzahl === null
                              ? null
                              : join([sendung.anzahl, sendung.packungseinheit ?? "Stück"]),
                            sendung.gewicht === null
                              ? null
                              : formatWeight(sendung.gewicht).replace(".", ","),
                            sendung.lademeter === null
                              ? null
                              : `${String(sendung.lademeter).replace(".", ",")} ldm`,
                          ],
                          ", ",
                        ) || null,
                  counterpart:
                    sendung === undefined
                      ? ""
                      : stop.type === "load"
                        ? join(["Geht nach", sendung.entlade_plz, sendung.entlade_ort])
                        : join(["Kommt aus", sendung.lade_plz, sendung.lade_ort]),
                },
          load:
            load === undefined || isLast
              ? null
              : load.count === 0
                ? "Danach fährt der LKW leer"
                : `Danach an Bord: ${join(
                    [
                      load.count === 1 ? "1 Sendung" : `${load.count} Sendungen`,
                      describeLoad(load),
                    ],
                    ", ",
                  )}`,
          weather: forecast == null ? null : describeWeather(forecast),
        },
      },
    ];
  });
}
