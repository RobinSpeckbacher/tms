import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { generateEmbedding, splitIntoKnowledgeChunks } from "@/lib/ai/vector";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      title?: string;
      content?: string;
      sourceType?: string;
      sourceRef?: string | null;
      metadata?: Record<string, unknown>;
    };

    const title = body.title?.trim();
    const content = body.content?.trim();
    const sourceType = body.sourceType?.trim() ?? "manual";

    if (!title || !content) {
      return NextResponse.json(
        { error: "title and content are required" },
        { status: 400 },
      );
    }

    const chunks = splitIntoKnowledgeChunks(content);
    const supabase = createAdminClient();

    const rows = [] as Array<{
      source_type: string;
      source_ref: string | null;
      title: string;
      content: string;
      metadata: Record<string, unknown>;
      embedding: number[];
    }>;

    for (const chunk of chunks) {
      const embedding = await generateEmbedding(chunk);
      rows.push({
        source_type: sourceType,
        source_ref: body.sourceRef ?? null,
        title,
        content: chunk,
        metadata: body.metadata ?? {},
        embedding,
      });
    }

    const { error } = await supabase.from("knowledge_documents").insert(rows);
    if (error) {
      throw error;
    }

    return NextResponse.json({
      ok: true,
      inserted: rows.length,
      sourceType,
      title,
    });
  } catch (error) {
    console.error("Ingest failed:", error);
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Unknown ingest error",
      },
      { status: 500 },
    );
  }
}
