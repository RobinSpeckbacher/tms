-- ============================================================
-- TMS: Mandanten, Abteilungen und Berechtigungen
--
-- Tenant → Abteilung → Benutzer (READ/WRITE je Abteilung)
--
-- BEFORE RUNNING
--   1. Create a database backup.
--   2. Clerk must be connected to Supabase (Authentication → Third-party
--      auth), so that requests arrive as role "authenticated" with the Clerk
--      user id in "sub". Without it nobody sees any data afterwards.
--   3. Set the two values below.
--
-- Everything runs in one transaction: if a step fails, nothing changes.
-- Safe to run more than once. The last result lists anything left to review.
-- Replaced policies and functions are kept in private.backup_005.
-- ============================================================

BEGIN;

-- ▼▼▼ CONFIGURE ▼▼▼
-- Company that takes over all existing data, and its first administrator.
SELECT set_config('tms.tenant_name', 'Meine Spedition', true),
       set_config('tms.admin_email', 'ADMIN@EXAMPLE.COM', true);
-- ▲▲▲ CONFIGURE ▲▲▲

DO $$
BEGIN
  IF current_setting('tms.admin_email') = 'ADMIN@EXAMPLE.COM' THEN
    RAISE EXCEPTION 'Bitte oben tms.admin_email und tms.tenant_name eintragen.';
  END IF;
END $$;

-- Not reachable through the API; holds helpers and the backup.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;


-- ── 1. Tenants, departments, users ───────────────────────────
CREATE TABLE IF NOT EXISTS public.tenants (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (btrim(name) <> ''),
  adresse     TEXT,
  plz         TEXT,
  ort         TEXT,
  land        TEXT,
  uid_nummer  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.departments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES public.tenants(id),
  name        TEXT NOT NULL CHECK (btrim(name) <> ''),
  archived_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_departments_tenant_name
  ON public.departments (tenant_id, lower(name));

-- users.id is the Clerk user id. Without a tenant (registered but not invited)
-- a user has no access to anything.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id),
  ADD COLUMN IF NOT EXISTS tenant_role TEXT NOT NULL DEFAULT 'MEMBER'
    CHECK (tenant_role IN ('ADMIN', 'MEMBER'));
CREATE INDEX IF NOT EXISTS idx_users_tenant ON public.users (tenant_id);

DO $$ BEGIN
  CREATE TYPE public.department_permission AS ENUM ('READ', 'WRITE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.user_departments (
  user_id       TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  tenant_id     UUID NOT NULL REFERENCES public.tenants(id),
  permission    public.department_permission NOT NULL DEFAULT 'READ',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, department_id)
);
CREATE INDEX IF NOT EXISTS idx_user_departments_department
  ON public.user_departments (department_id);

-- Applied when somebody signs in with this (verified) address.
CREATE TABLE IF NOT EXISTS public.tenant_invitations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES public.tenants(id),
  email       TEXT NOT NULL CHECK (email = lower(btrim(email)) AND email LIKE '%_@_%'),
  tenant_role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (tenant_role IN ('ADMIN', 'MEMBER')),
  -- [{ "department_id": uuid, "permission": "READ" | "WRITE" }]
  departments JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(departments) = 'array'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email)
);


-- ── 2. Permission helpers ────────────────────────────────────
-- SECURITY DEFINER: they read the permission tables without triggering RLS on
-- them, which would recurse.
CREATE OR REPLACE FUNCTION private.user_id() RETURNS TEXT
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT NULLIF(auth.jwt() ->> 'sub', '')
$$;

CREATE OR REPLACE FUNCTION private.tenant_id() RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT u.tenant_id FROM public.users u WHERE u.id = private.user_id()
$$;

CREATE OR REPLACE FUNCTION private.is_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = private.user_id()
      AND u.tenant_id IS NOT NULL
      AND u.tenant_role = 'ADMIN'
  )
$$;

