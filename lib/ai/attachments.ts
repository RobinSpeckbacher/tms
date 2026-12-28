import type { UIMessage } from "ai";

export const CHAT_FILE_TYPES = ["application/pdf", "image/png", "image/jpeg"];
/** Per message. Base64 adds a third, and hosts commonly cap requests at 4.5 MB. */
export const MAX_CHAT_FILE_BYTES = 3 * 1024 * 1024;

export function checkChatFiles(files: File[]): string | null {
  if (files.some((file) => !CHAT_FILE_TYPES.includes(file.type)))
    return "Bitte nur PDF, PNG oder JPG anhängen.";
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_CHAT_FILE_BYTES)
    return "Die Anhänge sind zusammen größer als 3 MB.";
  return null;
}

/**
 * The whole conversation is sent on every turn. Only the most recent message
 * with files keeps them; older ones are reduced to a note.
 */
export function dropOlderFiles<T extends UIMessage>(messages: T[]): T[] {
  const latest = messages.findLastIndex((message) =>
    message.parts.some((part) => part.type === "file"),
  );
  return messages.map((message, index) =>
    index >= latest
      ? message
      : {
          ...message,
          parts: message.parts.map((part) =>
            part.type === "file"
              ? {
                  type: "text" as const,
                  text: `[Anhang „${part.filename ?? "Datei"}“ wurde bereits verarbeitet und liegt nicht mehr vor]`,
                }
              : part,
          ),
        },
  );
}
