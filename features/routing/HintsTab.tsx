import { createElement, useState } from "react";
import {
  Ban,
  Check,
  ChevronDown,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Coffee,
  Construction,
  MapPin,
  Sun,
  TrainFront,
  TriangleAlert,
  Truck,
} from "lucide-react";
import { PROFILE } from "@/lib/routing/config";
import type { BanConflict, DrivingBan } from "@/lib/routing/drivingBans";
import { ROLA_URL, type RolaOption } from "@/lib/routing/intermodal";
import { formatClock } from "@/lib/routing/schedule";
import type { Coord, Stop, TrafficEvent, WeatherAt } from "@/lib/routing/types";
import { describeWeather, isRoughWeather } from "@/lib/routing/weatherText";
import { cn } from "@/utils/cn";
import { formatDecimal, formatEuro, formatMinutes } from "@/utils/formatters";
import { BreakPicker } from "./BreakPicker";
import type { BreakActions } from "./LegRow";
import { isAlert, isTooNarrow, type RouteInsights } from "./useRouteInsights";

const COUNTRY = { AT: "Österreich", DE: "Deutschland" };
const km = (value: number) => `${formatDecimal(value, 0)} km`;

const formatDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });

type Tone = "bad" | "warn" | "ok" | "tip" | "none";
const RANK: Record<Tone, number> = { bad: 0, warn: 1, tip: 2, none: 3, ok: 4 };

interface Check {
  id: string;
  title: string;
  /** The answer in one line, readable without opening the card. */
  summary: string;
  tone: Tone;
  icon: typeof Ban;
  content: React.ReactNode;
}

/** What to know about the route before the truck leaves, problems first. */
export function HintsTab({
  insights,
  stops,
  isCalculating,
  isToday,
  pricePerKm,
  breakActions,
  onFocus,
  onSelectRoute,
}: {
  insights: RouteInsights;
  stops: Stop[];
  isCalculating: boolean;
  isToday: boolean;
  pricePerKm: number | null;
  breakActions: BreakActions;
  onFocus: (coord: Coord) => void;
  onSelectRoute: (index: number) => void;
}) {
  /** Cards the user opened or closed; the others open by themselves. */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  if (insights.plan === null)
    return (
      <p className="text-sm text-slate-500">
        {isCalculating
          ? "Route wird berechnet…"
          : "Sobald eine Route steht, prüft das TMS hier Fahrverbote, Verkehr, Pausen, Bahnverbindungen und Wetter."}
      </p>
    );

  const checks = [
    getBanCheck(insights),
    getTrafficCheck(insights, isToday, onFocus),
    getBreakCheck(insights, breakActions),
    getRailCheck(insights, pricePerKm, onFocus, onSelectRoute),
    getWeatherCheck(insights, stops, onFocus),
  ].sort((a, b) => RANK[a.tone] - RANK[b.tone]);
  const open = checks.filter(({ tone }) => tone === "bad" || tone === "warn").length;

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white",
            open === 0 ? "bg-emerald-600" : "bg-amber-600",
          )}
        >
          {open === 0 ? (
            <Check className="h-5 w-5" />
          ) : (
            <TriangleAlert className="h-5 w-5" />
          )}
        </span>
        <div>
          <h2 className="text-base font-semibold leading-tight text-slate-900">
            {open === 0
              ? "Nichts Auffälliges"
              : open === 1
                ? "Ein Thema braucht dich"
                : `${open} Themen brauchen dich`}
          </h2>
          <p className="text-xs text-slate-500">Fünf Prüfungen für diese Route</p>
        </div>
      </div>
      <div className="space-y-2">
        {checks.map((check) => (
          <CheckCard
            key={check.id}
            check={check}
            isOpen={toggled[check.id] ?? (check.tone === "bad" || check.tone === "warn")}
            onToggle={(isOpen) =>
              setToggled((prev) => ({ ...prev, [check.id]: isOpen }))
            }
          />
        ))}
      </div>
      <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
        {PROFILE.notice} Alle Hinweise sind Planungshilfen, keine rechtliche
        Prüfung.
      </p>
    </div>
  );
}

