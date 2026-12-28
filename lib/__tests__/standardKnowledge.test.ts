import { splitIntoKnowledgeChunks } from "../ai/chunks";
import { customsKnowledge } from "../ai/standard/zoll";

describe("customs knowledge", () => {
  it("has unique slugs and titles", () => {
    expect(new Set(customsKnowledge.map((d) => d.slug)).size).toBe(
      customsKnowledge.length,
    );
    expect(new Set(customsKnowledge.map((d) => d.title)).size).toBe(
      customsKnowledge.length,
    );
  });

  it("states its date in every document and can be split", () => {
    for (const document of customsKnowledge) {
      expect(document.content).toContain("Stand: ");
      expect(splitIntoKnowledgeChunks(document.content).length).toBeGreaterThan(0);
    }
  });
});
