import { extractText } from "unpdf";
import { authorize } from "@/lib/access";
import { splitIntoKnowledgeChunks } from "@/lib/ai/chunks";
import { hasOpenAiKey, MISSING_KEY_MESSAGE } from "@/lib/ai/config";
import {
  KNOWLEDGE_TYPES,
  MAX_KNOWLEDGE_FILE_BYTES,
  type KnowledgeDocument,
} from "@/lib/ai/knowledge";
import { ensureStandardKnowledge } from "@/lib/ai/standard/ensure";
import { embedChunks } from "@/lib/ai/vector";
import { canWriteSomewhere } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const BUCKET = "knowledge-documents";
const MAX_CHUNKS = 1000;
const MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  xml: "application/xml",
};

const fail = (error: string, status: number) =>
  Response.json({ error }, { status });

function serverError(action: string, error: unknown) {
  console.error(`Knowledge documents: ${action} failed:`, error);
  return fail("Das hat nicht geklappt. Bitte versuche es erneut.", 500);
}

/** One entry per document: its first chunk carries the shared metadata. */
export async function GET() {
  const auth = await authorize();
  if ("response" in auth) return auth.response;
  await ensureStandardKnowledge();

  const { data, error } = (await createAdminClient()
    .from("knowledge_documents")
    .select("id, tenant_id, title, source_type, created_at, metadata")
    .or(`tenant_id.eq.${auth.access.tenant.id},tenant_id.is.null`)
    .or("metadata->chunk_index.eq.0,metadata->chunk_index.is.null")
    .order("created_at", { ascending: false })) as {
    data:
      | {
          id: string;
          tenant_id: string | null;
          title: string;
          source_type: string;
          created_at: string;
          metadata: { chunk_count?: number; file_name?: string } | null;
        }[]
      | null;
    error: unknown;
  };
  if (error != null) return serverError("list", error);

  const documents: KnowledgeDocument[] = (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    type: row.source_type,
    createdAt: row.created_at,
    fileName: row.metadata?.file_name ?? null,
    chunkCount: row.metadata?.chunk_count ?? 1,
    isStandard: row.tenant_id === null,
  }));
  return Response.json({ documents });
}

export async function POST(req: Request) {
  const auth = await authorize(canWriteSomewhere);
  if ("response" in auth) return auth.response;
  const { userId, tenant } = auth.access;
  if (!hasOpenAiKey()) return fail(MISSING_KEY_MESSAGE, 503);

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  const type = formData?.get("type");
  if (!(file instanceof File)) return fail("Keine Datei erhalten.", 400);
  if (!KNOWLEDGE_TYPES.some((t) => t.value === type))
    return fail("Unbekannter Dokumenttyp.", 400);

  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeType = Object.hasOwn(MIME_TYPES, extension)
    ? MIME_TYPES[extension]
    : null;
  if (mimeType === null)
    return fail("Erlaubt sind PDF, TXT, MD, CSV, JSON und XML.", 400);
  if (file.size > MAX_KNOWLEDGE_FILE_BYTES)
    return fail("Die Datei ist größer als 4 MB.", 400);

  const bytes = Buffer.from(await file.arrayBuffer());
  let content: string;
  try {
    content =
      mimeType === "application/pdf"
        ? (await extractText(new Uint8Array(bytes))).text.join("\n\n")
        : bytes.toString("utf8");
  } catch (error) {
    console.error("Knowledge documents: parsing failed:", error);
    return fail("Die Datei konnte nicht gelesen werden.", 422);
  }

  const chunks = splitIntoKnowledgeChunks(content.replaceAll("\0", ""));
  if (chunks.length === 0)
    return fail(
      "Die Datei enthält keinen lesbaren Text. Eingescannte PDFs brauchen zuerst eine Texterkennung.",
      422,
    );
  if (chunks.length > MAX_CHUNKS)
    return fail("Das Dokument ist zu lang. Bitte teile es auf.", 422);

  const storagePath = `${tenant.id}/${String(type)}/${crypto.randomUUID()}.${extension}`;
  const bucket = createAdminClient().storage.from(BUCKET);
  try {
    const embeddings = await embedChunks(chunks);
    const { error: uploadError } = await bucket.upload(storagePath, bytes, {
      contentType: mimeType,
    });
    if (uploadError) throw uploadError;

    const { error: insertError } = await createAdminClient()
      .from("knowledge_documents")
      .insert(
        chunks.map((chunk, index) => ({
          tenant_id: tenant.id,
          source_type: type,
          source_ref: storagePath,
          title: file.name.replace(/\.[^.]+$/, ""),
          content: chunk,
          embedding: embeddings[index],
          metadata: {
            file_name: file.name,
            chunk_index: index,
            chunk_count: chunks.length,
            uploaded_by: userId,
          },
        })),
      );
    if (insertError) {
      await bucket.remove([storagePath]);
      throw insertError;
    }
  } catch (error) {
    return serverError("upload", error);
  }

  return Response.json({ chunkCount: chunks.length }, { status: 201 });
}

export async function DELETE(req: Request) {
  const auth = await authorize(canWriteSomewhere);
  if ("response" in auth) return auth.response;
  const tenantId = auth.access.tenant.id;

  const id = new URL(req.url).searchParams.get("id");
  if (id === null) return fail("Ungültige Anfrage.", 400);

  const supabase = createAdminClient();
  const { data, error } = (await supabase
    .from("knowledge_documents")
    .select("source_ref")
    .eq("tenant_id", tenantId)
    .eq("id", id)
    .maybeSingle()) as {
    data: { source_ref: string | null } | null;
    error: unknown;
  };
  if (error != null) return serverError("delete", error);
  if (data === null) return fail("Dokument nicht gefunden.", 404);

  // All chunks of a document share its storage path.
  const rows = supabase
    .from("knowledge_documents")
    .delete()
    .eq("tenant_id", tenantId);
  const { error: deleteError } = await (data.source_ref === null
    ? rows.eq("id", id)
    : rows.eq("source_ref", data.source_ref));
  if (deleteError) return serverError("delete", deleteError);

  if (data.source_ref !== null) {
    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove([data.source_ref]);
    if (storageError)
      console.error("Knowledge documents: file not removed:", storageError);
  }
  return Response.json({ ok: true });
}
