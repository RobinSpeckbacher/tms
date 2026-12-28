export const CHAT_MODEL = process.env.OPENAI_CHAT_MODEL ?? "gpt-5.4-mini";
/** Must return 1536 dimensions to match knowledge_documents.embedding. */
export const EMBEDDING_MODEL = "text-embedding-3-small";

export const MISSING_KEY_MESSAGE =
  "Der KI-Assistent ist noch nicht eingerichtet: OPENAI_API_KEY fehlt in der .env.local.";

export function hasOpenAiKey(): boolean {
  return (process.env.OPENAI_API_KEY ?? "").trim() !== "";
}
