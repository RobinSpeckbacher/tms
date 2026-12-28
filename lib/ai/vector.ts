import { openai } from "@ai-sdk/openai";
import { embed, embedMany } from "ai";
import { createAdminClient } from "@/lib/supabase/server";
import { EMBEDDING_MODEL } from "./config";

export interface VectorMatchDocument {
  id: string;
  source_type: string;
  source_ref: string | null;
  title: string;
  content: string;
  metadata: Record<string, unknown> | null;
  similarity: number;
}

const embeddingModel = openai.embeddingModel(EMBEDDING_MODEL);

export async function embedChunks(chunks: string[]): Promise<number[][]> {
  const { embeddings } = await embedMany({
    model: embeddingModel,
    values: chunks,
  });
  return embeddings;
}

export async function searchKnowledgeDocuments(
  tenantId: string,
  question: string,
  matchCount = 6,
): Promise<VectorMatchDocument[]> {
  const { embedding } = await embed({ model: embeddingModel, value: question });
  const { data, error } = (await createAdminClient().rpc(
    "match_knowledge_documents",
    {
      p_tenant_id: tenantId,
      query_embedding: embedding,
      match_count: matchCount,
    },
  )) as { data: VectorMatchDocument[] | null; error: unknown };

  if (error != null) throw error;
  return data ?? [];
}
