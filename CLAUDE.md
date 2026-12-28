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
- `features/routing/`, `lib/routing/`, `app/api/routing/`, `app/api/geocode/` –
  route planner (MapLibre). Lists the trucks of the dashboard as tours; the URL
  (`/routing?truck=<id>`) is its state. OSRM and Nominatim are public,
  rate-limited servers and only called from the route handlers. The profile is
  for cars, times are limited to 80 km/h (`config.ts`).
  Saved routes live in `localStorage` (`savedRoute.ts`), the truck details of the
  dashboard calculate with them. Toll rates are in `tollTariffs.ts` with their
  source; the assistant's toll knowledge is generated from the same file.
  Hints come from `useRouteInsights.ts`: driving bans, ROLA trains and terminals
  are hand-kept data with source and date in `drivingBans.ts`/`intermodal.ts`
  (ROLA timetable valid until 11.12.2027); traffic, weather and suggestions are
  live. The played tour runs outside of React (`tripClock.ts`), nothing may
  render per frame.
  Optional: `OSRM_URL`, `NOMINATIM_URL`, `NOMINATIM_USER_AGENT`, `PHOTON_URL`,
  `NEXT_PUBLIC_MAP_STYLE_URL`.
- `services/` – browser clients of those route handlers, CMR PDF generation.
- `lib/` – pure logic (recurrence, shipments from templates) and Supabase clients.
- `lib/ai/`, `components/ai/`, `app/api/ai/` – chat assistant (Vercel AI SDK 7,
  OpenAI). Its docs ship in `node_modules/ai/docs`; read them, the API changed a
  lot between versions. The tools in `lib/ai/tools.ts` only read. Shipments are
  created solely by the user confirming the draft card (`AuftragCard`).
  Needs `OPENAI_API_KEY`; `OPENAI_CHAT_MODEL` is optional.
- `features/knowledge/` – upload page for the documents the assistant searches.
- `lib/ai/standard/` – customs knowledge that comes with the app. Stored without a
  tenant on first use, readable by all. Edit the text and it is replaced.
- `features/admin/` – "Verwaltung" for tenant admins.
- `data/` – SQL migrations, applied by hand in the Supabase SQL editor.
  Incomplete: trucks, templates, companies and relations are not in the repo.
- `docs/` – separate Docusaurus site with its own `package.json`.

## Tenants and departments

Tenant → department (Abteilung) → users with `READ` or `WRITE` per department.
Tenant admins may do everything in their tenant.

- The database enforces this (`data/005_multi_tenant.sql`): RLS filters, guard
  triggers answer forbidden changes with 42501, which the API returns as 403.
  A new business table needs `tenant_id`, `department_id`, the policies and
  `trg_guard`.
- Client: `useDepartment()` gives the selected scope. Hide mutations unless
  `canWrite`, disable creation while `createBlockedReason` is set. Queries filter
  by `departmentIds` and carry it in the query key; inserts set
  `department_id: getTargetDepartment()`.
- Server: `loadAccess()` in pages, `authorize(allow)` in route handlers.
  Queries through `createAdminClient()` must filter by `tenant_id` themselves.
- The department of a record cannot be changed. Companies (`unternehmen`) are
  shared by the whole tenant.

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
- Query keys start with the table name (`["sendungen", departmentIds]`); mutations invalidate every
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