/* ── Card ────────────────────────────────────────────────────────── */

const TONES: Record<Tone, { tile: string; summary: string; label: string }> = {
  bad: { tile: "bg-red-100 text-red-700", summary: "font-medium text-red-700", label: "Problem" },
  warn: { tile: "bg-amber-100 text-amber-800", summary: "font-medium text-amber-800", label: "Achtung" },
  ok: { tile: "bg-emerald-50 text-emerald-700", summary: "text-slate-500", label: "In Ordnung" },
  tip: { tile: "bg-violet-100 text-violet-800", summary: "font-medium text-violet-800", label: "Tipp" },
  none: { tile: "bg-slate-100 text-slate-600", summary: "text-slate-500", label: "" },
};

function CheckCard({
  check: { id, title, summary, tone, icon: Icon, content },
  isOpen,
  onToggle,
}: {
  check: Check;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
}) {
  const style = TONES[tone];
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <h3>
        <button
          type="button"
          onClick={() => onToggle(!isOpen)}
          aria-expanded={isOpen}
          aria-controls={`check-${id}`}
          className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
              style.tile,
            )}
          >
            <Icon className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-900">
              {title}
              <span className="sr-only">, {style.label}</span>
            </span>
            <span
              className={cn("block text-xs", !isOpen && "truncate", style.summary)}
            >
              {summary}
            </span>
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-slate-400 transition-transform",
              isOpen && "rotate-180",
            )}
          />
        </button>
      </h3>
      {isOpen && (
        <div
          id={`check-${id}`}
          className="space-y-3 border-t border-slate-100 p-3 text-xs leading-relaxed text-slate-600"
        >
          {content}
        </div>
      )}
    </section>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[11px] text-slate-500">{children}</p>
);