-- Archived departments stay readable for admins and are closed for writing.
CREATE OR REPLACE FUNCTION private.readable_departments() RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT d.id
  FROM public.users u
  JOIN public.departments d ON d.tenant_id = u.tenant_id
  LEFT JOIN public.user_departments ud
    ON ud.user_id = u.id AND ud.department_id = d.id
  WHERE u.id = private.user_id()
    AND (u.tenant_role = 'ADMIN'
         OR (d.archived_at IS NULL AND ud.user_id IS NOT NULL))
$$;

CREATE OR REPLACE FUNCTION private.writable_departments() RETURNS SETOF UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT d.id
  FROM public.users u
  JOIN public.departments d ON d.tenant_id = u.tenant_id
  LEFT JOIN public.user_departments ud
    ON ud.user_id = u.id AND ud.department_id = d.id
  WHERE u.id = private.user_id()
    AND d.archived_at IS NULL
    AND (u.tenant_role = 'ADMIN' OR ud.permission = 'WRITE')
$$;

-- RLS alone answers a forbidden UPDATE or DELETE with "0 rows changed". The
-- guards below raise this instead, which the API returns as 403 Forbidden.
CREATE OR REPLACE FUNCTION private.require_write(p_department_id UUID) RETURNS VOID
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF p_department_id IS NULL
     OR p_department_id NOT IN (SELECT private.writable_departments()) THEN
    RAISE EXCEPTION 'Keine Schreibberechtigung für diese Abteilung'
      USING ERRCODE = '42501';
  END IF;
END $$;


-- ── 3. Guards ────────────────────────────────────────────────
-- They run as the calling role. Requests from users are checked; the secret
-- key, the SQL editor and foreign key cascades are not.
CREATE OR REPLACE FUNCTION private.guard_department_row() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  is_user  BOOLEAN := current_user IN ('anon', 'authenticated');
  old_row  JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;
  new_row  JSONB;
  ref      RECORD;
  is_valid BOOLEAN;
BEGIN
  IF TG_OP <> 'INSERT' AND is_user THEN
    PERFORM private.require_write(OLD.department_id);
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF is_user THEN
      PERFORM private.require_write(NEW.department_id);
    END IF;
    SELECT d.tenant_id INTO NEW.tenant_id
      FROM public.departments d WHERE d.id = NEW.department_id;
  ELSIF NEW.department_id IS DISTINCT FROM OLD.department_id
     OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'Die Abteilung eines Datensatzes kann nicht geändert werden'
      USING ERRCODE = '23514';
  END IF;

  -- Foreign keys do not know about tenants: a referenced row must belong to
  -- the same department, or the same tenant for companies.
  new_row := to_jsonb(NEW);
  FOR ref IN
    SELECT * FROM (VALUES
      ('relation_id',  'relationen',       'department_id'),
      ('kunde_id',     'unternehmen',      'tenant_id'),
      ('fraechter_id', 'unternehmen',      'tenant_id'),
      ('vorlage_id',   CASE TG_TABLE_NAME WHEN 'trucks' THEN 'truck_vorlagen'
                                          ELSE 'sendung_vorlagen' END, 'department_id')
    ) AS r(col, target, scope)
    WHERE new_row ->> r.col IS NOT NULL
      AND new_row ->> r.col IS DISTINCT FROM old_row ->> r.col
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = $1 AND %I = $2)',
                   ref.target, ref.scope)
      INTO is_valid
      USING (new_row ->> ref.col)::UUID, (new_row ->> ref.scope)::UUID;
    IF NOT is_valid THEN
      RAISE EXCEPTION '% gehört nicht zu dieser Abteilung', ref.col
        USING ERRCODE = '23514';
    END IF;
  END LOOP;

  RETURN NEW;
END $$;

-- Join tables take their department from the two rows they connect, which have
-- to match. Arguments: column, table, column, table.
CREATE OR REPLACE FUNCTION private.guard_link_row() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  is_user BOOLEAN := current_user IN ('anon', 'authenticated');
  first_department  UUID;
  second_department UUID;
