import { NextResponse } from "next/server";
import { searchKnowledgeDocuments } from "@/lib/ai/vector";

interface ChatRequestBody {
  question?: string;
  shipment?: {
    lade_ort?: string;
    entlade_ort?: string;
    land?: string;
    zolltarifnummer?: string;
    eust?: string;
    gefahrgutklasse?: string;
  };
}

function buildFallbackAnswer(question: string, shipment?: ChatRequestBody["shipment"]) {
  const q = question.toLowerCase();
  const context = shipment ? JSON.stringify(shipment) : "";

  if (q.includes("adr") || q.includes("gefahrgut") || q.includes("adr-regel")) {
    return "Für ADR-Prüfungen ist zunächst die genaue Gefahrgutklasse und das Transportziel relevant. Bitte die Verpackungsanweisung, UN-Nummer und die nationalen Transportbedingungen mit der Lade-/Entlade-Route abgleichen. Wenn die Sendung nur als Hinweis vorliegt, sollte ein Compliance-Review vor dem Versand erfolgen.";
  }

  if (q.includes("zoll") || q.includes("eust") || q.includes("tarif")) {
    return "Für Zoll- und EUST-Prüfungen sollten die Tarifnummer, Ursprungsland, Warenbeschreibung und das Zielland im Kontext der Verbringung geprüft werden. Die Kombination aus Warenposition, TARIC/EUST und Zolltarifnummer ist für eine Verlässlichkeitsschätzung relevant.";
  }

  return `Ich habe keine lokalen Vektordokumente für diese Frage gefunden. Bitte prüfe die Sendungsdaten und dokumentiere ADR-/Zollhinweise manuell. Relevante Kontextdaten: ${context || "keine Shipment-Details vorhanden"}.`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const question = body.question?.trim();

    if (!question) {
      return NextResponse.json(
        { error: "question is required" },
        { status: 400 },
      );
    }

    const contextDocs = await searchKnowledgeDocuments(question, 5).catch(() => []);
    const contextText = contextDocs.length
      ? contextDocs
          .map((doc) => `Titel: ${doc.title}\nInhalt: ${doc.content}\n`) 
          .join("\n---\n")
      : "Keine lokalen Wissensdokumente verfügbar.";

    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return NextResponse.json({
        answer: buildFallbackAnswer(question, body.shipment),
        sources: contextDocs.map((doc) => ({
          title: doc.title,
          sourceType: doc.source_type,
          similarity: Number(doc.similarity ?? 0),
        })),
        warnings: [{
          type: "info",
          severity: "info",
          message: "OpenAI-API-Key fehlt. Fallback-Antwort aktiv.",
        }],
        isFallback: true,
      });
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "Du bist ein Compliance-Assistent für Logistik, ADR, Zoll und EUST. Antworte präzise, sachlich und mit Fokus auf Risiken, Nachweise und Handlungsempfehlungen. Nutze nur den bereitgestellten Kontext und mache keine unbelegten Aussagen.",
          },
          {
            role: "user",
            content: `Frage: ${question}\n\nShipment-Kontext: ${JSON.stringify(body.shipment ?? {})}\n\nWissenskontext:\n${contextText}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const payload = await response.text();
      throw new Error(`OpenAI response failed: ${payload}`);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };

    const answer = data.choices?.[0]?.message?.content?.trim() ?? buildFallbackAnswer(question, body.shipment);

    return NextResponse.json({
      answer,
      sources: contextDocs.map((doc) => ({
        title: doc.title,
        sourceType: doc.source_type,
        similarity: Number(doc.similarity ?? 0),
      })),
      warnings: contextDocs.length
        ? [{
            type: "documented",
            severity: "info",
            message: `${contextDocs.length} relevante Wissensquellen wurden für die Antwort berücksichtigt.`,
          }]
        : [],
      isFallback: false,
    });
  } catch (error) {
    console.error("Chat route failed:", error);
    return NextResponse.json(
      {
        answer: "Der Compliance-Assistent konnte nicht beantwortet werden. Bitte prüfe die API-Konfiguration und versuche es erneut.",
        sources: [],
        warnings: [{
          type: "error",
          severity: "critical",
          message: error instanceof Error ? error.message : "Unbekannter Fehler",
        }],
        isFallback: true,
      },
      { status: 500 },
    );
  }
}
