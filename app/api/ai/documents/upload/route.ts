import { NextResponse } from "next/server";
// Import the lib file directly: pdf-parse's index.js runs debug code that
// reads a bundled test PDF when loaded without a parent module (as in Next.js).
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { createAdminClient } from "@/lib/supabase/server";
import { generateEmbedding, splitIntoKnowledgeChunks } from "@/lib/ai/vector";

const BUCKET = "knowledge-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
  "application/xml",
  "text/xml",
]);

function toSafeFileName(value: string) {
  return value
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.+/, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(0, 120) || "document";
}

function getAllowedType(file: File) {
  const type = file.type?.trim().toLowerCase();
  if (ALLOWED_MIME_TYPES.has(type)) return type;

  const extension = file.name.split(".").pop()?.toLowerCase();
  const extensionMap: Record<string, string> = {
    pdf: "application/pdf",
    txt: "text/plain",
    md: "text/markdown",
    csv: "text/csv",
    json: "application/json",
    xml: "application/xml",
  };

  return extensionMap[extension ?? ""] ?? null;
}

async function extractText(file: File, buffer: ArrayBuffer): Promise<string> {
  const mimeType = getAllowedType(file) ?? file.type;

  if (mimeType === "application/pdf") {
    const data = await pdfParse(Buffer.from(buffer));
    return (data.text ?? "").trim();
  }

  const decoder = new TextDecoder("utf-8");
  return decoder.decode(new Uint8Array(buffer)).trim();
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const title = String(formData.get("title") ?? "").trim();
    const sourceType = String(formData.get("sourceType") ?? "manual").trim() || "manual";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "No file uploaded" },
        { status: 400 },
      );
    }

    const mimeType = getAllowedType(file);
    if (!mimeType) {
      return NextResponse.json(
        {
          ok: false,
          error: "Unsupported file type. Allowed: PDF, TXT, MD, CSV, JSON, XML",
        },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          ok: false,
          error: "File is too large. Maximum size is 10 MB.",
        },
        { status: 400 },
      );
    }

    const sanitizedTitle = title || file.name.replace(/\.[^/.]+$/, "") || "Uploaded document";
    const safeFileName = toSafeFileName(file.name);
    const storagePath = `${sourceType}/${Date.now()}-${safeFileName}`;
    const arrayBuffer = await file.arrayBuffer();
    const contentText = await extractText(file, arrayBuffer);
    const finalText = contentText || `${sanitizedTitle}\n\nDatei hochgeladen für Compliance-Review.`;

    const supabase = createAdminClient();

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, {
        upsert: false,
        contentType: mimeType,
      });

    if (uploadError) {
      throw uploadError;
    }

    const metadata = {
      file_name: file.name,
      storage_bucket: BUCKET,
      storage_path: storagePath,
      mime_type: mimeType,
      source_type: sourceType,
      uploaded_at: new Date().toISOString(),
      size_bytes: file.size,
    };

    const chunks = splitIntoKnowledgeChunks(finalText);
    const embedding = chunks.length > 0 ? await generateEmbedding(chunks[0]) : null;

    const { data, error: insertError } = await supabase
      .from("knowledge_documents")
      .insert({
        source_type: sourceType,
        source_ref: storagePath,
        title: sanitizedTitle,
        content: finalText,
        metadata,
        embedding,
      })
      .select()
      .single();

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json({
      ok: true,
      document: {
        id: data?.id,
        title: sanitizedTitle,
        sourceType,
        storagePath,
        fileName: file.name,
        mimeType,
        textLength: finalText.length,
        indexed: Boolean(embedding),
      },
    });
  } catch (error) {
    console.error("Document upload failed:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Unknown upload error",
      },
      { status: 500 },
    );
  }
}