BEGIN
  IF TG_OP <> 'INSERT' AND is_user THEN
    PERFORM private.require_write(OLD.department_id);
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  EXECUTE format('SELECT department_id, tenant_id FROM public.%I WHERE id = $1', TG_ARGV[1])
    INTO first_department, NEW.tenant_id USING (to_jsonb(NEW) ->> TG_ARGV[0])::UUID;
  EXECUTE format('SELECT department_id FROM public.%I WHERE id = $1', TG_ARGV[3])
    INTO second_department USING (to_jsonb(NEW) ->> TG_ARGV[2])::UUID;

  NEW.department_id := first_department;
  IF is_user THEN
    PERFORM private.require_write(first_department);
    PERFORM private.require_write(second_department);
  END IF;
  IF first_department IS DISTINCT FROM second_department THEN
    RAISE EXCEPTION 'Beide Datensätze müssen zur selben Abteilung gehören'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

-- Companies are shared by all departments of a tenant. Changing them takes
-- WRITE in at least one department.
CREATE OR REPLACE FUNCTION private.guard_tenant_row() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NOT EXISTS (SELECT private.writable_departments()) THEN
      RAISE EXCEPTION 'Keine Schreibberechtigung' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'INSERT' THEN
      NEW.tenant_id := private.tenant_id();
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'Der Mandant eines Datensatzes kann nicht geändert werden'
      USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

-- A user can only be assigned to departments of their own tenant.
CREATE OR REPLACE FUNCTION private.guard_user_department() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  SELECT d.tenant_id INTO NEW.tenant_id
    FROM public.departments d
    JOIN public.users u ON u.tenant_id = d.tenant_id
   WHERE d.id = NEW.department_id AND u.id = NEW.user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Benutzer und Abteilung gehören nicht zum selben Mandanten'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard ON public.user_departments;
CREATE TRIGGER trg_guard BEFORE INSERT OR UPDATE ON public.user_departments
  FOR EACH ROW EXECUTE FUNCTION private.guard_user_department();


-- ── 4. First tenant, department and administrator ────────────
DO $$
DECLARE
  v_tenant UUID;
  v_department UUID;
  v_email TEXT := lower(btrim(current_setting('tms.admin_email')));
BEGIN
  IF EXISTS (SELECT 1 FROM public.tenants) THEN
    RETURN;
  END IF;

  INSERT INTO public.tenants (name)
    VALUES (current_setting('tms.tenant_name')) RETURNING id INTO v_tenant;
  INSERT INTO public.departments (tenant_id, name)
    VALUES (v_tenant, 'Allgemein') RETURNING id INTO v_department;

  -- Everybody who can work today keeps working. Remove people who should not
  -- have access in "Verwaltung" afterwards.
  UPDATE public.users
     SET tenant_id = v_tenant,
         tenant_role = CASE WHEN lower(email) = v_email THEN 'ADMIN' ELSE 'MEMBER' END;
  INSERT INTO public.user_departments (user_id, department_id, permission)
    SELECT id, v_department, 'WRITE' FROM public.users;

  -- Administrator not in the table yet: becomes admin at the next sign-in.
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE tenant_role = 'ADMIN') THEN
    INSERT INTO public.tenant_invitations (tenant_id, email, tenant_role)
      VALUES (v_tenant, v_email, 'ADMIN');
  END IF;
END $$;


-- ── 5. Keep what is about to be replaced ─────────────────────
CREATE TABLE IF NOT EXISTS private.backup_005 (
  saved_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  kind       TEXT NOT NULL,
  name       TEXT NOT NULL,
  definition TEXT NOT NULL
);

INSERT INTO private.backup_005 (kind, name, definition)
SELECT 'policy', format('%I.%I: %s', schemaname, tablename, policyname),
       format('FOR %s TO %s USING (%s) WITH CHECK (%s)',
              cmd, array_to_string(roles, ', '), qual, with_check)
FROM pg_policies
WHERE schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects')
UNION ALL
SELECT 'function', p.oid::regprocedure::text, pg_get_functiondef(p.oid)
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN ('assign_sendung_to_truck', 'unassign_sendung_from_truck',
                    'match_knowledge_documents');

