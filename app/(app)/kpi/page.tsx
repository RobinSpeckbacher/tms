const metrics = [
  { label: "Umsatz", value: "€ 148.600", delta: "+12.4%" },
  { label: "Auslieferungen", value: "148", delta: "+8.9%" },
  { label: "On-Time Rate", value: "96.2%", delta: "+2.1%" },
  { label: "Avg. Laufzeit", value: "4.8h", delta: "-0.6h" },
  { label: "Kosten / Route", value: "€ 860", delta: "-4.2%" },
  { label: "Leerkilometer", value: "12%", delta: "-1.8%" },
];

const filters = [
  "Letzte 7 Tage",
  "Monat",
  "Quartal",
  "Jahr",
  "Region",
  "Fahrer",
];

export default function KpiPage() {
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-sm font-medium text-blue-600">Analytics</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            KPI Tool
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filters.map((filter) => (
            <button
              key={filter}
              type="button"
              className={
                filter === "Letzte 7 Tage"
                  ? "rounded-full bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm"
                  : "rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
              }
            >
              {filter}
            </button>
          ))}
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-slate-500">{metric.label}</p>
            <div className="mt-3 flex items-end justify-between gap-3">
              <p className="text-2xl font-bold text-slate-900">
                {metric.value}
              </p>
              <span className="rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-medium text-emerald-700">
                {metric.delta}
              </span>
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-6 2xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              Umsatzverlauf
            </h2>
            <span className="text-sm text-slate-500">Jan–Sep 2026</span>
          </div>
          <div className="flex h-72 items-center justify-center rounded-2xl bg-[linear-gradient(180deg,_#f8fbff_0%,_#eef4ff_100%)] text-sm text-slate-500">
            Chart / Trendlinie / Performance Diagramm
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">
              Top Kennzahlen
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-600">
              <li className="flex items-center justify-between">
                <span>Fahrereffizienz</span>
                <strong className="text-slate-900">94 %</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>EDI-Fehlerquote</span>
                <strong className="text-slate-900">1.6 %</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Frachtvolumen</span>
                <strong className="text-slate-900">18.4k kg</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>Retouren</span>
                <strong className="text-slate-900">3.1 %</strong>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">Regionen</h2>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between">
                <span>Wien</span>
                <strong className="text-slate-900">42 %</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Steiermark</span>
                <strong className="text-slate-900">26 %</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Tirol</span>
                <strong className="text-slate-900">18 %</strong>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
