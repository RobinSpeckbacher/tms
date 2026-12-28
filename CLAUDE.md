# TMS – Transportmanagementsystem

Next.js 16 (App Router), React 19, TypeScript, Clerk (auth), Supabase (Postgres
and storage), TanStack Query, MUI Joy + Tailwind 4. UI text is German.

## Commands

- `npm run dev` / `npm run build`
- `npx tsc --noEmit`, `npm run lint`, `npm test`

## Structure

- `app/` – routes. `(auth)` holds the custom Clerk sign-in/sign-up flows, `(app)`
  the signed-in area. `proxy.ts` is the auth gate (Next 16's name for middleware;
  do not rename it to `middleware.ts`).
- `features/dashboard/` – the actual application. `DashboardView.tsx` loads the
  data and owns all dialogs and slide-overs.
- `hooks/` – React Query hooks, one file per table. They call Supabase directly
  from the browser. Row types (`Truck`, `SendungRow`, `VorlageRow`) live here.
- `services/` – OSRM routing, Nominatim geocoding, distance, CMR PDF generation.
  OSRM and Nominatim are public, rate-limited servers.
- `lib/` – pure logic (recurrence, shipments from templates) and Supabase clients.
- `lib/ai/`, `components/ai/`, `app/api/ai/` – chat assistant (Vercel AI SDK 7,
  OpenAI). Its docs ship in `node_modules/ai/docs`; read them, the API changed a
  lot between versions. The tools in `lib/ai/tools.ts` only read. Shipments are
  created solely by the user confirming the draft card (`AuftragCard`).
  Needs `OPENAI_API_KEY`; `OPENAI_CHAT_MODEL` is optional.
- `features/knowledge/` – upload page for the documents the assistant searches.
- `data/` – SQL migrations, applied by hand in the Supabase SQL editor.
  Incomplete: trucks, templates, companies and relations are not in the repo.
- `docs/` – separate Docusaurus site with its own `package.json`.

## Domain terms

| German | Meaning |
|---|---|
| Sendung | shipment |
| LKW / Fahrzeug | truck |
| Vorlage | template for recurring shipments or trucks |
| Zuweisung (`truck_sendungen`) | shipment-to-truck assignment |
| Frächter | carrier |
| Unternehmen | company (customer or carrier) |
| Relation | transport lane |
| Versandnetz | planning board |
| Lade-/Entlade- | loading/unloading |

## Conventions

- Get Supabase clients in hooks through `useSupabase()` from `hooks/useSupabase.ts`.
- Query keys are the table name (`["sendungen"]`); mutations invalidate every
  table they touch.
- Always check `error` on Supabase calls; do not swallow it.
- `createAdminClient()` bypasses row level security. Use it only on the server
  and only when the caller has been authorised.
- Reuse `utils/formatters.ts` before writing another formatter.
- New RLS policies must be restricted to `authenticated`, never plain
  `USING (true)`. The existing policies in `data/` still need this fix.

## Git

Do not commit to `master`. Use `feature/`, `fix/` or `chore/` branches and
merge through a pull request.
