"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bot, Send, Sparkles, X } from "lucide-react";

interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  time: string;
}

const initialMessages: ChatMessage[] = [
  {
    id: "welcome-1",
    sender: "assistant",
    text: "Guten Tag. Ich prüfe ADR-, Zoll- und Gefahrgut-Compliance für deine Sendungen.",
    time: "Jetzt",
  },
  {
    id: "welcome-2",
    sender: "assistant",
    text: "Frag mich nach Gefahrgutklassen, Zolltarifnummern, EUST oder Lieferbedingungen.",
    time: "Jetzt",
  },
];

interface ComplianceChatbotPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ComplianceChatbotPanel({
  isOpen,
  onClose,
}: ComplianceChatbotPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const currentTime = useMemo(
    () =>
      new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    [],
  );

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      sender: "user",
      text: trimmed,
      time: currentTime,
    };

    setMessages((prev) => [...prev, userMessage]);
    setDraft("");
    setIsSending(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: trimmed,
          shipment: {
            lade_ort: "Wien",
            entlade_ort: "Hamburg",
            land: "AT",
            zolltarifnummer: "3002",
            eust: "8703",
            gefahrgutklasse: "UN 1993",
          },
        }),
      });

      const data = (await response.json()) as {
        answer?: string;
        warning?: string;
        warnings?: Array<{ message?: string }>;
      };

      const assistantReply =
        data.answer ??
        data.warning ??
        data.warnings?.[0]?.message ??
        "Ich konnte keine passende Compliance-Antwort generieren.";

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        sender: "assistant",
        text: assistantReply,
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          sender: "assistant",
          text:
            error instanceof Error
              ? `Es ist ein Fehler aufgetreten: ${error.message}`
              : "Es ist ein Fehler beim Chatbot aufgetreten.",
          time: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          initial={{ opacity: 0, x: 24, y: 10 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, x: 18, y: 8 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="fixed bottom-24 right-5 z-50 w-95 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-300/40"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-800">
                  ADR & Zoll Copilot
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-600">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Online
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
              aria-label="Chat schließen"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 border-b border-slate-200 bg-linear-to-r from-blue-50 via-white to-indigo-50 px-4 py-2.5 text-[11px] text-slate-600">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            RAG Compliance Agent – erste Beta-Phase
          </div>

          <div className="flex h-105 flex-col bg-white">
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-6 ${
                      message.sender === "user"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    <div>{message.text}</div>
                    <div
                      className={`mt-1 text-[10px] ${
                        message.sender === "user"
                          ? "text-blue-100"
                          : "text-slate-400"
                      }`}
                    >
                      {message.time}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-2">
                <input
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void handleSubmit();
                    }
                  }}
                  placeholder="Frage zu ADR, Zoll oder EUST..."
                  className="flex-1 border-0 bg-transparent px-2 py-1.5 text-sm text-slate-700 outline-none placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleSubmit();
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
                  disabled={draft.trim().length === 0 || isSending}
                  aria-label="Nachricht senden"
                >
                  {isSending ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/60 border-t-white" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
