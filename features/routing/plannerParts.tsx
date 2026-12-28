import { DRIVING_RULES } from "@/lib/routing/config";
import { formatClock, type Schedule } from "@/lib/routing/schedule";
import type { RouteRequestError } from "@/services/osrmService";
import { cn } from "@/utils/cn";
import { formatDecimal } from "@/utils/formatters";
import { StatusMessage } from "./StatusMessage";

/** 403 → "6:43 h" */
export function formatHours(minutes: number): string {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")} h`;
}

/** Departure and arrival like on a ticket, with the way between them. */
export function TripSummary({
  startTime,
  onStartTimeChange,
  arrival,
  km,
  schedule,
  costs,
  isCalculating,
  onShowCosts,
}: {
  startTime: string;
  onStartTimeChange: (time: string) => void;
  /** Minutes since midnight of the start day */
  arrival: number | null;
  km: number | null;
  schedule: Schedule | null;
  /** "812 €" or "offen" */
  costs: string | null;
  isCalculating: boolean;
  onShowCosts: () => void;
}) {
  const days = arrival === null ? 0 : Math.floor(arrival / 1440);
  const left =
    schedule === null
      ? 0
      : DRIVING_RULES.dailyDrivingWarning - schedule.drivingMinutes;
  const empty = isCalculating ? (
    <span className="inline-block h-4 w-12 animate-pulse rounded bg-slate-200 align-middle" />
  ) : (
    "–"
  );
  return (
    <div aria-busy={isCalculating} className="mt-3">
      <div className="flex items-end gap-3 tabular-nums">
        <label className="block text-[11px] text-slate-500">
          Abfahrt
          <input
            type="time"
            value={startTime}
            onChange={(e) => {
              if (e.target.value !== "") onStartTimeChange(e.target.value);
            }}
            className="-ml-1.5 block w-[92px] rounded-md border border-transparent bg-slate-50 px-1.5 text-2xl font-semibold leading-8 text-slate-900 hover:border-slate-300 focus:border-blue-600 focus:outline-none [&::-webkit-calendar-picker-indicator]:hidden"
          />
        </label>
        <div className="mb-1.5 min-w-0 flex-1 text-center text-xs text-slate-600">
          <span className="font-medium text-slate-900">
            {km === null ? empty : `${formatDecimal(km, 0)} km`}
          </span>
          <span aria-hidden className="my-1 flex items-center">
            <span className="h-1.5 w-1.5 rounded-full border border-slate-400" />
            <span className="h-px flex-1 bg-slate-300" />
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
          </span>
          {schedule === null ? empty : `${formatHours(schedule.drivingMinutes)} Lenkzeit`}
        </div>
        <div className="text-right text-[11px] text-slate-500">
          Ankunft
          {days > 0 && (
            <span className="ml-1 font-semibold text-slate-900">
              +{days} {days === 1 ? "Tag" : "Tage"}
            </span>
          )}
          <span className="block text-2xl font-semibold leading-8 text-slate-900">
            {arrival === null ? empty : formatClock(arrival % 1440)}
          </span>
        </div>
      </div>
      {schedule !== null && (
        <p className="mt-2 flex items-center justify-between gap-3 text-xs tabular-nums">
          <span
            className={cn(
              "font-medium",
              schedule.drivingStatus === "exceeded"
                ? "text-red-700"
                : schedule.drivingStatus === "warning"
                  ? "text-amber-800"
                  : "text-emerald-700",
            )}
          >
            {left >= 0
              ? `Noch ${formatHours(left)} bis 9 Stunden Lenkzeit`
              : `${formatHours(-left)} über 9 Stunden Lenkzeit`}
          </span>
          <button
            type="button"
            onClick={onShowCosts}
            className="text-slate-600 underline-offset-2 hover:text-blue-700 hover:underline"
          >
            Kosten <b className="font-semibold text-slate-900">{costs}</b>
          </button>
        </p>
      )}
    </div>
  );
}

export function ScheduleWarnings({
  schedule,
  lateCount,
}: {
  schedule: Schedule;
  lateCount: number;
}) {
  return (
    <>
      {lateCount > 0 && (
        <StatusMessage
          tone="error"
          title={
            lateCount === 1
              ? "Ein Zeitfenster wird verpasst"
              : `${lateCount} Zeitfenster werden verpasst`
          }
        >
          Starte früher, ändere die Reihenfolge oder passe das Zeitfenster an.
        </StatusMessage>
      )}
      {schedule.drivingStatus === "warning" && (
        <StatusMessage tone="warning" title="Lenkzeit ab 9 Stunden">
          Mehr als 9 Stunden sind nur zweimal pro Woche erlaubt, höchstens 10.
        </StatusMessage>
      )}
      {schedule.drivingStatus === "exceeded" && (
        <StatusMessage tone="error" title="Lenkzeit nicht zulässig">
          Die Tour liegt über 10 Stunden Lenkzeit. Teile sie auf mehrere Tage
          oder Fahrer auf.
        </StatusMessage>
      )}
    </>
  );
}

export function RouteErrorMessage({
  error,
  onRetry,
}: {
  error: RouteRequestError;
  onRetry: () => void;
}) {
  if (error.code === "NoRoute")
    return (
      <StatusMessage tone="error" title="Keine Route gefunden">
        Zwischen den Stopps gibt es keine Straßenverbindung. Prüfe, ob ein Stopp
        am falschen Ort liegt.
      </StatusMessage>
    );
  if (error.code === "NoSegment")
    return (
      <StatusMessage tone="error" title="Ein Stopp liegt an keiner Straße">
        {error.stopIndex === undefined
          ? "Verschiebe den Marker auf der Karte näher an eine Straße."
          : `Verschiebe den Marker von Stopp ${error.stopIndex + 1} auf der Karte näher an eine Straße.`}
      </StatusMessage>
    );
  return (
    <StatusMessage
      tone="error"
      title="Routenserver nicht erreichbar"
      action={{ label: "Erneut berechnen", onClick: onRetry }}
    >
      Deine Stopps bleiben erhalten. Versuche es in einer Minute erneut.
    </StatusMessage>
  );
}
