-- ============================================================
-- TMS: RAG Compliance Vector Store
-- Run in Supabase SQL Editor
-- ============================================================

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL,
  source_ref TEXT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  embedding VECTOR(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_documents_source
  ON knowledge_documents(source_type);

CREATE INDEX IF NOT EXISTS idx_knowledge_documents_created_at
  ON knowledge_documents(created_at DESC);

CREATE OR REPLACE FUNCTION match_knowledge_documents(
  query_embedding VECTOR(1536),
  match_count INT DEFAULT 5
)
RETURNS TABLE (
  id UUID,
  source_type TEXT,
  source_ref TEXT,
  title TEXT,
  content TEXT,
  metadata JSONB,
  similarity DOUBLE PRECISION
)
LANGUAGE SQL
STABLE
AS $$
  SELECT
    kd.id,
    kd.source_type,
    kd.source_ref,
    kd.title,
    kd.content,
    kd.metadata,
    1 - (kd.embedding <=> query_embedding) AS similarity
  FROM knowledge_documents kd
  WHERE kd.embedding IS NOT NULL
  ORDER BY kd.embedding <=> query_embedding
  LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_knowledge_documents_updated'
  ) THEN
    CREATE TRIGGER trg_knowledge_documents_updated
      BEFORE UPDATE ON knowledge_documents
      FOR EACH ROW EXECUTE FUNCTION update_updated_at();
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS ai_chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS compliance_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sendung_id UUID,
  check_type TEXT NOT NULL CHECK (check_type IN ('ADR','ZOLL','EUST','GENERAL')),
  severity TEXT NOT NULL CHECK (severity IN ('info','warning','critical')),
  title TEXT,
  message TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_checks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "knowledge_documents_all" ON knowledge_documents;
CREATE POLICY "knowledge_documents_all" ON knowledge_documents
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "ai_chat_sessions_all" ON ai_chat_sessions;
CREATE POLICY "ai_chat_sessions_all" ON ai_chat_sessions
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "ai_chat_messages_all" ON ai_chat_messages;
CREATE POLICY "ai_chat_messages_all" ON ai_chat_messages
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "compliance_checks_all" ON compliance_checks;
CREATE POLICY "compliance_checks_all" ON compliance_checks
  FOR ALL USING (true) WITH CHECK (true);
