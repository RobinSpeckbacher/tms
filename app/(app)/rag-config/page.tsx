const SAMPLE_DOCS = [
  {
    id: "adr-1",
    title: "ADR Leitfaden",
    type: "ADR",
    updatedAt: "2026-09-22",
    status: "Aktiv",
  },
  {
    id: "zoll-1",
    title: "Zoll- und EUST-Prüfhinweise",
    type: "ZOLL",
    updatedAt: "2026-09-22",
    status: "Aktiv",
  },
  {
    id: "sop-1",
    title: "Transport SOP Compliance",
    type: "GENERAL",
    updatedAt: "2026-09-22",
    status: "Entwurf",
  },
];

export default function RagConfigPage() {
  return (
    <div className="mx-auto w-full max-w-450 space-y-6">
      <header className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-blue-600">AI Knowledge Base</p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            RAG Configuration
          </h1>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          Datei hochladen
        </button>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Dokumente</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {SAMPLE_DOCS.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Aktive Quellen</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">2</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Letzte Indexierung</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">Heute</p>
        </div>
      </section>

      <section className="rounded-2xl border border-dashed border-slate-300 bg-linear-to-br from-slate-50 to-blue-50 p-8 shadow-sm">
        <div className="flex flex-col items-center justify-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-blue-600">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-8 w-8"
              aria-hidden="true"
            >
              <path
                d="M12 16V4m0 0 4 4m-4-4-4 4M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <p className="text-lg font-semibold text-slate-900">
              Dateien hier ablegen
            </p>
            <p className="mt-1 text-sm text-slate-600">
              PDF, TXT, CSV, JSON oder XML für die Dokumentenbasis des
              Compliance-Chatbots
            </p>
          </div>
          <button
            type="button"
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
          >
            Datei auswählen
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Wissensdokumente
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            3 Einträge
          </span>
        </div>

        <div className="overflow-hidden">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-5 py-3 font-medium">Titel</th>
                <th className="px-5 py-3 font-medium">Typ</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Aktualisiert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {SAMPLE_DOCS.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4 font-medium text-slate-900">
                    {doc.title}
                  </td>
                  <td className="px-5 py-4 text-slate-600">{doc.type}</td>
                  <td className="px-5 py-4">
                    <span
                      className={
                        doc.status === "Aktiv"
                          ? "rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-700"
                          : "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700"
                      }
                    >
                      {doc.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-slate-600">{doc.updatedAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
