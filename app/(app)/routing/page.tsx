export default function RoutingPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-1 flex-col gap-6 px-1">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-blue-600">Operations</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Routing Map
          </h1>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 shadow-sm">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          12 aktive Routen
        </div>
      </header>

      <div className="grid flex-1 gap-6 xl:grid-cols-[minmax(0,1.8fr)_minmax(320px,0.7fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xl shadow-slate-200/60">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white/80 px-5 py-4 backdrop-blur-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                Live Route Overview
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-900">
                Wien → Linz → Graz
              </h2>
            </div>
            <div className="flex gap-2 text-xs">
              <span className="rounded-full bg-blue-100 px-2.5 py-1 font-medium text-blue-700">
                224 km
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-medium text-emerald-700">
                3h 15m
              </span>
            </div>
          </div>

          <div className="flex h-[calc(100vh-260px)] min-h-[560px] items-center justify-center bg-[radial-gradient(circle_at_center,_#f8fbff,_#eef4ff_42%,_#e7eefb_100%)] text-sm text-slate-500">
            <div className="flex h-[92%] w-[96%] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white/40 shadow-inner">
              <div className="mb-4 h-16 w-16 rounded-full bg-blue-100 p-4 text-blue-600">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-full w-full"
                  aria-hidden="true"
                >
                  <path
                    d="M9 18V8.6A2.6 2.6 0 0 1 11.6 6h6.8A2.6 2.6 0 0 1 21 8.6v6.8A2.6 2.6 0 0 1 18.4 18H11l-4 4v-4H9Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M3 9h5m-5 4h5M7 5v8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <p className="text-lg font-medium text-slate-700">
                Kartenansicht / Route / OSRM-Overlay
              </p>
              <p className="mt-2 text-slate-500">
                Große visuelle Route mit interaktiver Legende und
                Fahrzeugmarkierungen
              </p>
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Route</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="flex items-center justify-between">
                <span>Start</span>
                <strong className="text-slate-900">Wien</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Zwischenstopp</span>
                <strong className="text-slate-900">Linz</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Ziel</span>
                <strong className="text-slate-900">Graz</strong>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Status</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="flex items-center justify-between">
                <span>Fahrzeug</span>
                <strong className="text-slate-900">TR-104</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Routenfolge</span>
                <strong className="text-emerald-600">stabil</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Verzögerung</span>
                <strong className="text-slate-900">0 %</strong>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Legende</h2>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-blue-500" /> Route
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-emerald-500" />{" "}
                Fahrzeug aktiv
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-amber-500" /> Verzug
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
