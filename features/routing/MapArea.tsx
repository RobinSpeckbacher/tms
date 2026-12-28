import dynamic from "next/dynamic";
import { Info } from "lucide-react";
import { PROFILE } from "@/lib/routing/config";

/** MapLibre needs the browser, so it is only loaded there. */
const RoutingMap = dynamic(() => import("./RoutingMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[420px] items-center justify-center bg-slate-100 text-sm text-slate-500">
      Karte wird geladen…
    </div>
  ),
});

type MapProps = React.ComponentProps<typeof RoutingMap>;

/** Map with the notes that belong to it. */
export function MapArea(props: MapProps) {
  const hasToll = props.tollLines.length > 0;
  return (
    <div className="relative min-h-[420px] min-w-0 flex-1">
      <div className="absolute inset-0">
        <RoutingMap {...props} />
      </div>
      <div className="pointer-events-none absolute left-3 right-16 top-3 flex flex-wrap items-start gap-2 text-xs">
        <p className="flex items-start gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-medium text-amber-900 shadow-sm">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          {PROFILE.notice}
        </p>
        {hasToll && (
          <p className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-slate-700 shadow-sm">
            <span className="h-1 w-6 rounded-full border-y border-blue-600 bg-amber-400" />
            Mautpflichtig
          </p>
        )}
      </div>
    </div>
  );
}