const ExternalLink = ({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className="font-medium text-blue-700 underline underline-offset-2"
  >
    {children}
  </a>
);

/** A row that shows its place on the map. */
function PlaceRow({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Auf der Karte zeigen"
      className="group -mx-1.5 flex w-[calc(100%+0.75rem)] items-start gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-slate-50"
    >
      <span className="min-w-0 flex-1">{children}</span>
      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-blue-700" />
    </button>
  );
}

/* ── Driving bans ────────────────────────────────────────────────── */

const inDay = (minutes: number) => (minutes === 1440 ? "24" : formatClock(minutes));
const describeBan = ({ country, day, from, reason }: DrivingBan) =>
  `${COUNTRY[country]}, ${formatDay(day)} ab ${inDay(from)} Uhr (${reason})`;

function getBanCheck({ plan }: RouteInsights): Check {
  const { bans, countries, nextBan, nightMinutes, usesBrenner } = plan!;
  const isAbroad = countries?.some(({ country }) => country === "other") ?? false;
  const nationwide = bans.filter((ban) => ban.limitedTo === undefined);
  return {
    id: "bans",
    title: "Fahrverbote",
    icon: Ban,
    tone:
      nationwide.length > 0
        ? "bad"
        : bans.length > 0 || nightMinutes > 0
          ? "warn"
          : countries === null
            ? "none"
            : "ok",
    summary:
      bans.length > 0
        ? bans.length === 1
          ? `${bans[0].reason} in ${COUNTRY[bans[0].country]}`
          : `${bans.length} Verbote während der Fahrt`
        : nightMinutes > 0
          ? `${formatMinutes(nightMinutes)} Nachtfahrt in Österreich`
          : countries === null
            ? "Nach der nächsten Berechnung verfügbar"
            : "Keines während der Fahrt",
    content: (
      <>
        {bans.map((ban) => (
          <BanBar key={`${ban.country}${ban.day}${ban.reason}`} ban={ban} />
        ))}
        {nightMinutes > 0 && (
          <p>
            <b className="font-semibold text-slate-900">Nachts in Österreich:</b>{" "}
            zwischen 22 und 5 Uhr nur mit lärmarmem LKW und höchstens 60 km/h.
          </p>
        )}
        {nextBan !== null && (
          <p>
            <b className="font-semibold text-slate-900">Nach der Ankunft:</b> nächstes
            Verbot {describeBan(nextBan)}.
          </p>
        )}
        {usesBrenner && (
          <p>
            <b className="font-semibold text-slate-900">A13 Luegbrücke:</b> an
            einzelnen Tagen gelten eigene Fahrverbote.{" "}
            <ExternalLink href="https://www.asfinag.at">
              Termine bei der ASFINAG
            </ExternalLink>
          </p>
        )}
        <Note>
          Für LKW über 7,5 t in Österreich und Deutschland, ohne Ausnahmen.
          {isAbroad && " Die weiteren Länder der Route sind nicht geprüft."}
        </Note>
      </>
    ),
  };
}

/** The day of a ban with the hours the truck would be driving in it. */
function BanBar({ ban }: { ban: BanConflict }) {
  const midnight = Math.floor(ban.drivingFrom / 1440) * 1440;
  const percent = (minutes: number) => `${(minutes / 1440) * 100}%`;
  return (
    <div>
      <p className="font-semibold text-slate-900">
        {COUNTRY[ban.country]}: {ban.reason}, {formatDay(ban.day)}
      </p>
      <div className="relative mt-1.5 h-4 rounded bg-slate-100">
        <span
          className="absolute inset-y-0 rounded bg-red-200"
          style={{ left: percent(ban.from), width: percent(ban.to - ban.from) }}
        />
        <span
          className="absolute inset-y-1 min-w-1 rounded-full bg-red-600"
          style={{
            left: percent(ban.drivingFrom - midnight),
            width: percent(ban.drivingTo - ban.drivingFrom),
          }}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-slate-500">
        {["0", "6", "12", "18", "24 Uhr"].map((hour) => (
          <span key={hour}>{hour}</span>
        ))}
      </div>
      <p className="mt-1">
        Verbot {inDay(ban.from)} bis {inDay(ban.to)} Uhr. Der LKW fährt dort{" "}
        <b className="font-semibold text-red-700">
          {formatClock(ban.drivingFrom - midnight)} bis{" "}
          {formatClock(ban.drivingTo - midnight)}
        </b>
        .{ban.limitedTo !== undefined && ` Gilt nur für: ${ban.limitedTo}.`}
      </p>
    </div>
  );
}

/* ── Traffic ─────────────────────────────────────────────────────── */

function getTrafficCheck(
  insights: RouteInsights,
  isToday: boolean,
  onFocus: (coord: Coord) => void,
): Check {
  const { traffic, hasTrafficFailed } = insights;
  const isInGermany =
    insights.plan!.countries?.some(({ country }) => country === "DE") ?? true;
  const alerts = (traffic ?? []).filter(isAlert);
  const others = (traffic ?? []).filter((event) => !isAlert(event));
  const delay = alerts.reduce((sum, event) => sum + event.delayMinutes, 0);
  const isBad = alerts.some((event) => event.kind === "closure" || isTooNarrow(event));
  return {
    id: "traffic",
    title: "Verkehr",
    icon: Construction,
    tone: isBad
      ? "bad"
      : alerts.length > 0
        ? "warn"
        : traffic === null || !isInGermany
          ? "none"
          : "ok",
    summary: hasTrafficFailed
      ? "Verkehrsdaten nicht erreichbar"
      : traffic === null
        ? "Wird geladen…"
        : !isInGermany
          ? "Keine Live-Daten für diese Route"
          : alerts.length === 0
            ? "Freie Fahrt auf den deutschen Autobahnen"
            : `${alerts.length === 1 ? "Eine Störung" : `${alerts.length} Störungen`}${delay > 0 ? `, ${formatMinutes(delay)} länger` : ""}`,
    content: (
      <>
        {hasTrafficFailed && (
          <button
            type="button"
            onClick={insights.retryTraffic}
            className="font-medium text-blue-700 underline underline-offset-2"
          >
            Erneut laden
          </button>
        )}
        {alerts.length > 0 && (
          <div>
            {alerts.map((event) => (
              <TrafficRow key={event.id} event={event} onFocus={onFocus} />
            ))}
          </div>
        )}
        {others.length > 0 && (
          <details>
            <summary className="cursor-pointer font-medium text-slate-700">
              {others.length === 1
                ? "Eine Meldung ohne Verzögerung"
                : `${others.length} Meldungen ohne Verzögerung`}
            </summary>
            <div className="mt-1">
              {others.map((event) => (
                <TrafficRow key={event.id} event={event} onFocus={onFocus} />
              ))}
            </div>
          </details>
        )}
        <Note>
          Live-Daten der Autobahn GmbH, nur für deutsche Autobahnen.
          {isInGermany && !isToday && " Stand jetzt, nicht am Tag der Tour."}
          {insights.isTrafficIncomplete && " Ein Teil der Daten fehlt gerade."}
        </Note>
      </>
    ),
  };
}

function TrafficRow({
  event,
  onFocus,
}: {
  event: TrafficEvent;
  onFocus: (coord: Coord) => void;
}) {
  const isNarrow = isTooNarrow(event);
  return (
    <PlaceRow onClick={() => onFocus(event.position)}>
      <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1 font-semibold text-slate-900">
          {event.title}
        </span>
        {event.delayMinutes > 0 && (
          <span className="shrink-0 rounded bg-red-100 px-1.5 font-semibold tabular-nums text-red-800">
            +{formatMinutes(event.delayMinutes)}
          </span>
        )}
      </span>
      <span className="line-clamp-2">
        {[
          `Bei km ${formatDecimal(event.km, 0)}`,
          event.maxWidth !== null &&
            `${formatDecimal(event.maxWidth)} m breit${isNarrow ? ", zu schmal für LKW" : ""}`,
          event.detail,
        ]
          .filter(Boolean)
          .join(", ")}
      </span>
    </PlaceRow>
  );
}

/* ── Breaks ──────────────────────────────────────────────────────── */

function getBreakCheck({ breaks }: RouteInsights, actions: BreakActions): Check {
  const due = breaks.filter(({ parking }) => parking === null);
  return {
    id: "breaks",
    title: "Pausen und Parken",
    icon: Coffee,
    tone: due.length > 0 ? "warn" : "ok",
    summary:
      breaks.length === 0
        ? "Keine Lenkpause nötig"
        : due.length === 0
          ? breaks.length === 1
            ? `${formatClock(breaks[0].from)}, ${breaks[0].parking!.name}`
            : `${breaks.length} Pausen geplant`
          : due.length === 1
            ? "Eine Pause ohne Parkplatz"
            : `${due.length} Pausen ohne Parkplatz`,
    content: (
      <>
        {breaks.length === 0 && (
          <p>Die Lenkzeit bleibt unter 4,5 Stunden am Stück.</p>
        )}
        {breaks.map((pause) => (
          <BreakPicker
            key={pause.km}
            pause={pause}
            isLoading={actions.isLoading}
            isOpen={actions.openKm === pause.km}
            onToggle={() => actions.onToggle(pause)}
            onChoose={actions.onChoose}
            onRemove={actions.onRemove}
          />
        ))}
        {breaks.length > 0 && (
          <Note>
            Parkplätze an deutschen und österreichischen Autobahnen in
            Fahrtrichtung. Ob gerade etwas frei ist, zeigen die Daten nicht.
          </Note>
        )}
      </>
    ),
  };
}

/* ── Rail ────────────────────────────────────────────────────────── */

function getRailCheck(
  { plan, rolaElsewhere }: RouteInsights,
  pricePerKm: number | null,
  onFocus: (coord: Coord) => void,
  onSelectRoute: (index: number) => void,
): Check {
  const { rola, combined } = plan!;
  const [best] = rola;
  return {
    id: "rail",
    title: "Auf die Schiene",
    icon: TrainFront,
    tone: rola.length > 0 || rolaElsewhere !== null || combined !== null ? "tip" : "none",
    summary:
      best !== undefined
        ? `RoLa ${best.from}–${best.to}, nächster Zug ${formatClock(best.closing)}`
        : rolaElsewhere !== null
          ? `RoLa ${rolaElsewhere.option.from}–${rolaElsewhere.option.to} an der anderen Route`
          : combined !== null
            ? `${combined.start.name} nach ${combined.end.name}`
            : "Keine passende Verbindung",
    content: (
      <>
        {rola.map((option) => (
          <RolaCompare
            key={`${option.from}${option.to}`}
            option={option}
            pricePerKm={pricePerKm}
            onFocus={() => onFocus(option.fromPosition)}
          />
        ))}
        {rola.length > 0 && (
          <Note>
            Regelzüge und Preise 2027 der Rail Cargo Group, netto für LKW bis
            40,5 t. Bitte vor der Buchung prüfen:{" "}
            <ExternalLink href={ROLA_URL}>Fahrplan und Preise</ExternalLink>
          </Note>
        )}
        {rolaElsewhere !== null && (
          <p>
            Die Rollende Landstraße {rolaElsewhere.option.from}–
            {rolaElsewhere.option.to} liegt an der Route über{" "}
            {km(rolaElsewhere.route.distance / 1000)}.{" "}
            <button
              type="button"
              onClick={() => onSelectRoute(rolaElsewhere.index)}
              className="font-medium text-blue-700 underline underline-offset-2"
            >
              Diese Route wählen
            </button>
          </p>
        )}
        {combined !== null && (
          <PlaceRow onClick={() => onFocus(combined.start.position)}>
            <span className="block font-semibold text-slate-900">
              Container oder Trailer per Bahn
            </span>
            {combined.start.name} ({km(combined.start.accessKm)} vom Start) nach{" "}
            {combined.end.name} ({km(combined.end.accessKm)} vom Ziel).{" "}
            {combined.saving > 0 && (
              <b className="font-semibold text-emerald-700">
                Etwa {formatDecimal(combined.saving * 100, 0)} % weniger
                Treibhausgase.
              </b>
            )}{" "}
            Ob dort ein Zug fährt, muss der Operateur bestätigen.
          </PlaceRow>
        )}
        {rola.length === 0 && rolaElsewhere === null && combined === null && (
          <p>
            Die Route berührt keine Rollende Landstraße und ist für den
            kombinierten Verkehr zu kurz oder zu weit von einem Terminal.
          </p>
        )}
      </>
    ),
  };
}

/** Train and road side by side, as the dispatcher would compare them. */
function RolaCompare({
  option,
  pricePerKm,
  onFocus,
}: {
  option: RolaOption;
  pricePerKm: number | null;
  onFocus: () => void;
}) {
  const { from, to, closing, ready, reachedAt, roadMinutes, roadKm, price } = option;
  const arrival = reachedAt + roadMinutes;
  const row = "grid grid-cols-[1.25rem_1fr_auto] items-center gap-2 py-1.5";
  return (
    <div>
      <PlaceRow onClick={onFocus}>
        <span className="font-semibold text-slate-900">
          Rollende Landstraße {from}–{to}
        </span>
      </PlaceRow>
      <div className="divide-y divide-slate-100 rounded-lg bg-slate-50 px-2.5 tabular-nums">
        <div className={row}>
          <TrainFront className="h-4 w-4 text-violet-700" />
          <span>
            Check-in bis{" "}
            <b className="font-semibold text-slate-900">{formatClock(closing)}</b>
            <br />
            in {to} {formatClock(ready)}
          </span>
          <b className="font-semibold text-slate-900">{formatEuro(price)}</b>
        </div>
        <div className={row}>
          <Truck className="h-4 w-4 text-blue-700" />
          <span>
            {km(roadKm)} Straße
            <br />
            in {to} {formatClock(arrival)}
          </span>
          <b className="text-right font-semibold text-slate-900">
            {pricePerKm === null ? "Preis offen" : formatEuro(roadKm * pricePerKm)}
            <span className="block text-[11px] font-normal text-slate-500">
              ohne Maut
            </span>
          </b>
        </div>
      </div>
      {option.coversBreak && (
        <p className="mt-1">Der Fahrer macht im Zug seine Pause.</p>
      )}
    </div>
  );
}

/* ── Weather ─────────────────────────────────────────────────────── */

const getWeatherIcon = (symbol: string) =>
  /thunder/.test(symbol)
    ? CloudLightning
    : /snow|sleet/.test(symbol)
      ? CloudSnow
      : /rain/.test(symbol)
        ? CloudRain
        : symbol === "fog"
          ? CloudFog
          : symbol === "clearsky"
            ? Sun
            : symbol === "cloudy"
              ? Cloud
              : CloudSun;

function getWeatherCheck(
  { weather, hasWeatherFailed, trip }: RouteInsights,
  stops: Stop[],
  onFocus: (coord: Coord) => void,
): Check {
  const known = (weather ?? []).flatMap((entry, i) =>
    entry === null || stops[i]?.coord == null
      ? []
      : [{ entry, stop: stops[i], coord: stops[i].coord!, index: i }],
  );
  const rough = known.filter(({ entry }) => isRoughWeather(entry));
  // Neighbouring stops in the same town would only repeat themselves.
  const places = known.filter(
    ({ stop }, i) => known[i - 1]?.stop.address !== stop.address,
  );
  const coldest = Math.min(...known.map(({ entry }) => entry.temperature));
  return {
    id: "weather",
    title: "Wetter bei Ankunft",
    icon: rough.length > 0 ? getWeatherIcon(rough[0].entry.symbol) : CloudSun,
    tone: rough.length > 0 ? "warn" : known.length > 0 ? "ok" : "none",
    summary: hasWeatherFailed
      ? "Wetterdaten nicht erreichbar"
      : weather === null
        ? "Wird geladen…"
        : known.length === 0
          ? "Für diese Zeiten gibt es keine Vorhersage"
          : rough.length > 0
            ? `${rough[0].stop.address.split(", ")[0]}: ${describeWeather(rough[0].entry)}`
            : `Unauffällig, ab ${coldest} °C`,
    content:
      known.length === 0 ? (
        <p>Die Vorhersage reicht von jetzt bis etwa 9 Tage voraus.</p>
      ) : (
        <>
          <ul className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
            {places.map(({ entry, stop, coord, index }) => (
              <li key={stop.id} className="shrink-0">
                <WeatherTile
                  entry={entry}
                  place={stop.address.split(", ")[0]}
                  time={
                    trip?.parts.findLast(
                      (part) => part.stopIndex === index && part.kind === "drive",
                    )?.to ?? null
                  }
                  onClick={() => onFocus(coord)}
                />
              </li>
            ))}
          </ul>
          <Note>
            Vorhersage von{" "}
            <ExternalLink href="https://www.met.no/en">MET Norway</ExternalLink>,
            CC BY 4.0
          </Note>
        </>
      ),
  };
}

function WeatherTile({
  entry,
  place,
  time,
  onClick,
}: {
  entry: WeatherAt;
  place: string;
  time: number | null;
  onClick: () => void;
}) {
  const isRough = isRoughWeather(entry);
  return (
    <button
      type="button"
      onClick={onClick}
      title={describeWeather(entry)}
      className={cn(
        "w-[104px] rounded-lg px-2.5 py-2 text-left tabular-nums",
        isRough ? "bg-amber-50 hover:bg-amber-100" : "bg-slate-50 hover:bg-slate-100",
      )}
    >
      <span className="block truncate font-medium text-slate-900">{place}</span>
      <span className="block text-[11px] text-slate-500">
        {time === null ? "Abfahrt" : `${formatClock(time % 1440)} Uhr`}
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-base font-semibold text-slate-900">
        {createElement(getWeatherIcon(entry.symbol), {
          className: cn("h-5 w-5", isRough ? "text-amber-700" : "text-slate-500"),
        })}
        {entry.temperature}°
      </span>
      <span className="block text-[11px] text-slate-600">{entry.windKmh} km/h Wind</span>
      <span className="sr-only">{describeWeather(entry)}</span>
    </button>
  );
}
