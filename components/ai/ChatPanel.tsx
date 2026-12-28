"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  Bot,
  FileText,
  Loader2,
  Paperclip,
  Send,
  Square,
  SquarePen,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  CHAT_FILE_TYPES,
  checkChatFiles,
  dropOlderFiles,
} from "@/lib/ai/attachments";
import type { ChatUIMessage } from "@/lib/ai/tools";
import { cn } from "@/utils/cn";
import { ChatMessageParts } from "./ChatMessageParts";

const transport = new DefaultChatTransport<ChatUIMessage>({
  api: "/api/ai/chat",
  prepareSendMessagesRequest: ({ messages, body }) => ({
    body: { ...body, messages: dropOlderFiles(messages) },
  }),
});

const suggestions = [
  "Welche Sendungen sind noch offen?",
  "Neuer Auftrag: morgen 10 Europaletten von Innsbruck nach München",
  "Was muss ich bei Gefahrgut beachten?",
];

/** Rejected requests carry { error } as JSON, stream errors plain text. */
function errorText(error: Error): string {
  try {
    const parsed = JSON.parse(error.message) as { error?: unknown };
    if (typeof parsed.error === "string") return parsed.error;
  } catch {
    if (error.message.startsWith("Der Assistent")) return error.message;
  }
  return "Der Assistent ist gerade nicht erreichbar. Bitte versuche es erneut.";
}

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Stays mounted while closed so that conversation and drafts are kept. */
export function ChatPanel({ isOpen, onClose }: ChatPanelProps) {
  const { messages, setMessages, sendMessage, status, stop, error, clearError } =
    useChat<ChatUIMessage>({ transport });
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  /** Draft id → reference of the shipment created from it. */
  const [created, setCreated] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const isBusy = status === "submitted" || status === "streaming";
  const canSend = !isBusy && (draft.trim() !== "" || files.length > 0);

  const replacedIds = useMemo(
    () =>
      new Set(
        messages.flatMap((message) =>
          message.parts.flatMap((part) =>
            part.type === "tool-auftrag_vorschlagen" &&
            part.state === "output-available" &&
            part.input.ersetzt_entwurf_id !== null
              ? [part.input.ersetzt_entwurf_id]
              : [],
          ),
        ),
      ),
    [messages],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, status]);

  const addFiles = (added: File[]) => {
    if (added.length === 0) return;
    const next = [...files, ...added];
    const problem = checkChatFiles(next);
    if (problem !== null) toast.error(problem);
    else setFiles(next);
  };

  const send = (text: string) => {
    const transfer = new DataTransfer();
    files.forEach((file) => transfer.items.add(file));
    const angelegt = Object.entries(created).map(([entwurf_id, referenz]) => ({
      entwurf_id,
      referenz,
    }));
    void sendMessage(
      {
        text: text.trim() || "Bitte erstelle daraus einen Auftrag.",
        files: transfer.files,
      },
      { body: { angelegt } },
    );
    setDraft("");
    setFiles([]);
  };

  const startNewChat = () => {
    void stop();
    clearError();
    setMessages([]);
    setCreated({});
  };

  return (
    <aside
      aria-label="KI-Assistent"
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setIsDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        addFiles([...event.dataTransfer.files]);
      }}
      className={cn(
        "fixed bottom-24 right-5 z-40 h-[min(46rem,calc(100vh-8rem))] w-[min(28rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl shadow-slate-300/40",
        isOpen ? "flex" : "hidden",
        isDragging ? "border-blue-500 ring-2 ring-blue-200" : "border-slate-200",
      )}
    >
      <header className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <Bot className="h-5 w-5 text-blue-600" />
        <h2 className="flex-1 text-sm font-semibold text-slate-800">
          KI-Assistent
        </h2>
        <button
          type="button"
          onClick={startNewChat}
          disabled={messages.length === 0}
          aria-label="Neues Gespräch"
          title="Neues Gespräch"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 disabled:opacity-40"
        >
          <SquarePen className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chat schließen"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Zieh einen Transportauftrag als PDF oder Bild hierher oder füge
              den Text einer E-Mail ein. Ich mache daraus einen Entwurf, den du
              prüfst und anlegst.
            </p>
            <p>Fragen zu Sendungen und Wissensdokumenten beantworte ich auch.</p>
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => send(suggestion)}
                className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
        {messages.map((message, index) => (
          <div key={message.id} className="space-y-2">
            <ChatMessageParts
              message={message}
              isStreaming={isBusy && index === messages.length - 1}
              replacedIds={replacedIds}
              created={created}
              onCreated={(entwurfId, referenz) =>
                setCreated((prev) => ({ ...prev, [entwurfId]: referenz }))
              }
            />
          </div>
        ))}
        {status === "submitted" && (
          <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
        )}
        {error !== undefined && (
          <p
            role="alert"
            className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorText(error)}
          </p>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canSend) send(draft);
        }}
        className="space-y-2 border-t border-slate-200 bg-slate-50 p-3"
      >
        {files.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {files.map((file, index) => (
              <li
                key={`${file.name}-${index}`}
                className="flex max-w-full items-center gap-1.5 rounded-lg bg-blue-100 px-2 py-1 text-xs text-blue-800"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label={`${file.name} entfernen`}
                  onClick={() => setFiles(files.filter((f) => f !== file))}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-end gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            accept={CHAT_FILE_TYPES.join(",")}
            onChange={(event) => {
              addFiles([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Datei anhängen"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                if (canSend) send(draft);
              }
            }}
            onPaste={(event) => {
              const pasted = [...event.clipboardData.files];
              if (pasted.length > 0) {
                event.preventDefault();
                addFiles(pasted);
              }
            }}
            rows={2}
            aria-label="Nachricht"
            placeholder="Frage stellen oder Auftrag einfügen…"
            className="max-h-40 flex-1 resize-none bg-transparent px-1 py-1.5 text-sm text-slate-700 outline-none field-sizing-content placeholder:text-slate-400"
          />
          {isBusy ? (
            <button
              type="button"
              onClick={() => void stop()}
              aria-label="Antwort abbrechen"
              className="rounded-lg bg-slate-700 p-2 text-white hover:bg-slate-800"
            >
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Nachricht senden"
              className="rounded-lg bg-blue-600 p-2 text-white hover:bg-blue-700 disabled:bg-blue-300"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
