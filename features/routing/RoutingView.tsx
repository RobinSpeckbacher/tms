"use client";

import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { useSearchParams } from "next/navigation";
import { useDepartment } from "@/components/providers/DepartmentProvider";
import { useSendungen } from "@/hooks/useSendungen";
import { useTrucks } from "@/hooks/useTrucks";
import { useTruckSendungen } from "@/hooks/useTruckSendungen";
import { buildTours } from "@/lib/routing/tours";
import { StatusMessage } from "./StatusMessage";
import { TourList } from "./TourList";
import { TourPlanner } from "./TourPlanner";

const isDate = (value: string | null): value is string =>
  value !== null &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value));

/** Without a server round trip, so that tours open at once. */
const goTo = (query: string) =>
  window.history.pushState(null, "", `/routing${query}`);

/**
 * `/routing` lists the tours, `?truck=<id>&date=2026-12-31` opens the one of a
 * truck, `?free=1` a route without truck. Trucks, shipments and assignments
 * are the same data as in the dashboard.
 */
export function RoutingView() {
  const { access, scope } = useDepartment();
  const params = useSearchParams();
  const trucks = useTrucks();
  const sendungen = useSendungen();
  const assignments = useTruckSendungen();
  const queries = [trucks, sendungen, assignments];

  const [freeDate, setFreeDate] = useState(() => dayjs().format("YYYY-MM-DD"));
  /** Changes when the tour is to be built again from the shipments. */
  const [rebuilt, setRebuilt] = useState({ truckId: "", count: 0 });

  const tours = useMemo(
    () =>
      buildTours(trucks.data ?? [], sendungen.data ?? [], assignments.data ?? []),
    [trucks.data, sendungen.data, assignments.data],
  );

  if (queries.some((q) => q.isError))
    return (
      <StatusMessage
        tone="error"
        title="LKWs und Sendungen konnten nicht geladen werden"
        action={{
          label: "Erneut laden",
          onClick: () => queries.forEach((q) => void q.refetch()),
        }}
      />
    );
  if (queries.some((q) => q.isPending))
    return <p className="text-sm text-slate-500">Touren werden geladen…</p>;

  const truckId = params.get("truck");
  const handleBack = () => {
    setRebuilt({ truckId: "", count: 0 });
    goTo("");
  };

  if (params.has("free"))
    return (
      <TourPlanner
        key="free"
        tenantId={access.tenant.id}
        tour={null}
        date={freeDate}
        onDateChange={setFreeDate}
        ignoreSaved
        openSendungen={[]}
        onRebuild={() => undefined}
        onBack={handleBack}
      />
    );
  if (truckId === null)
    return (
      <TourList
        tenantId={access.tenant.id}
        tours={tours}
        onOpen={(id) => goTo(`?truck=${id}`)}
        onOpenFree={() => goTo("?free=1")}
      />
    );

  const tour = tours.find(({ truck }) => truck.id === truckId);
  if (tour === undefined)
    return (
      <StatusMessage
        tone="warning"
        title="LKW nicht gefunden"
        action={{ label: "Alle Touren zeigen", onClick: handleBack }}
      >
        Er wurde gelöscht oder gehört zu einer anderen Abteilung.
      </StatusMessage>
    );

  const dateParam = params.get("date");
  const date = isDate(dateParam) ? dateParam : tour.truck.ladedatum;
  const rebuildCount = rebuilt.truckId === truckId ? rebuilt.count : 0;
  return (
    <TourPlanner
      key={`${scope}|${truckId}|${date}|${rebuildCount}`}
      tenantId={access.tenant.id}
      tour={tour}
      date={date}
      ignoreSaved={rebuildCount > 0}
      openSendungen={(sendungen.data ?? []).filter(
        (s) =>
          s.status === "offen" && s.department_id === tour.truck.department_id,
      )}
      onRebuild={() => setRebuilt({ truckId, count: rebuildCount + 1 })}
      onBack={handleBack}
    />
  );
}
