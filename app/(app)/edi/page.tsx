const integrations = [
  { name: "EDIFACT-Connector", status: "Aktiv", type: "Inbound / Outbound" },
  { name: "ERP-Sync", status: "Konfiguriert", type: "Batch-Export" },
  { name: "Partner-API", status: "Testlauf", type: "Webhook / REST" },
];

export default function EdiPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header>
        <p className="text-sm font-medium text-blue-600">Integrationen</p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          EDI-Anbindung
        </h1>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {integrations.map((item) => (
          <div
            key={item.name}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {item.name}
              </h2>
              <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-700">
                {item.status}
              </span>
            </div>
            <p className="mt-3 text-sm text-slate-600">{item.type}</p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">
          Anbindungseinstellungen
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-sm text-slate-500">Endpoint</p>
            <p className="mt-1 font-medium text-slate-900">
              https://edi.example.com/inbound
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-sm text-slate-500">Protokoll</p>
            <p className="mt-1 font-medium text-slate-900">EDIFACT / AS2</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-sm text-slate-500">letzter Import</p>
            <p className="mt-1 font-medium text-slate-900">Vor 12 Minuten</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-sm text-slate-500">Fehlerquote</p>
            <p className="mt-1 font-medium text-slate-900">1.6 %</p>
          </div>
        </div>
      </section>
    </div>
  );
}