-- Old policies are permissive and would stay effective next to the new ones.
DO $$
DECLARE p RECORD;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname FROM pg_policies
    WHERE (schemaname = 'public' AND tablename IN (
             'tenants', 'departments', 'users', 'user_departments', 'tenant_invitations',
             'trucks', 'sendungen', 'relationen', 'truck_vorlagen', 'sendung_vorlagen',
             'truck_sendungen', 'truck_vorlage_sendungen', 'unternehmen',
             'fahrzeug_typen', 'plz_verzeichnis', 'knowledge_documents',
             'ai_chat_sessions', 'ai_chat_messages', 'compliance_checks'))
       OR (schemaname = 'storage' AND tablename = 'objects'
           AND concat(qual, with_check) LIKE '%cmr-documents%')
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;


-- ── 6. Scope the business tables ─────────────────────────────
DO $$
DECLARE
  t TEXT;
  v_tenant UUID;
  v_department UUID;
  has_department BOOLEAN;
BEGIN
  -- Existing rows go to the first tenant and its first department.
  SELECT id INTO v_tenant FROM public.tenants ORDER BY created_at, id LIMIT 1;
  SELECT id INTO v_department FROM public.departments
    WHERE tenant_id = v_tenant ORDER BY created_at, id LIMIT 1;

  FOREACH t IN ARRAY ARRAY[
    'trucks', 'sendungen', 'relationen', 'truck_vorlagen', 'sendung_vorlagen',
    'truck_sendungen', 'truck_vorlage_sendungen',
    'unternehmen', 'knowledge_documents',
    'ai_chat_sessions', 'ai_chat_messages', 'compliance_checks'
  ] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE WHEN t IN ('knowledge_documents', 'ai_chat_sessions',
                          'ai_chat_messages', 'compliance_checks');
      RAISE EXCEPTION 'Tabelle % fehlt', t;
    END IF;
    has_department := t NOT IN ('unternehmen', 'knowledge_documents', 'ai_chat_sessions',
                                'ai_chat_messages', 'compliance_checks');

    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id)', t);
    -- Without triggers, so that updated_at keeps its meaning.
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER USER', t);
    -- Knowledge that comes with the app (source_ref standard/…) has no tenant.
    EXECUTE format('UPDATE public.%I SET tenant_id = $1 WHERE tenant_id IS NULL %s', t,
      CASE WHEN t = 'knowledge_documents'
           THEN 'AND COALESCE(source_ref, '''') NOT LIKE ''standard/%'''
           ELSE '' END) USING v_tenant;
    IF has_department THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(id)', t);
      EXECUTE format('UPDATE public.%I SET department_id = $1 WHERE department_id IS NULL', t) USING v_department;
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN department_id SET NOT NULL', t);
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (department_id)', 'idx_' || t || '_department', t);
    END IF;
    IF t = 'knowledge_documents' THEN
      ALTER TABLE public.knowledge_documents DROP CONSTRAINT IF EXISTS knowledge_documents_tenant_check;
      ALTER TABLE public.knowledge_documents ADD CONSTRAINT knowledge_documents_tenant_check
        CHECK (tenant_id IS NOT NULL OR COALESCE(source_ref, '') LIKE 'standard/%');
      CREATE UNIQUE INDEX IF NOT EXISTS uq_knowledge_documents_standard
        ON public.knowledge_documents (source_ref, (metadata ->> 'chunk_index'))
        WHERE tenant_id IS NULL;
    ELSE
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN tenant_id SET NOT NULL', t);
    END IF;
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (tenant_id)', 'idx_' || t || '_tenant', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER USER', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- A number that was unique in the whole database only has to be unique within
-- its department or tenant now. Otherwise tenants would block each other.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT s.tbl, s.col, s.scope, i.indexrelid::regclass::text AS index_name,
           c.conname, pg_get_expr(i.indpred, i.indrelid) AS predicate
    FROM (VALUES ('relationen', 'nummer', 'department_id'),
                 ('sendungen', 'referenz', 'department_id'),
                 ('unternehmen', 'kundennummer', 'tenant_id')) AS s(tbl, col, scope)
    JOIN pg_index i ON i.indrelid = ('public.' || s.tbl)::regclass
      AND i.indisunique AND NOT i.indisprimary AND i.indnatts = 1
    JOIN pg_attribute a ON a.attrelid = i.indrelid
      AND a.attnum = i.indkey[0] AND a.attname = s.col
    LEFT JOIN pg_constraint c ON c.conindid = i.indexrelid AND c.contype = 'u'
  LOOP
    IF r.conname IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', r.tbl, r.conname);
    ELSE
      EXECUTE format('DROP INDEX %s', r.index_name);
    END IF;
    EXECUTE format('CREATE UNIQUE INDEX %I ON public.%I (%I, %I) %s',
      'uq_' || r.tbl || '_' || r.col || '_scoped', r.tbl, r.scope, r.col,
      CASE WHEN r.predicate IS NULL THEN '' ELSE 'WHERE ' || r.predicate END);
  END LOOP;
