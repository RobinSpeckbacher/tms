"use client";

import { FileText, Loader2, Search } from "lucide-react";
import Markdown from "react-markdown";
import type { ChatUIMessage } from "@/lib/ai/tools";
import { AuftragCard } from "./AuftragCard";

function Status({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-xs text-slate-500">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      {children}
    </p>
  );
}

const toolLabels = {
  "tool-wissen_suchen": "Wissensdokumente werden durchsucht…",
  "tool-sendungen_suchen": "Sendungen werden gesucht…",
  "tool-auftrag_vorschlagen": "Auftrag wird ausgelesen…",
} as const;

interface ChatMessagePartsProps {
  message: ChatUIMessage;
  isStreaming: boolean;
  replacedIds: Set<string>;
  created: Record<string, string>;
  onCreated: (entwurfId: string, referenz: string) => void;
}

export function ChatMessageParts({
  message,
  isStreaming,
  replacedIds,
  created,
  onCreated,
}: ChatMessagePartsProps) {
  const isUser = message.role === "user";

  return message.parts.map((part, index) => {
    const key = `${message.id}-${index}`;
    switch (part.type) {
      case "text":
        if (part.text.trim() === "") return null;
        return isUser ? (
          <div
            key={key}
            className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-2xl bg-blue-600 px-3 py-2 text-sm text-white"
          >
            {part.text}
          </div>
        ) : (
          <div
            key={key}
            className="w-fit max-w-[95%] space-y-2 wrap-break-word rounded-2xl bg-slate-100 px-3 py-2 text-sm leading-6 text-slate-700 [&_a]:text-blue-700 [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
          >
            {/* Images are dropped: a remote URL could leak chat contents. */}
            <Markdown disallowedElements={["img"]}>{part.text}</Markdown>
          </div>
        );

      case "file":
        return (
          <div
            key={key}
            className="ml-auto flex w-fit max-w-[85%] items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800"
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span className="truncate">{part.filename ?? "Datei"}</span>
          </div>
        );

      case "tool-wissen_suchen":
      case "tool-sendungen_suchen":
      case "tool-auftrag_vorschlagen": {
        if (part.state === "output-error") {
          return (
            <p key={key} className="text-xs text-red-600">
              {part.type === "tool-wissen_suchen"
                ? "Die Wissensdokumente konnten nicht durchsucht werden."
                : part.type === "tool-sendungen_suchen"
                  ? "Die Sendungen konnten nicht gesucht werden."
                  : "Der Auftragsentwurf konnte nicht erstellt werden."}
            </p>
          );
        }
        if (part.state !== "output-available") {
          return isStreaming ? (
            <Status key={key}>{toolLabels[part.type]}</Status>
          ) : null;
        }
        if (part.type === "tool-auftrag_vorschlagen") {
          return (
            <AuftragCard
              key={key}
              entwurf={part.input}
              pruefung={part.output}
              isReplaced={replacedIds.has(part.toolCallId)}
              createdReferenz={created[part.toolCallId]}
              onCreated={(referenz) => onCreated(part.toolCallId, referenz)}
            />
          );
        }
        if (part.type === "tool-wissen_suchen") {
          const titles = [...new Set(part.output.treffer.map((t) => t.titel))];
          return (
            <p key={key} className="flex gap-1.5 text-xs text-slate-500">
              <Search className="h-3.5 w-3.5 shrink-0" />
              {titles.length === 0
                ? "Keine Wissensdokumente gefunden"
                : `Durchsucht: ${titles.join(", ")}`}
            </p>
          );
        }
        if (part.output.sendungen.length === 0) return null;
        return (
          <ul
            key={key}
            className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs"
          >
            {part.output.sendungen.map((sendung) => (
              <li key={sendung.id} className="px-3 py-2">
                <div className="flex justify-between gap-2 font-medium text-slate-800">
                  <span className="truncate">{sendung.referenz}</span>
                  <span className="text-slate-500">{sendung.status}</span>
                </div>
                <div className="text-slate-500">
                  {sendung.lade_ort} → {sendung.entlade_ort} ·{" "}
                  {sendung.ladedatum.split("-").reverse().join(".")}
                  {sendung.kunde !== null && ` · ${sendung.kunde.name}`}
                </div>
              </li>
            ))}
          </ul>
        );
      }

      case "step-start":
      case "reasoning":
      case "reasoning-file":
      case "source-url":
      case "source-document":
      case "steering-message":
      case "custom":
      case "dynamic-tool":
        return null;
    }
  });
}
