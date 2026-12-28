import { createAdminClient } from "@/lib/supabase/server";

export interface VectorMatchDocument {
  id: string;
  source_type: string;
  source_ref: string | null;
  title: string;
  content: string;
  metadata: Record<string, unknown> | null;
  similarity: number;
}

const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";

function chunkText(content: string, maxChars = 1200): string[] {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (!normalized) return [];

  const pieces: string[] = [];
  let current = "";

  for (const paragraph of normalized.split(/(?<=\.)\s+|\n+/)) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;

    if ((current + " " + trimmed).length <= maxChars) {
      current = current ? `${current} ${trimmed}` : trimmed;
      continue;
    }

    if (current) pieces.push(current);
    current = trimmed;
  }

  if (current) pieces.push(current);

  return pieces.length > 0 ? pieces : [normalized];
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const response = await fetch(OPENAI_EMBEDDINGS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: text,
      model: "text-embedding-3-small",
    }),
  });

  if (!response.ok) {
    const payload = await response.text();
    throw new Error(`OpenAI embeddings failed: ${payload}`);
  }

  const data = (await response.json()) as {
    data?: { embedding?: number[] }[];
    error?: { message?: string };
  };

  if (!data.data?.[0]?.embedding) {
    throw new Error(data.error?.message ?? "No embedding returned");
  }

  return data.data[0].embedding;
}

export async function searchKnowledgeDocuments(
  question: string,
  matchCount = 5,
): Promise<VectorMatchDocument[]> {
  const supabase = createAdminClient();
  const embedding = await generateEmbedding(question);

  const { data, error } = (await supabase.rpc("match_knowledge_documents", {
    query_embedding: embedding,
    match_count: matchCount,
  })) as {
    data: VectorMatchDocument[] | null;
    error: unknown;
  };

  if (error) {
    throw error;
  }

  return data ?? [];
}

export function splitIntoKnowledgeChunks(content: string): string[] {
  return chunkText(content);
}
