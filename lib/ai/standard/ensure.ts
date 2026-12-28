import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { splitIntoKnowledgeChunks } from "../chunks";
import { hasOpenAiKey } from "../config";
import { embedChunks } from "../vector";
import { tollKnowledge } from "./maut";
import { customsKnowledge } from "./zoll";

/** The hash changes with the text, so an edited document is stored again. */
export const standardDocuments = [
  ...customsKnowledge,
  ...tollKnowledge,
].map((document) => ({
  ...document,
  ref: `standard/${document.slug}@${createHash("sha256")
    .update(document.title + document.content)
    .digest("hex")
    .slice(0, 12)}`,
}));

async function syncStandardKnowledge() {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("knowledge_documents")
    .select("source_ref")
    .is("tenant_id", null)
    .eq("metadata->chunk_index", 0);
  if (error) throw error;
  const stored = data.map((row) => String(row.source_ref));

  for (const document of standardDocuments) {
    if (stored.includes(document.ref)) continue;
    const chunks = splitIntoKnowledgeChunks(document.content);
    const embeddings = await embedChunks(
      chunks.map((chunk) => `${document.title}\n${chunk}`),
    );
    const { error: insertError } = await supabase
      .from("knowledge_documents")
      .insert(
        chunks.map((chunk, index) => ({
          tenant_id: null,
          source_type: document.type,
          source_ref: document.ref,
          title: document.title,
          content: chunk,
          embedding: embeddings[index],
          metadata: { chunk_index: index, chunk_count: chunks.length },
        })),
      );
    // 23505: another server instance stored it at the same time.
    if (insertError && insertError.code !== "23505") throw insertError;
  }

  const outdated = stored.filter(
    (ref) => !standardDocuments.some((document) => document.ref === ref),
  );
  if (outdated.length > 0) {
    const { error: deleteError } = await supabase
      .from("knowledge_documents")
      .delete()
      .is("tenant_id", null)
      .in("source_ref", outdated);
    if (deleteError) throw deleteError;
  }
}

let running: Promise<void> | null = null;

/**
 * Stores the documents that come with the app once per server start. They have
 * no tenant and are visible to all. A failure is logged and tried again on the
 * next call; the tenant's own documents stay usable.
 */
export async function ensureStandardKnowledge(): Promise<void> {
  if (!hasOpenAiKey()) return;
  running ??= syncStandardKnowledge();
  try {
    await running;
  } catch (error) {
    running = null;
    console.error("Standard knowledge could not be stored:", error);
  }
}