END $$;


-- ── 7. Policies ──────────────────────────────────────────────
-- UPDATE and DELETE are open to readers on purpose: the guards then answer
-- with 403. WITH CHECK is a second barrier in case a guard is ever removed.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'trucks', 'sendungen', 'relationen', 'truck_vorlagen', 'sendung_vorlagen',
    'truck_sendungen', 'truck_vorlage_sendungen'
  ] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format($p$
      CREATE POLICY department_select ON public.%1$I FOR SELECT TO authenticated
        USING (tenant_id = (SELECT private.tenant_id())
               AND department_id IN (SELECT private.readable_departments()));
      CREATE POLICY department_insert ON public.%1$I FOR INSERT TO authenticated
        WITH CHECK (tenant_id = (SELECT private.tenant_id())
               AND department_id IN (SELECT private.writable_departments()));
      CREATE POLICY department_update ON public.%1$I FOR UPDATE TO authenticated
        USING (tenant_id = (SELECT private.tenant_id())
               AND department_id IN (SELECT private.readable_departments()))
        WITH CHECK (tenant_id = (SELECT private.tenant_id())
               AND department_id IN (SELECT private.writable_departments()));
      CREATE POLICY department_delete ON public.%1$I FOR DELETE TO authenticated
        USING (tenant_id = (SELECT private.tenant_id())
               AND department_id IN (SELECT private.readable_departments()));
      DROP TRIGGER IF EXISTS trg_guard ON public.%1$I;
    $p$, t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY['trucks', 'sendungen', 'relationen', 'truck_vorlagen', 'sendung_vorlagen'] LOOP
    EXECUTE format('CREATE TRIGGER trg_guard BEFORE INSERT OR UPDATE OR DELETE ON public.%I
                    FOR EACH ROW EXECUTE FUNCTION private.guard_department_row()', t);
  END LOOP;
END $$;

CREATE TRIGGER trg_guard BEFORE INSERT OR UPDATE OR DELETE ON public.truck_sendungen
  FOR EACH ROW EXECUTE FUNCTION private.guard_link_row('truck_id', 'trucks', 'sendung_id', 'sendungen');
CREATE TRIGGER trg_guard BEFORE INSERT OR UPDATE OR DELETE ON public.truck_vorlage_sendungen
  FOR EACH ROW EXECUTE FUNCTION private.guard_link_row('truck_vorlage_id', 'truck_vorlagen', 'sendung_vorlage_id', 'sendung_vorlagen');

-- Companies (customers and carriers)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.unternehmen TO authenticated;
CREATE POLICY tenant_all ON public.unternehmen FOR ALL TO authenticated
  USING (tenant_id = (SELECT private.tenant_id()))
  WITH CHECK (tenant_id = (SELECT private.tenant_id()));
DROP TRIGGER IF EXISTS trg_guard ON public.unternehmen;
CREATE TRIGGER trg_guard BEFORE INSERT OR UPDATE OR DELETE ON public.unternehmen
  FOR EACH ROW EXECUTE FUNCTION private.guard_tenant_row();

-- Shared reference data without any tenant content: read-only
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['fahrzeug_typen', 'plz_verzeichnis'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY reference_select ON public.%I FOR SELECT TO authenticated USING (true)', t);
  END LOOP;
END $$;

-- Administration
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['tenants', 'departments', 'users', 'user_departments', 'tenant_invitations'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
  END LOOP;
END $$;

CREATE POLICY tenant_select ON public.tenants FOR SELECT TO authenticated
  USING (id = (SELECT private.tenant_id()));
CREATE POLICY tenant_update ON public.tenants FOR UPDATE TO authenticated
  USING (id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()));
GRANT UPDATE (name, adresse, plz, ort, land, uid_nummer) ON public.tenants TO authenticated;

ALTER TABLE public.departments ALTER COLUMN tenant_id SET DEFAULT private.tenant_id();
CREATE POLICY department_select ON public.departments FOR SELECT TO authenticated
  USING (id IN (SELECT private.readable_departments())
         OR (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin())));
CREATE POLICY department_insert ON public.departments FOR INSERT TO authenticated
  WITH CHECK (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()));
CREATE POLICY department_update ON public.departments FOR UPDATE TO authenticated
  USING (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()));
