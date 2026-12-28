import { openai, type OpenAILanguageModelResponsesOptions } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
} from "ai";
import { z } from "zod";
import { authorize } from "@/lib/access";
import { CHAT_MODEL, hasOpenAiKey, MISSING_KEY_MESSAGE } from "@/lib/ai/config";
import { buildInstructions } from "@/lib/ai/instructions";
import { createChatTools, type ChatUIMessage } from "@/lib/ai/tools";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const bodySchema = z.object({
  messages: z.array(z.unknown()).min(1).max(100),
  angelegt: z
    .array(z.object({ entwurf_id: z.string(), referenz: z.string().max(200) }))
    .max(50)
    .default([]),
});

const fail = (error: string, status: number) =>
  Response.json({ error }, { status });

export async function POST(req: Request) {
  const auth = await authorize();
  if ("response" in auth) return auth.response;
  if (!hasOpenAiKey()) return fail(MISSING_KEY_MESSAGE, 503);

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail("Ungültige Anfrage.", 400);

  const validated = await safeValidateUIMessages<ChatUIMessage>({
    messages: body.data.messages,
  });
  if (!validated.success) return fail("Ungültige Anfrage.", 400);
  const messages = validated.data;

  // Only inline files: a remote URL would make the server fetch it.
  const isAllowed = messages.every(
    (message) =>
      message.role !== "system" &&
      message.parts.every(
        (part) => part.type !== "file" || part.url.startsWith("data:"),
      ),
  );
  if (!isAllowed) return fail("Ungültige Anfrage.", 400);

  const tools = createChatTools(await createClient(), auth.access.tenant.id);
  const result = streamText({
    model: openai(CHAT_MODEL),
    instructions: buildInstructions(body.data.angelegt),
    messages: await convertToModelMessages(messages, {
      tools,
      ignoreIncompleteToolCalls: true,
    }),
    tools,
    stopWhen: isStepCount(6),
    maxOutputTokens: 8000,
    abortSignal: req.signal,
    providerOptions: {
      openai: {
        // Orders contain customer data: do not keep them at OpenAI.
        store: false,
      } satisfies OpenAILanguageModelResponsesOptions,
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      onError: (error) => {
        console.error("AI chat failed:", error);
        return "Der Assistent konnte die Anfrage nicht verarbeiten. Bitte versuche es erneut.";
      },
    }),
  });
}
