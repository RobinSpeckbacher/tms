import type { UIMessage } from "ai";
import { dropOlderFiles } from "../ai/attachments";
import { splitIntoKnowledgeChunks } from "../ai/chunks";

describe("splitIntoKnowledgeChunks", () => {
  it("returns nothing for blank text", () => {
    expect(splitIntoKnowledgeChunks(" \n\n ")).toEqual([]);
  });

  it("keeps every word of a long document and limits the size", () => {
    const words = Array.from({ length: 2000 }, (_, i) => `wort${i}`);
    const chunks = splitIntoKnowledgeChunks(words.join(" "));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 1200)).toBe(true);
    const found = new Set(chunks.flatMap((chunk) => chunk.split(" ")));
    expect(words.every((word) => found.has(word))).toBe(true);
  });

  it("splits text without any separator", () => {
    const chunks = splitIntoKnowledgeChunks("x".repeat(5000));
    expect(chunks.every((chunk) => chunk.length <= 1200)).toBe(true);
  });
});

describe("dropOlderFiles", () => {
  const message = (id: string, withFile: boolean): UIMessage => ({
    id,
    role: "user",
    parts: [
      { type: "text", text: id },
      ...(withFile
        ? [
            {
              type: "file" as const,
              mediaType: "application/pdf",
              filename: `${id}.pdf`,
              url: "data:application/pdf;base64,AAAA",
            },
          ]
        : []),
    ],
  });

  it("keeps files only in the most recent message that has some", () => {
    const result = dropOlderFiles([
      message("a", true),
      message("b", true),
      message("c", false),
    ]);
    expect(result.map((m) => m.parts.map((p) => p.type))).toEqual([
      ["text", "text"],
      ["text", "file"],
      ["text"],
    ]);
  });
});