-- No DELETE: departments are archived, their shipments remain.
GRANT INSERT (name), UPDATE (name, archived_at) ON public.departments TO authenticated;

CREATE POLICY user_select ON public.users FOR SELECT TO authenticated
  USING (id = (SELECT private.user_id())
         OR (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin())));

CREATE POLICY assignment_select ON public.user_departments FOR SELECT TO authenticated
  USING (user_id = (SELECT private.user_id())
         OR (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin())));
CREATE POLICY assignment_insert ON public.user_departments FOR INSERT TO authenticated
  WITH CHECK (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()));
CREATE POLICY assignment_update ON public.user_departments FOR UPDATE TO authenticated
  USING (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()));
CREATE POLICY assignment_delete ON public.user_departments FOR DELETE TO authenticated
  USING (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()));
GRANT INSERT (user_id, department_id, permission), DELETE ON public.user_departments TO authenticated;
GRANT UPDATE (user_id, department_id, permission) ON public.user_departments TO authenticated;

ALTER TABLE public.tenant_invitations ALTER COLUMN tenant_id SET DEFAULT private.tenant_id();
CREATE POLICY invitation_admin ON public.tenant_invitations FOR ALL TO authenticated
  USING (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()))
  WITH CHECK (tenant_id = (SELECT private.tenant_id()) AND (SELECT private.is_admin()));
GRANT INSERT (email, tenant_role, departments), DELETE ON public.tenant_invitations TO authenticated;


