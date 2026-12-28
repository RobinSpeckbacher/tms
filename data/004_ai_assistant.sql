-- ============================================================
-- TMS: KI-Assistent – run after 003_rag_compliance.sql
-- Safe to run more than once.
-- ============================================================

-- 003 opened these tables to everyone holding the public key. The app only
-- reaches them through its API routes with the secret key, so no policy is
-- needed: with RLS enabled and no policy, all other access is denied.
DROP POLICY IF EXISTS "knowledge_documents_all" ON knowledge_documents;
DROP POLICY IF EXISTS "ai_chat_sessions_all"    ON ai_chat_sessions;
DROP POLICY IF EXISTS "ai_chat_messages_all"    ON ai_chat_messages;
DROP POLICY IF EXISTS "compliance_checks_all"   ON compliance_checks;

-- Deleting a document removes all chunks that share its storage path.
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_source_ref
  ON knowledge_documents(source_ref);

-- Private bucket for the original files.
INSERT INTO storage.buckets (id, name, public)
VALUES ('knowledge-documents', 'knowledge-documents', false)
ON CONFLICT (id) DO NOTHING;
