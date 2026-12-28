import type { SupabaseClient } from "@supabase/supabase-js";
import { tool, type InferUITools, type UIMessage } from "ai";
import { z } from "zod";
import type { Unternehmen } from "@/hooks/useUnternehmen";
import { auftragEntwurfSchema, normalizeFirmenname } from "./auftragEntwurf";
import { ensureStandardKnowledge } from "./standard/ensure";
import { searchKnowledgeDocuments } from "./vector";

export interface SendungTreffer {
  id: string;
  referenz: string;
  status: string;
  lade_ort: string;
  entlade_ort: string;
  ladedatum: string;
  entladedatum: string;
  gewicht: number | null;
  kunde: { name: string } | null;
}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

async function findKunden(
  supabase: SupabaseClient,
  name: string | null,
): Promise<Unternehmen[]> {
  const firstWord = normalizeFirmenname(name ?? "").split(" ")[0];
  if (firstWord.length < 2) return [];

  const { data, error } = (await supabase
    .from("unternehmen")
    .select("id, kundennummer, name, rollen, adresse, plz, ort, land")
    .ilike("name", `%${escapeLike(firstWord)}%`)
    .limit(20)) as { data: Unternehmen[] | null; error: unknown };
  if (error != null) throw error;
  return data ?? [];
}

/**
 * Tools of the chat assistant. All of them only read. Creating a shipment is
 * left to the user, who confirms the draft card in the chat. `supabase` must
 * carry the user's token, so that they only find what they may see.
 */
export function createChatTools(supabase: SupabaseClient, tenantId: string) {
  return {
    wissen_suchen: tool({
      strict: true,
      description:
        "Durchsucht die hochgeladenen Wissensdokumente (Gefahrgut/ADR, Zoll, interne Abläufe, Verträge).",
      inputSchema: z.object({
        frage: z.string().describe("Eigenständige Suchanfrage auf Deutsch"),
      }),
      execute: async ({ frage }) => {
        await ensureStandardKnowledge();
        const documents = await searchKnowledgeDocuments(tenantId, frage);
        return {
          treffer: documents.map((d) => ({
            titel: d.title,
            inhalt: d.content,
            aehnlichkeit: Math.round(d.similarity * 100) / 100,
          })),
        };
      },
    }),

    sendungen_suchen: tool({
      strict: true,
      description:
        "Sucht bestehende Sendungen im TMS. Liefert höchstens 15 Treffer, sortiert nach Ladedatum.",
      inputSchema: z.object({
        referenz: z.string().nullable().describe("Teil der Referenznummer"),
        ort: z.string().nullable().describe("Lade- oder Entladeort"),
        status: z
          .enum([
            "offen",
            "zugewiesen",
            "unterwegs",
            "abgeschlossen",
            "storniert",
          ])
          .nullable(),
        ladedatum_von: z.string().nullable().describe("YYYY-MM-DD"),
        ladedatum_bis: z.string().nullable().describe("YYYY-MM-DD"),
      }),
      execute: async (input) => {
        let query = supabase
          .from("sendungen")
          .select(
            "id, referenz, status, lade_ort, entlade_ort, ladedatum, entladedatum, gewicht, kunde:unternehmen!kunde_id(name)",
          )
          .is("deleted_at", null);

        if (input.referenz !== null)
          query = query.ilike("referenz", `%${escapeLike(input.referenz)}%`);
        // .or() takes a raw filter string: keep only characters without meaning.
        const ort = (input.ort ?? "").replace(/[^\p{L}\p{N} -]/gu, "").trim();
        if (ort !== "")
          query = query.or(`lade_ort.ilike.%${ort}%,entlade_ort.ilike.%${ort}%`);
        if (input.status !== null) query = query.eq("status", input.status);
        if (input.ladedatum_von !== null)
          query = query.gte("ladedatum", input.ladedatum_von);
        if (input.ladedatum_bis !== null)
          query = query.lte("ladedatum", input.ladedatum_bis);

        const { data, error } = (await query
          .order("ladedatum", { ascending: true })
          .limit(15)) as { data: SendungTreffer[] | null; error: unknown };
        if (error != null) throw error;
        return { sendungen: data ?? [] };
      },
    }),

    auftrag_vorschlagen: tool({
      strict: true,
      description:
        "Zeigt dem Nutzer einen bearbeitbaren Auftragsentwurf als Karte im Chat. Legt noch nichts an: Das macht der Nutzer mit einem Klick. Für jeden Auftrag einmal aufrufen.",
      inputSchema: auftragEntwurfSchema,
      execute: async (entwurf, { toolCallId }) => {
        const referenz = entwurf.referenz?.trim() ?? "";
        const [kandidaten, vorhandene] = await Promise.all([
          findKunden(supabase, entwurf.kunde_name),
          referenz === ""
            ? null
            : supabase
                .from("sendungen")
                .select("id")
                .eq("referenz", referenz)
                .is("deleted_at", null)
                .limit(1),
        ]);
        if (vorhandene?.error != null) throw vorhandene.error;

        // Preselect a customer only on an unambiguous name match.
        const gesucht = normalizeFirmenname(entwurf.kunde_name ?? "");
        const exakt = kandidaten.filter(
          (k) => normalizeFirmenname(k.name) === gesucht,
        );
        return {
          entwurf_id: toolCallId,
          status: "Entwurf wird angezeigt, noch nicht angelegt",
          kunde: exakt.length === 1 ? exakt[0] : null,
          kunden_vorschlaege: exakt.length === 1 ? [] : kandidaten.slice(0, 4),
          referenz_existiert: (vorhandene?.data.length ?? 0) > 0,
        };
      },
    }),
  };
}

export type ChatTools = InferUITools<ReturnType<typeof createChatTools>>;
export type ChatUIMessage = UIMessage<unknown, never, ChatTools>;