-- ── 8. API functions ─────────────────────────────────────────
-- Role changes and removals go through functions, because users may not update
-- the users table themselves. Admins cannot change their own role, so a tenant
-- always keeps at least one.
CREATE OR REPLACE FUNCTION public.set_tenant_role(p_user_id TEXT, p_role TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT private.is_admin() OR p_user_id = private.user_id() THEN
    RAISE EXCEPTION 'Nicht erlaubt' USING ERRCODE = '42501';
  END IF;
  UPDATE public.users SET tenant_role = p_role
   WHERE id = p_user_id AND tenant_id = private.tenant_id();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Benutzer nicht gefunden' USING ERRCODE = 'PT404';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.remove_tenant_user(p_user_id TEXT) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT private.is_admin() OR p_user_id = private.user_id() THEN
    RAISE EXCEPTION 'Nicht erlaubt' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.user_departments
   WHERE user_id = p_user_id AND tenant_id = private.tenant_id();
  UPDATE public.users SET tenant_id = NULL, tenant_role = 'MEMBER'
   WHERE id = p_user_id AND tenant_id = private.tenant_id();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Benutzer nicht gefunden' USING ERRCODE = 'PT404';
  END IF;
END $$;

-- Called by the server at sign-in: stores the user and applies an invitation.
-- p_verified_emails must only contain addresses verified by Clerk.
CREATE OR REPLACE FUNCTION public.provision_user(
  p_user_id TEXT, p_email TEXT, p_first_name TEXT, p_last_name TEXT,
  p_avatar_url TEXT, p_verified_emails TEXT[]
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.tenant_invitations;
BEGIN
  INSERT INTO public.users (id, email, first_name, last_name, avatar_url)
    VALUES (p_user_id, p_email, p_first_name, p_last_name, p_avatar_url)
    ON CONFLICT (id) DO NOTHING;

  -- The row lock keeps two parallel requests from applying it twice.
  PERFORM 1 FROM public.users WHERE id = p_user_id AND tenant_id IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  SELECT * INTO invitation FROM public.tenant_invitations
   WHERE email IN (SELECT lower(e) FROM unnest(p_verified_emails) AS e)
   ORDER BY created_at LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;

  UPDATE public.users
     SET tenant_id = invitation.tenant_id, tenant_role = invitation.tenant_role
   WHERE id = p_user_id;
  INSERT INTO public.user_departments (user_id, department_id, permission)
    SELECT DISTINCT ON (d.id) p_user_id, d.id,
           (e ->> 'permission')::public.department_permission
      FROM jsonb_array_elements(invitation.departments) AS e
      JOIN public.departments d
        ON d.id = (e ->> 'department_id')::UUID AND d.tenant_id = invitation.tenant_id;
  DELETE FROM public.tenant_invitations WHERE id = invitation.id;
END $$;

-- Rebuilt with the caller's rights, so that RLS and the guards apply. The old
-- versions are not in the repository; they are saved in private.backup_005.
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN SELECT oid::regprocedure AS signature FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('assign_sendung_to_truck', 'unassign_sendung_from_truck')
  LOOP
    EXECUTE format('DROP FUNCTION %s', f.signature);
  END LOOP;
END $$;

CREATE FUNCTION public.assign_sendung_to_truck(p_truck_id UUID, p_sendung_id UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.truck_sendungen (truck_id, sendung_id, position)
    SELECT p_truck_id, p_sendung_id, COALESCE(MAX(position) + 1, 0)
      FROM public.truck_sendungen WHERE truck_id = p_truck_id
    ON CONFLICT (sendung_id)
    DO UPDATE SET truck_id = EXCLUDED.truck_id, position = EXCLUDED.position;
  UPDATE public.sendungen SET status = 'zugewiesen'
   WHERE id = p_sendung_id AND status = 'offen';
END $$;

CREATE FUNCTION public.unassign_sendung_from_truck(p_sendung_id UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.truck_sendungen WHERE sendung_id = p_sendung_id;
  UPDATE public.sendungen SET status = 'offen'
   WHERE id = p_sendung_id AND status = 'zugewiesen';
END $$;

-- Search within one tenant and the knowledge that comes with the app. Called with the secret key by the server.
DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN SELECT oid::regprocedure AS signature FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname = 'match_knowledge_documents'
  LOOP
    EXECUTE format('DROP FUNCTION %s', f.signature);
  END LOOP;

  IF to_regclass('public.knowledge_documents') IS NOT NULL THEN
    EXECUTE $f$
      CREATE FUNCTION public.match_knowledge_documents(
        p_tenant_id UUID, query_embedding VECTOR(1536), match_count INT DEFAULT 5
      ) RETURNS TABLE (id UUID, source_type TEXT, source_ref TEXT, title TEXT,
                       content TEXT, metadata JSONB, similarity DOUBLE PRECISION)
      LANGUAGE sql STABLE AS $body$
        SELECT kd.id, kd.source_type, kd.source_ref, kd.title, kd.content, kd.metadata,
               1 - (kd.embedding <=> query_embedding)
        FROM public.knowledge_documents kd
        WHERE (kd.tenant_id = p_tenant_id OR kd.tenant_id IS NULL)
          AND kd.embedding IS NOT NULL
        ORDER BY kd.embedding <=> query_embedding
        LIMIT match_count
      $body$;
      REVOKE ALL ON FUNCTION public.match_knowledge_documents FROM PUBLIC, anon, authenticated;
      GRANT EXECUTE ON FUNCTION public.match_knowledge_documents TO service_role;
    $f$;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.provision_user FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_user TO service_role;
REVOKE ALL ON FUNCTION public.set_tenant_role, public.remove_tenant_user,
  public.assign_sendung_to_truck, public.unassign_sendung_from_truck,
  public.next_truck_interne_ref FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_tenant_role, public.remove_tenant_user,
  public.assign_sendung_to_truck, public.unassign_sendung_from_truck,
  public.next_truck_interne_ref TO authenticated;

-- Creates another tenant. Only for the SQL editor:
--   SELECT private.create_tenant('Zweite Spedition GmbH', 'chefin@example.com');
CREATE OR REPLACE FUNCTION private.create_tenant(p_name TEXT, p_admin_email TEXT) RETURNS UUID
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_tenant UUID;
BEGIN
  INSERT INTO public.tenants (name) VALUES (p_name) RETURNING id INTO v_tenant;
  INSERT INTO public.departments (tenant_id, name) VALUES (v_tenant, 'Allgemein');
  INSERT INTO public.tenant_invitations (tenant_id, email, tenant_role)
    VALUES (v_tenant, lower(btrim(p_admin_email)), 'ADMIN');
  RETURN v_tenant;
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.user_id, private.tenant_id, private.is_admin,
  private.readable_departments, private.writable_departments, private.require_write
  TO authenticated, service_role;


-- ── 9. CMR files ─────────────────────────────────────────────
-- Path: {sendung_id}/cmr.{ext}. Access follows the shipment.
CREATE OR REPLACE FUNCTION private.can_access_cmr(p_path TEXT, p_write BOOLEAN) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.sendungen s
    WHERE s.id::TEXT = split_part(p_path, '/', 1)
      AND CASE WHEN p_write
            THEN s.department_id IN (SELECT private.writable_departments())
            ELSE s.department_id IN (SELECT private.readable_departments()) END
  )
$$;
REVOKE ALL ON FUNCTION private.can_access_cmr FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_access_cmr TO authenticated;

UPDATE storage.buckets SET public = false WHERE id = 'cmr-documents';
CREATE POLICY cmr_select ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'cmr-documents' AND private.can_access_cmr(name, false));
CREATE POLICY cmr_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'cmr-documents' AND private.can_access_cmr(name, true));
CREATE POLICY cmr_update ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'cmr-documents' AND private.can_access_cmr(name, true))
  WITH CHECK (bucket_id = 'cmr-documents' AND private.can_access_cmr(name, true));
CREATE POLICY cmr_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'cmr-documents' AND private.can_access_cmr(name, true));

-- Make the API pick up the new columns and functions.
NOTIFY pgrst, 'reload schema';

COMMIT;


-- ── 10. Review ───────────────────────────────────────────────
-- Objects this migration does not know that could bypass the isolation.
-- No rows is the best result.
SELECT 'Tabelle ohne RLS' AS pruefen, c.oid::regclass::text AS objekt
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
UNION ALL
SELECT 'View umgeht RLS (security_invoker fehlt)', c.oid::regclass::text
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace
  AND (c.relkind = 'm' OR (c.relkind = 'v' AND NOT COALESCE(c.reloptions::text ~ 'security_invoker=(true|on|1)', false)))
UNION ALL
SELECT 'Funktion mit erhöhten Rechten', p.oid::regprocedure::text
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
  AND p.proname NOT IN ('set_tenant_role', 'remove_tenant_user', 'provision_user')
  AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
UNION ALL
SELECT 'Storage-Regel ohne Bucket-Filter', policyname
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
  AND concat(qual, with_check) NOT LIKE '%bucket_id%';
